import type { MediaItem, PlayerEngine, PlayerState, Playlist, RepeatMode, UserPreferences } from "../../shared/types";
import type { AuthService } from "../auth/auth-service";
import { requestAddTrackToPlaylist } from "../playlists/playlist-events";

import {
  PLAYLIST_OPEN_EVENT,
  type PlaylistOpenDetail,
  requestRemoveTrackFromPlaylist,
} from "../playlists/playlist-events";



export class PlayerApp {
  private activePlaylist: Playlist;
  private visibleItems: MediaItem[];
  private favoriteIds = new Set<string>();
  private readonly elements: Elements;
  private readonly unsubscribe: () => void;
  private noticeTimer = 0;
  private activeUserPlaylistId: string | null = null;
  private activeUserPlaylist: PlaylistOpenDetail | null = null;
  private appliedPreferencesUserId: string | null = null;

  private readonly handleVideoFullscreenChange = (): void => {
    const expanded = document.fullscreenElement === this.elements.videoStudioPanel;
    this.elements.videoExpandButton.textContent = expanded ? "⛶ Reducir vídeo" : "⛶ Ampliar vídeo";
    this.elements.videoExpandButton.setAttribute("aria-label", expanded ? "Reducir vídeo" : "Ampliar vídeo");
    this.elements.videoExpandButton.setAttribute("aria-pressed", String(expanded));
    this.elements.videoFullscreenStatus.hidden = true;
  };

  private readonly toggleVideoFullscreen = async (): Promise<void> => {
    this.elements.videoFullscreenStatus.hidden = true;
    try {
      if (document.fullscreenElement === this.elements.videoStudioPanel) {
        await document.exitFullscreen();
      } else {
        await this.elements.videoStudioPanel.requestFullscreen();
      }
    } catch (error) {
      this.elements.videoFullscreenStatus.textContent = error instanceof Error
        ? `No se pudo cambiar el tamaño del vídeo: ${error.message}`
        : "No se pudo cambiar el tamaño del vídeo.";
      this.elements.videoFullscreenStatus.hidden = false;
    }
  };

  private readonly exitVideoFullscreenForAudio = async (): Promise<void> => {
    try {
      await document.exitFullscreen();
    } catch (error) {
      this.elements.statusMessage.textContent = error instanceof Error
        ? `No se pudo salir de pantalla completa: ${error.message}`
        : "No se pudo salir de pantalla completa.";
      this.elements.statusMessage.classList.add("visible");
    }
  };


private readonly handleOpenPlaylist = (event: Event): void => {
  const playlist = (
    event as CustomEvent<PlaylistOpenDetail>
  ).detail;

  if (!playlist) return;

  this.openUserPlaylist(playlist);
};


  constructor(
    private readonly items: MediaItem[],
    private readonly playlists: Playlist[],
    private readonly player: PlayerEngine,
    private readonly auth: AuthService,
  ) {
    this.activePlaylist = playlists[0];
    this.visibleItems = this.items;
    this.elements = collectElements();
    this.bindControls();

window.addEventListener(
  PLAYLIST_OPEN_EVENT,
  this.handleOpenPlaylist
);

    this.renderPlaylists();
    this.renderItems();
    this.unsubscribe = this.player.subscribe((state) => this.renderPlayer(state));
    this.auth.subscribe((state) => {
      const userId = state.user?.id ?? null;
      if (userId !== this.appliedPreferencesUserId) {
        this.appliedPreferencesUserId = userId;
        this.applyAuthState(state.user?.preferences ?? null);
      }
      this.favoriteIds = new Set(state.user?.preferences.favoriteIds ?? []);
      this.renderItems();
    });
    this.elements.catalogCount.textContent = `${this.visibleItems.length} pistas`;
  }

  dispose(): void {
    this.unsubscribe();
    window.clearTimeout(this.noticeTimer);
    this.elements.videoExpandButton.removeEventListener("click", this.toggleVideoFullscreen);
    window.removeEventListener(
  PLAYLIST_OPEN_EVENT,
  this.handleOpenPlaylist
);
      document.removeEventListener("fullscreenchange", this.handleVideoFullscreenChange);
  }

