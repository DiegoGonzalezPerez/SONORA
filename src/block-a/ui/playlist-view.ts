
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
private activeDialog: HTMLDialogElement | null = null;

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

  private createPlaylist(): void {
    const { dialog, content, footer } = this.createDialogShell(
      "TU BIBLIOTECA",
      "Nueva playlist",
      "Dale un nombre para encontrarla fácilmente.",
    );

    const form = document.createElement("form");
    form.className = "playlist-dialog-form";
    form.id = "playlist-create-form";

    const label = document.createElement("label");
    label.className = "playlist-dialog-label";
    label.htmlFor = "playlist-name-input";
    label.textContent = "Nombre de la playlist";

    const input = document.createElement("input");
    input.id = "playlist-name-input";
    input.className = "playlist-dialog-input";
    input.name = "playlistName";
    input.type = "text";
    input.maxLength = 80;
    input.required = true;
    input.autocomplete = "off";
    input.placeholder = "Por ejemplo, Mis favoritas";

    const errorMessage = document.createElement("p");
    errorMessage.className = "playlist-dialog-error";
    errorMessage.setAttribute("role", "status");
    errorMessage.setAttribute("aria-live", "polite");

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "playlist-picker-cancel";
    cancelButton.textContent = "Cancelar";
    cancelButton.addEventListener("click", () => dialog.close());

    const createButton = document.createElement("button");
    createButton.type = "submit";
    createButton.setAttribute("form", form.id);
    createButton.className = "playlist-dialog-primary";
    createButton.textContent = "Crear playlist";

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) {
        errorMessage.textContent = "Escribe un nombre para la playlist.";
        input.focus();
        return;
      }

      createButton.disabled = true;
      cancelButton.disabled = true;
      createButton.textContent = "Creando…";
      void this.service.createPlaylist(name).then(async () => {
        dialog.close();
        this.showMessage("Playlist creada correctamente.");
        await this.load();
      }).catch((error: unknown) => {
        errorMessage.textContent = error instanceof Error
          ? error.message
          : "Error al crear playlist.";
        createButton.disabled = false;
        cancelButton.disabled = false;
        createButton.textContent = "Crear playlist";
      });
    });

    form.append(label, input, errorMessage);
    footer.append(cancelButton, createButton);
    content.append(form, footer);
    this.showDialog(dialog);
    input.focus();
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

    deleteButton.addEventListener("click", () => {
      this.confirmDeletePlaylist(playlist);
    });

    actions.append(deleteButton);
    card.append(coverButton, actions);
    list.append(card);
  });
}

private confirmDeletePlaylist(playlist: UserPlaylist): void {
  const { dialog, content, footer } = this.createDialogShell(
    "TU BIBLIOTECA",
    "Eliminar playlist",
    playlist.name,
  );

  const warning = document.createElement("p");
  warning.className = "playlist-dialog-warning";
  warning.textContent =
    "Se eliminará esta playlist, pero no se borrarán los archivos de tu dispositivo. Esta acción no se puede deshacer.";

  const errorMessage = document.createElement("p");
  errorMessage.className = "playlist-dialog-error";
  errorMessage.setAttribute("role", "status");
  errorMessage.setAttribute("aria-live", "polite");

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "playlist-picker-cancel";
  cancelButton.textContent = "Cancelar";
  cancelButton.addEventListener("click", () => dialog.close());

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "playlist-dialog-danger";
  deleteButton.textContent = "Eliminar playlist";
  deleteButton.addEventListener("click", async () => {
    deleteButton.disabled = true;
    cancelButton.disabled = true;
    deleteButton.textContent = "Eliminando…";
    try {
      await this.service.deletePlaylist(playlist.id);
      if (this.activePlaylistId === playlist.id) {
        this.activePlaylistId = null;
        const tracksContainer = this.container.querySelector<HTMLElement>(
          "#playlist-tracks-container",
        );
        if (tracksContainer) tracksContainer.hidden = true;
      }
      dialog.close();
      await this.load();
      this.showMessage(`Playlist "${playlist.name}" eliminada.`);
    } catch (error) {
      errorMessage.textContent = error instanceof Error
        ? error.message
        : "Error al eliminar playlist.";
      deleteButton.disabled = false;
      cancelButton.disabled = false;
      deleteButton.textContent = "Eliminar playlist";
    }
  });

  footer.append(cancelButton, deleteButton);
  content.append(warning, errorMessage, footer);
  this.showDialog(dialog);
  cancelButton.focus();
}



