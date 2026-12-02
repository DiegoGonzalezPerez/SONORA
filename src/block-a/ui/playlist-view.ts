
import {
  PlaylistService,
  type UserPlaylist,
} from "../playlists/playlist-service";


import {
  PLAYLIST_ADD_TRACK_EVENT,
  type PlaylistAddTrackDetail,
  PLAYLIST_REMOVE_TRACK_EVENT,
  type PlaylistRemoveTrackDetail,
} from "../playlists/playlist-events";

import { requestOpenPlaylist } from "../playlists/playlist-events";
import type { PlayerEngine, Track } from "../../shared/types";


export class PlaylistView {
  private readonly service = new PlaylistService();

private playlists: UserPlaylist[] = [];
private activePlaylistId: string | null = null;

private readonly handleAddTrack = (event: Event): void => {
  const trackId = (event as CustomEvent<PlaylistAddTrackDetail>).detail?.trackId;

  if (trackId) {
    void this.addTrackToPlaylist(trackId);
  }
};


private readonly handleRemoveTrack = (event: Event): void => {
  const trackId = (
    event as CustomEvent<PlaylistRemoveTrackDetail>
  ).detail?.trackId;

  if (trackId) {
    void this.removeTrackFromPlaylist(trackId);
  }
};



  private readonly container: HTMLElement;

  
constructor(
  container: HTMLElement,
  private readonly tracks: Track[],
  private readonly player: PlayerEngine
) {
  this.container = container;
  this.render();

  window.addEventListener(
    PLAYLIST_ADD_TRACK_EVENT,
    this.handleAddTrack
  );


window.addEventListener(
  PLAYLIST_REMOVE_TRACK_EVENT,
  this.handleRemoveTrack
);


const collectionList = document.getElementById("collection-list");

collectionList?.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement)
    .closest("[data-playlist-id]");

  if (!button) return;

  this.activePlaylistId = null;

  this.container
    .querySelectorAll(".playlist-name")
    .forEach((playlistButton) => {
      playlistButton.classList.remove("active");
    });
});


}


  private render(): void {
    this.container.innerHTML = `
      <section class="user-playlists">
        <div class="playlist-header">
          <h2>Mis playlists</h2>
          <button id="create-playlist" type="button">
            + Nueva playlist
          </button>
        </div>

        <p id="playlist-message" role="status"></p>

        
<div id="playlist-list">
  Inicia sesión para ver tus playlists.
</div>

<div id="playlist-tracks-container" class="playlist-tracks-container" hidden>
  <div class="playlist-tracks-heading">
    <h3 id="playlist-tracks-title">Canciones de la playlist</h3>
    <p id="playlist-tracks-count">0 canciones</p>
  </div>

  <div id="playlist-tracks-list" class="playlist-tracks-list"></div>
</div>

      </section>
    `;

    this.container
      .querySelector("#create-playlist")
      ?.addEventListener("click", () => {
        void this.createPlaylist();
      });
  }

  async load(): Promise<void> {
    const list = this.container.querySelector(
      "#playlist-list"
    );

    if (!list) return;

    try {
      const playlists = await this.service.getPlaylists();
this.playlists = playlists;
this.renderPlaylists(playlists);
    } catch (error) {
      this.showMessage(
        error instanceof Error ? error.message : "Error al cargar playlists"
      );
    }
  }

  private async createPlaylist(): Promise<void> {
    const name = window.prompt("Nombre de la nueva playlist:");

    if (!name?.trim()) return;

    try {
      await this.service.createPlaylist(name);
      this.showMessage("Playlist creada correctamente.");
      await this.load();
    } catch (error) {
      this.showMessage(
        error instanceof Error ? error.message : "Error al crear playlist"
      );
    }
  }

  