  addImportedItems(importedItems: MediaItem[]): void {
    const newItems = importedItems.filter(
      (item) => !this.items.some((existing) => existing.id === item.id),
    );
    if (newItems.length === 0) return;

    this.items.push(...newItems);

    const allItemsPlaylist = this.playlists.find((playlist) => playlist.id === "all");
    if (allItemsPlaylist) {
      const knownIds = new Set(allItemsPlaylist.itemIds);
      newItems.forEach((item) => {
        if (!knownIds.has(item.id)) allItemsPlaylist.itemIds.push(item.id);
      });
    }

    if (!this.activeUserPlaylist && this.activePlaylist.id === "all") {
      this.visibleItems = this.items;
      this.elements.catalogCount.textContent = `${this.visibleItems.length} pistas`;
      this.renderItems();
    }
  }

  private bindControls(): void {
    this.elements.collectionList.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-playlist-id]");
      if (button) this.selectPlaylist(button.dataset.playlistId ?? "");
    });
    this.elements.trackList.addEventListener("click", (event) => {
      
if ((event.target as HTMLElement).closest(
  "[data-favorite-id], [data-add-playlist-id], [data-remove-playlist-id]"
)) return;

      const row = (event.target as HTMLElement).closest<HTMLElement>("[data-track-id]");
      if (row) void this.playItem(row.dataset.trackId ?? "");
    });

this.elements.trackList.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement)
    .closest<HTMLButtonElement>("[data-remove-playlist-id]");

  if (!button) return;

  event.stopPropagation();

  const trackId = button.dataset.removePlaylistId;
  if (!trackId) return;

  requestRemoveTrackFromPlaylist(trackId);
});


this.elements.trackList.addEventListener("click", (event) => {
  const favorite = (event.target as HTMLElement)
    .closest<HTMLButtonElement>("[data-favorite-id]");

  if (!favorite) return;

  event.stopPropagation();

  void this.toggleFavorite(
    favorite.dataset.favoriteId ?? ""
  );
});

    this.elements.trackList.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      
if ((event.target as HTMLElement).closest(
  "[data-favorite-id], [data-add-playlist-id], [data-remove-playlist-id]"
)) return;

      const row = (event.target as HTMLElement).closest<HTMLElement>("[data-track-id]");
      if (row) {
        event.preventDefault();
        void this.playItem(row.dataset.trackId ?? "");
      }
    });
this.elements.trackList.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement)
    .closest<HTMLButtonElement>("[data-add-playlist-id]");

  if (!button) return;

  event.stopPropagation();

  const trackId = button.dataset.addPlaylistId;

  if (!trackId) return;

  if (!this.auth.getSnapshot().user) {
    this.auth.setMode("login");
    document.getElementById("auth-button")?.click();
    return;
  }

  requestAddTrackToPlaylist(trackId);
});

    this.elements.featurePlay.addEventListener("click", () => {
      const firstItem = this.visibleItems[0];
      if (!firstItem) return;
      const state = this.player.getSnapshot();
      if (state.currentItem?.id === firstItem.id && state.phase === "playing") {
        this.player.pause();
      } else {
        void this.playItem(firstItem.id);
      }
    });
    this.elements.playButton.addEventListener("click", () => void this.player.togglePlay());
    this.elements.previousButton.addEventListener("click", () => void this.player.previous());
    this.elements.nextButton.addEventListener("click", () => void this.player.next());
    this.elements.shuffleButton.addEventListener("click", () => this.player.toggleShuffle());
    this.elements.shuffleButton.addEventListener("click", () => void this.persistCurrentPreferences());
    this.elements.repeatButton.addEventListener("click", () => this.player.cycleRepeatMode());
    this.elements.repeatButton.addEventListener("click", () => void this.persistCurrentPreferences());
    this.elements.seekSlider.addEventListener("input", () => this.player.seek(Number(this.elements.seekSlider.value)));
    this.elements.volumeSlider.addEventListener("input", () => this.player.setVolume(Number(this.elements.volumeSlider.value)));
    this.elements.volumeSlider.addEventListener("change", () => void this.persistCurrentPreferences());
    this.elements.muteButton.addEventListener("click", () => this.player.toggleMute());
    this.elements.muteButton.addEventListener("click", () => void this.persistCurrentPreferences());
    this.elements.videoExpandButton.addEventListener("click", this.toggleVideoFullscreen);
    document.addEventListener("fullscreenchange", this.handleVideoFullscreenChange);
    this.elements.nowTitle.addEventListener("click", () => {
      document.querySelector<HTMLButtonElement>(
        '[data-sonora-section="estudio"]',
      )?.click();
    });
    this.elements.karaokeShortcut.addEventListener("click", () => {
      document.querySelector<HTMLButtonElement>(
        '[data-sonora-section="karaoke"]',
      )?.click();
    });
  }