private addTrackToPlaylist(trackId: string): void {
  if (this.playlists.length === 0) {
    this.showMessage("Primero debes crear una playlist.");
    return;
  }

  const track = this.tracks.find((item) => item.id === trackId);
  if (!track) {
    this.showMessage("No se encontró la canción seleccionada.");
    return;
  }

  const { dialog, content, footer } = this.createDialogShell(
    "TU BIBLIOTECA",
    "Añadir a playlist",
    `${track.title} · ${track.creator}`,
  );

  const list = document.createElement("div");
  list.className = "playlist-picker-list";
  list.setAttribute("role", "list");

  this.playlists.forEach((playlist, index) => {
    const alreadyAdded = playlist.item_ids.includes(trackId);
    const listItem = document.createElement("div");
    listItem.setAttribute("role", "listitem");

    const option = document.createElement("button");
    option.type = "button";
    option.className = "playlist-picker-option";
    option.disabled = alreadyAdded;
    option.setAttribute(
      "aria-label",
      alreadyAdded
        ? `${playlist.name}, la canción ya está añadida`
        : `Añadir a ${playlist.name}`,
    );

    const cover = document.createElement("span");
    cover.className = "playlist-picker-cover";
    cover.dataset.variant = String(index % 4);
    cover.textContent = "♫";
    cover.setAttribute("aria-hidden", "true");

    const info = document.createElement("span");
    info.className = "playlist-picker-info";

    const name = document.createElement("strong");
    name.textContent = playlist.name;

    const count = document.createElement("span");
    const songCount = playlist.item_ids.length;
    count.textContent = `${songCount} ${songCount === 1 ? "canción" : "canciones"}`;

    info.append(name, count);

    const status = document.createElement("span");
    status.className = "playlist-picker-status";
    status.textContent = alreadyAdded ? "Añadida" : "+";
    status.setAttribute("aria-hidden", "true");

    option.append(cover, info, status);
    if (!alreadyAdded) {
      option.addEventListener("click", () => {
        dialog.close();
        void this.saveTrackToPlaylist(trackId, playlist);
      });
    }

    listItem.append(option);
    list.append(listItem);
  });

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "playlist-picker-cancel";
  cancelButton.textContent = "Cancelar";
  cancelButton.addEventListener("click", () => dialog.close());
  footer.append(cancelButton);

  content.append(list, footer);
  this.showDialog(dialog);
  (list.querySelector<HTMLButtonElement>("button:not(:disabled)") ?? cancelButton).focus();
}

private async saveTrackToPlaylist(
  trackId: string,
  playlist: UserPlaylist,
): Promise<void> {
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

private createDialogShell(
  eyebrowText: string,
  titleText: string,
  subtitleText: string,
): {
  dialog: HTMLDialogElement;
  content: HTMLDivElement;
  footer: HTMLDivElement;
} {
  const dialog = document.createElement("dialog");
  dialog.className = "playlist-picker-dialog";
  dialog.setAttribute("aria-labelledby", "playlist-dialog-title");

  const content = document.createElement("div");
  content.className = "playlist-picker-content";

  const header = document.createElement("div");
  header.className = "playlist-picker-header";

  const heading = document.createElement("div");
  heading.className = "playlist-picker-heading";

  const eyebrow = document.createElement("span");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = eyebrowText;

  const title = document.createElement("h2");
  title.id = "playlist-dialog-title";
  title.textContent = titleText;
  heading.append(eyebrow, title);

  if (subtitleText) {
    const subtitle = document.createElement("p");
    subtitle.className = "playlist-picker-subtitle";
    subtitle.textContent = subtitleText;
    subtitle.title = subtitleText;
    heading.append(subtitle);
  }

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "playlist-picker-close";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Cerrar diálogo");
  closeButton.addEventListener("click", () => dialog.close());
  header.append(heading, closeButton);

  const footer = document.createElement("div");
  footer.className = "playlist-picker-footer";
  content.append(header);
  dialog.append(content);

  return { dialog, content, footer };
}

private showDialog(dialog: HTMLDialogElement): void {
  this.activeDialog?.close();
  const returnFocus =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  this.activeDialog = dialog;

  dialog.addEventListener("click", (event) => {
    const bounds = dialog.getBoundingClientRect();
    if (
      event.target === dialog &&
      (event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom)
    ) {
      dialog.close();
    }
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (this.activeDialog === dialog) this.activeDialog = null;
    if (!this.activeDialog && returnFocus?.isConnected) returnFocus.focus();
  });

  document.body.append(dialog);
  dialog.showModal();
}

  private showMessage(message: string): void {
    const element = this.container.querySelector(
      "#playlist-message"
    );

    if (element) element.textContent = message;
  }
}