private renderPlaylists(playlists: UserPlaylist[]): void {
  const list = this.container.querySelector("#playlist-list");

  if (!list) return;

  if (playlists.length === 0) {
    list.textContent = "Todavía no tienes playlists.";
    return;
  }

  list.replaceChildren();

  playlists.forEach((playlist, index) => {
    const card = document.createElement("div");
    card.className = "playlist-item sonora-playlist-card";

    const coverButton = document.createElement("button");
    coverButton.type = "button";
    coverButton.className = "playlist-name sonora-playlist-open";

    const cover = document.createElement("div");
    cover.className = "sonora-playlist-cover";
    cover.dataset.variant = String(index % 4);

    const symbol = document.createElement("span");
    symbol.textContent = "♫";
    symbol.setAttribute("aria-hidden", "true");
    cover.append(symbol);

    const info = document.createElement("div");
    info.className = "sonora-playlist-info";

    const title = document.createElement("strong");
    title.textContent = playlist.name;

    const count = document.createElement("span");
    const total = playlist.item_ids.length;
    count.textContent =
      `${total} ${total === 1 ? "canción" : "canciones"}`;

    info.append(title, count);
    coverButton.append(cover, info);

    if (this.activePlaylistId === playlist.id) {
      coverButton.classList.add("active");
    }

    coverButton.addEventListener("click", () => {
      this.showPlaylist(playlist);

      this.container
        .querySelectorAll(".playlist-name")
        .forEach((button) => {
          button.classList.remove("active");
        });

      coverButton.classList.add("active");
    });

    const actions = document.createElement("div");
    actions.className = "sonora-playlist-actions";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "sonora-playlist-delete";
    deleteButton.textContent = "Eliminar";
    deleteButton.setAttribute(
      "aria-label",
      `Eliminar playlist ${playlist.name}`
    );

    deleteButton.addEventListener("click", async () => {
      if (!window.confirm(`¿Eliminar "${playlist.name}"?`)) {
        return;
      }

      try {
        await this.service.deletePlaylist(playlist.id);
        await this.load();
      } catch (error) {
        this.showMessage(
          error instanceof Error
            ? error.message
            : "Error al eliminar playlist"
        );
      }
    });

    actions.append(deleteButton);
    card.append(coverButton, actions);
    list.append(card);
  });
}



private async addTrackToPlaylist(trackId: string): Promise<void> {
  if (this.playlists.length === 0) {
    this.showMessage("Primero debes crear una playlist.");
    return;
  }

  const options = this.playlists
    .map((playlist, index) => `${index + 1}. ${playlist.name}`)
    .join("\n");

  const answer = window.prompt(
    `¿A qué playlist quieres añadir la canción?\n\n${options}\n\nIntroduce el número:`
  );

  if (answer === null) return;

  const index = Number(answer) - 1;
  const playlist = this.playlists[index];

  if (!Number.isInteger(index) || !playlist) {
    this.showMessage("Selecciona una playlist válida.");
    return;
  }

  if (playlist.item_ids.includes(trackId)) {
    this.showMessage("Esta canción ya está en la playlist.");
    return;
  }

  try {
    await this.service.updatePlaylist(playlist.id, {
      item_ids: [...playlist.item_ids, trackId],
    });

    await this.load();
    this.showMessage(`Canción añadida a "${playlist.name}".`);
  } catch (error) {
    this.showMessage(
      error instanceof Error
        ? error.message
        : "No se pudo añadir la canción."
    );
  }

}