private openUserPlaylist(playlist: PlaylistOpenDetail): void {
  this.activeUserPlaylistId = playlist.id;
  this.activeUserPlaylist = playlist;

this.elements.collectionList
  .querySelectorAll("[data-playlist-id]")
  .forEach((button) => {
    button.classList.remove("active");
    button.setAttribute("aria-current", "false");
  });

  this.visibleItems = playlist.itemIds
    .map((id) => this.items.find((item) => item.id === id))
    .filter((item): item is MediaItem => item !== undefined);

  this.elements.collectionName.textContent = playlist.name;
  this.elements.catalogHeading.textContent = playlist.name;
  this.elements.featureTitle.textContent = playlist.name;

  this.elements.featureDescription.textContent =
    playlist.description || "Tu selección personal de canciones.";

  this.elements.catalogCount.textContent =
    `${this.visibleItems.length} ${
      this.visibleItems.length === 1 ? "pista" : "pistas"
    }`;

  this.renderItems();


if (this.visibleItems.length === 0) {
  const emptyMessage = document.createElement("li");
  emptyMessage.className = "playlist-empty-message";
  emptyMessage.textContent =
    "Esta playlist está vacía. Añade canciones desde Todo el catálogo.";

  this.elements.trackList.append(emptyMessage);
}

  this.renderPlayer(this.player.getSnapshot());
}


  private selectPlaylist(id: string): void {

this.activeUserPlaylistId = null;
    this.activeUserPlaylist = null;

    const playlist = this.playlists.find((entry) => entry.id === id);
    if (!playlist) return;
    this.activePlaylist = playlist;
    this.visibleItems = playlist.itemIds
      .map((itemId) => this.items.find((item) => item.id === itemId))
      .filter((item): item is MediaItem => item !== undefined);
    this.elements.collectionName.textContent = playlist.name;
    this.elements.catalogHeading.textContent = playlist.name === "Todo el catálogo" ? "Para explorar" : playlist.name;
    this.elements.featureTitle.textContent = playlist.name === "Todo el catálogo" ? "Tu próximo sonido favorito" : playlist.name;
    this.elements.featureDescription.textContent = playlist.description;
    this.elements.catalogCount.textContent = `${this.visibleItems.length} ${this.visibleItems.length === 1 ? "pista" : "pistas"}`;
    this.renderPlaylists();
    this.renderItems();
    this.renderPlayer(this.player.getSnapshot());
  }

  private renderPlaylists(): void {
    this.elements.collectionList.innerHTML = this.playlists.map((playlist) => `
      <button class="collection-button${playlist.id === this.activePlaylist.id ? " active" : ""}" type="button" data-playlist-id="${escapeAttribute(playlist.id)}" aria-current="${playlist.id === this.activePlaylist.id ? "page" : "false"}">
        <span class="collection-icon" aria-hidden="true">${playlist.id === "video" ? "▣" : playlist.id === "audio" ? "♫" : "◫"}</span>
        <span>${escapeHtml(playlist.name)}</span>
      </button>
    `).join("");
  }

  private renderItems(): void {
    this.elements.trackList.innerHTML = this.visibleItems.map((item, index) => `
      <li class="track-row">
        <div class="track-select${this.favoriteIds.has(item.id) ? " favorite" : ""}" role="button" tabindex="0" data-track-id="${escapeAttribute(item.id)}" aria-label="Reproducir ${escapeAttribute(item.title)}">
          <span class="track-index">${String(index + 1).padStart(2, "0")}</span>
          <span class="track-main">
            <span class="track-artwork" style="background:${escapeAttribute(item.artwork)}" aria-hidden="true">${item.kind === "video" ? "▣" : "♫"}</span>
            <span class="track-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.creator)}</span></span>
          </span>
          <span class="track-kind">${item.kind === "video" ? "Vídeo" : "Audio"}<button class="favorite-button${this.favoriteIds.has(item.id) ? " active" : ""}" type="button" data-favorite-id="${escapeAttribute(item.id)}" aria-label="${this.favoriteIds.has(item.id) ? "Quitar de favoritos" : "Añadir a favoritos"}" aria-pressed="${this.favoriteIds.has(item.id)}">${this.favoriteIds.has(item.id) ? "★" : "☆"}</button></span>
          
<span class="track-duration">${formatTime(item.duration)}</span>
<button class="add-to-playlist-button" type="button"
  data-add-playlist-id="${escapeAttribute(item.id)}"
  aria-label="Añadir ${escapeAttribute(item.title)} a una playlist"
  title="Añadir a playlist">＋</button>


${this.activeUserPlaylistId ? `
  <button
    class="remove-from-playlist-button"
    type="button"
    data-remove-playlist-id="${escapeAttribute(item.id)}"
    title="Quitar de esta playlist"
    aria-label="Quitar ${escapeAttribute(item.title)} de esta playlist"
  >−</button>
` : ""}


        </div>
      </li>
    `).join("");
  }

  private async playItem(id: string): Promise<void> {
    const item = this.visibleItems.find((entry) => entry.id === id);
    if (!item) return;
    await this.player.play(item, this.visibleItems.map((entry) => entry.id));
    await this.persistCurrentPreferences(item.id);
  }

  private applyAuthState(preferences: UserPreferences | null): void {
    if (!preferences) return;
    this.player.setVolume(preferences.volume);
    this.player.setMuted(
      preferences.mutePreferenceExplicit ? preferences.muted : false,
      preferences.mutePreferenceExplicit === true,
    );
    if (preferences.repeatMode) this.player.setRepeatMode(preferences.repeatMode);
    this.player.setShuffle(preferences.shuffle);
  }

  private async persistCurrentPreferences(lastMediaId?: string): Promise<void> {
    const playerState = this.player.getSnapshot();
    const user = this.auth.getSnapshot().user;
    if (!user) return;
    await this.auth.updatePreferences({
      ...user.preferences,
      volume: playerState.volume,
      muted: playerState.preferredMuted,
      mutePreferenceExplicit: playerState.mutePreferenceExplicit,
      repeatMode: playerState.repeatMode,
      shuffle: playerState.shuffle,
      lastMediaId: lastMediaId ?? playerState.currentItem?.id ?? user.preferences.lastMediaId,
    });
  }

  private async toggleFavorite(id: string): Promise<void> {
    if (!id) return;
    const user = this.auth.getSnapshot().user;
    if (!user) {
      this.auth.setMode("login");
      document.getElementById("auth-button")?.click();
      return;
    }
    if (this.favoriteIds.has(id)) this.favoriteIds.delete(id);
    else this.favoriteIds.add(id);
    await this.auth.updatePreferences({
      ...user.preferences,
      favoriteIds: [...this.favoriteIds],
    });
  }

  private renderPlayer(state: PlayerState): void {
    const item = state.currentItem;
    if (
      item?.kind !== "video"
      && document.fullscreenElement === this.elements.videoStudioPanel
    ) {
      void this.exitVideoFullscreenForAudio();
    }

    this.elements.nowTitle.textContent = item?.title ?? "Nada en reproducción";
    this.elements.nowTitle.disabled = !item;
    this.elements.nowTitle.setAttribute(
      "aria-label",
      item ? `Abrir Estudio para ${item.title}` : "No hay ninguna pista en reproducción",
    );
    this.elements.nowCreator.textContent = item?.creator ?? "Elige una pista del catálogo";
    this.elements.featureKind.textContent = item
      ? item.kind === "video"
        ? "VÍDEO EN REPRODUCCIÓN"
        : "AUDIO EN REPRODUCCIÓN"
      : this.activeUserPlaylist
        ? "MI PLAYLIST"
        : "SONORA ORIGINALS";
    this.elements.featureTitle.textContent =
      item?.title ??
      this.activeUserPlaylist?.name ??
      (this.activePlaylist.id === "all" ? "Tu próximo sonido favorito" : this.activePlaylist.name);
    this.elements.featureDescription.textContent =
      item?.description ??
      (this.activeUserPlaylist
        ? this.activeUserPlaylist.description || "Tu selección personal de canciones."
        : this.activePlaylist.description);
    this.elements.audioArtwork.hidden = false;
    this.elements.videoStudioPanel.hidden = item?.kind !== "video";
    this.elements.videoStudioTitle.textContent = item?.title ?? "";
    this.elements.videoStage.setAttribute(
      "aria-label",
      item?.kind === "video" ? `Vídeo de ${item.title}` : "Reproductor de vídeo",
    );
    this.elements.videoStage.classList.toggle("is-playing", state.phase === "playing" && item?.kind === "video");
    this.elements.nowArtwork.style.background = item?.artwork ?? "linear-gradient(135deg, #302344, #181a20)";
    this.elements.nowArtwork.textContent = item?.kind === "video" ? "▣" : "♫";
    this.elements.mediaTypeChip.hidden = !item;
    this.elements.mediaTypeChip.textContent = item?.kind === "video" ? "VÍDEO" : "AUDIO";

    const isPlaying = state.phase === "playing";
    this.elements.playButton.textContent = isPlaying ? "Ⅱ" : "▶";
    this.elements.playButton.setAttribute("aria-label", isPlaying ? "Pausar" : "Reproducir");
    this.elements.playButton.disabled = !item;
    this.elements.featurePlay.disabled = this.visibleItems.length === 0;
    this.elements.featurePlay.innerHTML = `${isPlaying ? "Ⅱ" : "▶"} ${isPlaying ? "Pausar" : "Reproducir"}`;

    const duration = state.duration || item?.duration || 0;
    this.elements.seekSlider.max = String(duration);
    this.elements.seekSlider.value = String(Math.min(state.currentTime, duration));
    this.elements.seekSlider.disabled = !item || state.duration <= 0;
    this.elements.elapsedTime.textContent = formatTime(state.currentTime);
    this.elements.totalTime.textContent = formatTime(duration);
    this.elements.volumeSlider.value = String(state.volume);
    this.elements.volumeIcon.textContent = state.muted || state.volume === 0 ? "◌" : "◖";
    this.elements.muteButton.setAttribute("aria-label", state.muted ? "Activar sonido" : "Silenciar");
    this.elements.muteButton.setAttribute("aria-pressed", String(state.muted));

    this.elements.shuffleButton.classList.toggle("selected", state.shuffle);
    this.elements.shuffleButton.setAttribute("aria-pressed", String(state.shuffle));
    this.elements.shuffleButton.setAttribute("aria-label", state.shuffle ? "Desactivar reproducción aleatoria" : "Activar reproducción aleatoria");
    this.elements.repeatButton.classList.toggle("selected", state.repeatMode !== "off");
    this.elements.repeatButton.dataset.mode = state.repeatMode;
    this.elements.repeatButton.setAttribute("aria-pressed", String(state.repeatMode !== "off"));
    this.elements.repeatButton.setAttribute("aria-label", repeatLabel(state.repeatMode));
    const message = state.error
      ?? state.playbackNotice
      ?? (state.phase === "loading" ? "Preparando la reproducción…" : "");
    this.elements.statusMessage.textContent = message;
    this.elements.statusMessage.classList.toggle("visible", Boolean(message));
    if (state.error) {
      window.clearTimeout(this.noticeTimer);
      this.noticeTimer = window.setTimeout(() => this.elements.statusMessage.classList.remove("visible"), 7_000);
    }
  }
}

