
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

  
constructor(container: HTMLElement) {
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

    playlists.forEach((playlist) => {
      const row = document.createElement("div");
      row.className = "playlist-item";

      
        const name = document.createElement("button");
        name.type = "button";
        name.className = "playlist-name";
        name.textContent = playlist.name;

        
name.addEventListener("click", () => {
  this.showPlaylist(playlist);

  this.container
    .querySelectorAll(".playlist-name")
    .forEach((button) => {
      button.classList.remove("active");
    });

  name.classList.add("active");
});



      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "Eliminar";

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

      row.append(name, deleteButton);
      list.append(row);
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





private showPlaylist(playlist: UserPlaylist): void {
  this.activePlaylistId = playlist.id;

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