private renderPlaylistTracks(playlist: UserPlaylist): void {
  const container = this.container.querySelector<HTMLElement>(
    "#playlist-tracks-container"
  );

  const title = this.container.querySelector<HTMLElement>(
    "#playlist-tracks-title"
  );

  const count = this.container.querySelector<HTMLElement>(
    "#playlist-tracks-count"
  );

  const list = this.container.querySelector<HTMLElement>(
    "#playlist-tracks-list"
  );

  if (!container || !title || !count || !list) return;

  container.hidden = false;
  title.textContent = `Canciones de ${playlist.name}`;

  const songs = playlist.item_ids
    .map((id) => this.tracks.find((track) => track.id === id))
    .filter((track): track is Track => track !== undefined);

  count.textContent =
    `${songs.length} ${songs.length === 1 ? "canción" : "canciones"}`;

  list.replaceChildren();

  if (songs.length === 0) {
    const message = document.createElement("p");
    message.textContent =
      "Esta playlist está vacía o sus canciones no están disponibles.";
    list.append(message);
    return;
  }

  for (const song of songs) {
    const row = document.createElement("div");
    row.className = "playlist-track-row";

    const artwork = document.createElement("div");
    artwork.className = "playlist-track-artwork";
    artwork.style.background = song.artwork;

    const info = document.createElement("div");
    info.className = "playlist-track-info";

    const name = document.createElement("strong");
    name.textContent = song.title;

    const artist = document.createElement("span");
    artist.textContent = song.creator;

    info.append(name, artist);

    const duration = document.createElement("span");
    duration.className = "playlist-track-duration";

    const minutes = Math.floor(song.duration / 60);
    const seconds = Math.floor(song.duration % 60);

    duration.textContent =
      `${minutes}:${String(seconds).padStart(2, "0")}`;

    
const playButton = document.createElement("button");

playButton.type = "button";
playButton.className = "playlist-track-play";
playButton.textContent = "▶";
playButton.title = "Reproducir canción";
playButton.setAttribute(
  "aria-label",
  `Reproducir ${song.title}`
);

playButton.addEventListener("click", () => {
  void this.player.play(
    song,
    songs.map((item) => item.id)
  ).catch((error: unknown) => {
    this.showMessage(
      error instanceof Error
        ? error.message
        : "No se pudo reproducir la canción."
    );
  });
});


const removeButton = document.createElement("button");

removeButton.type = "button";
removeButton.className = "playlist-track-remove";
removeButton.textContent = "−";
removeButton.title = "Quitar de la playlist";

removeButton.setAttribute(
  "aria-label",
  `Quitar ${song.title} de ${playlist.name}`
);

removeButton.addEventListener("click", async () => {
  try {
    const updatedIds = playlist.item_ids.filter(
      (id) => id !== song.id
    );

    const updated = await this.service.updatePlaylist(
      playlist.id,
      { item_ids: updatedIds }
    );

    this.playlists = this.playlists.map((item) =>
      item.id === updated.id ? updated : item
    );

    this.renderPlaylistTracks(updated);

    requestOpenPlaylist({
      id: updated.id,
      name: updated.name,
      description: updated.description,
      itemIds: updated.item_ids,
    });

    this.showMessage(
      `Canción eliminada de "${updated.name}".`
    );
  } catch (error) {
    this.showMessage(
      error instanceof Error
        ? error.message
        : "No se pudo quitar la canción."
    );
  }
});

row.append(
  artwork,
  info,
  duration,
  playButton,
  removeButton
);

list.append(row);


  }
}


private showPlaylist(playlist: UserPlaylist): void {
  this.activePlaylistId = playlist.id;
  this.renderPlaylistTracks(playlist);

  requestOpenPlaylist({
    id: playlist.id,
    name: playlist.name,
    description: playlist.description,
    itemIds: playlist.item_ids,
  });

  this.showMessage(
    `Playlist "${playlist.name}" abierta.`
  );
}

private async removeTrackFromPlaylist(trackId: string): Promise<void> {
  const playlist = this.playlists.find(
    (item) => item.id === this.activePlaylistId
  );

  if (!playlist) {
    this.showMessage("Selecciona primero una playlist personal.");
    return;
  }

  if (!playlist.item_ids.includes(trackId)) {
    this.showMessage("La canción no está en esta playlist.");
    return;
  }

  try {
    const updatedIds = playlist.item_ids.filter(
      (id) => id !== trackId
    );

    const updated = await this.service.updatePlaylist(
      playlist.id,
      { item_ids: updatedIds }
    );

    this.playlists = this.playlists.map((item) =>
      item.id === updated.id ? updated : item
    );

    requestOpenPlaylist({
      id: updated.id,
      name: updated.name,
      description: updated.description,
      itemIds: updated.item_ids,
    });

    this.showMessage(
      `Canción eliminada de "${updated.name}".`
    );
  } catch (error) {
    this.showMessage(
      error instanceof Error
        ? error.message
        : "No se pudo quitar la canción."
    );
  }
}



  private showMessage(message: string): void {
    const element = this.container.querySelector(
      "#playlist-message"
    );

    if (element) element.textContent = message;
  }
}