interface Elements {
  collectionList: HTMLElement;
  collectionName: HTMLElement;
  catalogHeading: HTMLElement;
  catalogCount: HTMLElement;
  trackList: HTMLOListElement;
  featureTitle: HTMLElement;
  featureDescription: HTMLElement;
  featureKind: HTMLElement;
  featurePlay: HTMLButtonElement;
  audioArtwork: HTMLElement;
  videoStudioPanel: HTMLElement;
  videoStudioTitle: HTMLElement;
  videoExpandButton: HTMLButtonElement;
  videoFullscreenStatus: HTMLElement;
  videoStage: HTMLVideoElement;
  nowArtwork: HTMLElement;
  nowTitle: HTMLButtonElement;
  nowCreator: HTMLElement;
  mediaTypeChip: HTMLElement;
  playButton: HTMLButtonElement;
  previousButton: HTMLButtonElement;
  nextButton: HTMLButtonElement;
  shuffleButton: HTMLButtonElement;
  repeatButton: HTMLButtonElement;
  seekSlider: HTMLInputElement;
  elapsedTime: HTMLElement;
  totalTime: HTMLElement;
  volumeSlider: HTMLInputElement;
  muteButton: HTMLButtonElement;
  volumeIcon: HTMLElement;
  karaokeShortcut: HTMLButtonElement;
  statusMessage: HTMLElement;
}

function collectElements(): Elements {
  return {
    collectionList: requiredElement("collection-list"),
    collectionName: requiredElement("collection-name"),
    catalogHeading: requiredElement("catalog-heading"),
    catalogCount: requiredElement("catalog-count"),
    trackList: requiredElement("track-list") as HTMLOListElement,
    featureTitle: requiredElement("feature-title"),
    featureDescription: requiredElement("feature-description"),
    featureKind: requiredElement("feature-kind"),
    featurePlay: requiredElement("feature-play") as HTMLButtonElement,
    audioArtwork: requiredElement("audio-artwork"),
    videoStudioPanel: requiredElement("video-studio-panel"),
    videoStudioTitle: requiredElement("video-studio-title"),
    videoExpandButton: requiredElement("video-expand-button") as HTMLButtonElement,
    videoFullscreenStatus: requiredElement("video-fullscreen-status"),
    videoStage: requiredElement("video-stage") as HTMLVideoElement,
    nowArtwork: requiredElement("now-artwork"),
    nowTitle: requiredElement("now-title") as HTMLButtonElement,
    nowCreator: requiredElement("now-creator"),
    mediaTypeChip: requiredElement("media-type-chip"),
    playButton: requiredElement("play-button") as HTMLButtonElement,
    previousButton: requiredElement("previous-button") as HTMLButtonElement,
    nextButton: requiredElement("next-button") as HTMLButtonElement,
    shuffleButton: requiredElement("shuffle-button") as HTMLButtonElement,
    repeatButton: requiredElement("repeat-button") as HTMLButtonElement,
    seekSlider: requiredElement("seek-slider") as HTMLInputElement,
    elapsedTime: requiredElement("elapsed-time"),
    totalTime: requiredElement("total-time"),
    volumeSlider: requiredElement("volume-slider") as HTMLInputElement,
    muteButton: requiredElement("mute-button") as HTMLButtonElement,
    volumeIcon: requiredElement("mute-button").querySelector<HTMLElement>(".volume-icon") ?? requiredElement("mute-button"),
    karaokeShortcut: requiredElement("karaoke-shortcut") as HTMLButtonElement,
    statusMessage: requiredElement("status-message"),
  };
}

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`No se encontró el elemento requerido #${id}.`);
  return element;
}

function formatTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function repeatLabel(mode: RepeatMode): string {
  if (mode === "one") return "Repetir pista actual";
  if (mode === "all") return "Repetir cola completa";
  return "Activar repetición";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

function escapeAttribute(value: string): string {
  return escapeHtml(value);
}
