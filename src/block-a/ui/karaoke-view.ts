import type { PlayerEngine, PlayerState, Track } from "../../shared/types";
import {
  LyricsRateLimitError,
  findTrackLyrics,
  toLyricsDocument,
} from "../lyrics/lrclib-service";
import type { LyricsDocument, LyricLine } from "../lyrics/lyrics-parser";

interface SectionChangeDetail {
  section: string;
}

export class KaraokeView {
  private readonly elements = collectElements();
  private readonly unsubscribe: () => void;
  private readonly lyricsByTrack = new Map<string, LyricsDocument | null>();
  private state: PlayerState;
  private currentTrackId: string | null = null;
  private currentTrack: Track | null = null;
  private requestController: AbortController | null = null;
  private requestVersion = 0;
  private sectionActive = false;
  private lyricLines: LyricLine[] = [];
  private lastActiveLine = -2;
  private synchronized = false;

  private readonly handleSectionChange = (event: Event): void => {
    const detail = (event as CustomEvent<SectionChangeDetail>).detail;
    this.sectionActive = detail?.section === "karaoke";

    if (this.sectionActive) this.showTrackLyrics();
  };

  constructor(player: PlayerEngine) {
    this.state = player.getSnapshot();
    document.addEventListener("sonora:section-change", this.handleSectionChange);
    this.unsubscribe = player.subscribe((state) => this.handlePlayerState(state));
    this.handlePlayerState(this.state);
    this.elements.retryButton.addEventListener("click", this.handleRetry);
  }

  dispose(): void {
    this.unsubscribe();
    document.removeEventListener("sonora:section-change", this.handleSectionChange);
    this.elements.retryButton.removeEventListener("click", this.handleRetry);
    this.cancelPendingRequest();
    this.lyricsByTrack.clear();
  }

  private readonly handleRetry = (): void => {
    if (!this.currentTrack || this.currentTrack.kind !== "audio") return;
    this.lyricsByTrack.delete(this.currentTrack.id);
    void this.loadTrackLyrics(this.currentTrack);
  };

  private handlePlayerState(state: PlayerState): void {
    this.state = state;
    const track = state.currentItem;

    if (track?.id !== this.currentTrackId) {
      this.cancelPendingRequest();
      this.currentTrackId = track?.id ?? null;
      this.currentTrack = track;
      this.lyricLines = [];
      this.lastActiveLine = -2;
      this.synchronized = false;
      this.elements.lyrics.replaceChildren();
      this.elements.syncBadge.hidden = true;
      this.elements.sourceLink.hidden = true;
      this.elements.retryButton.hidden = true;
      this.elements.title.textContent = track?.title ?? "Karaoke";
      this.elements.artist.textContent = track?.creator ?? "Reproduce una canción para ver su letra.";

      if (!track) {
        this.showNoTrackMessage();
      } else if (track.kind !== "audio") {
        this.elements.message.textContent = "La búsqueda de letras está disponible para pistas de audio.";
      } else if (this.lyricsByTrack.has(track.id)) {
        this.renderLyricsDocument(this.lyricsByTrack.get(track.id) ?? null);
      } else {
        void this.loadTrackLyrics(track);
      }
    }

    this.updateActiveLine(state.currentTime);
  }

  private async loadTrackLyrics(track: Track): Promise<void> {
    this.cancelPendingRequest();
    const requestVersion = this.requestVersion;
    const controller = new AbortController();
    this.requestController = controller;
    this.elements.message.textContent = "Buscando letra en LRCLIB…";
    this.elements.retryButton.hidden = true;
    this.elements.syncBadge.hidden = true;
    this.elements.sourceLink.hidden = true;

    try {
      const lyrics = await findTrackLyrics(track, controller.signal);
      if (!this.isCurrentRequest(track, controller, requestVersion)) return;

      const document = lyrics ? toLyricsDocument(lyrics) : null;
      this.lyricsByTrack.set(track.id, document);
      this.renderLyricsDocument(document);
    } catch (error) {
      if (!this.isCurrentRequest(track, controller, requestVersion)) return;

      this.elements.message.textContent = error instanceof Error
        ? error.message
        : "No se pudo consultar LRCLIB.";
      this.elements.retryButton.hidden = error instanceof LyricsRateLimitError;
    } finally {
      if (this.requestController === controller) this.requestController = null;
    }
  }

  private isCurrentRequest(
    track: Track,
    controller: AbortController,
    requestVersion: number,
  ): boolean {
    return !controller.signal.aborted
      && this.requestVersion === requestVersion
      && this.currentTrackId === track.id;
  }

  private cancelPendingRequest(): void {
    this.requestVersion += 1;
    this.requestController?.abort();
    this.requestController = null;
  }

  private showTrackLyrics(): void {
    const track = this.currentTrack;
    if (!track) {
      this.showNoTrackMessage();
      return;
    }

    if (track.kind !== "audio") {
      this.elements.message.textContent = "La búsqueda de letras está disponible para pistas de audio.";
      return;
    }

    if (this.lyricsByTrack.has(track.id)) {
      this.renderLyricsDocument(this.lyricsByTrack.get(track.id) ?? null);
      return;
    }

    if (this.requestController) return;
    void this.loadTrackLyrics(track);
  }

  private renderLyricsDocument(document: LyricsDocument | null): void {
    if (!document) {
      this.lyricLines = [];
      this.synchronized = false;
      this.lastActiveLine = -2;
      this.elements.lyrics.replaceChildren();
      this.elements.syncBadge.hidden = true;
      this.elements.sourceLink.hidden = true;
      this.elements.retryButton.hidden = true;
      this.elements.message.textContent = "No hay letra disponible para esta pista en LRCLIB.";
      return;
    }

    this.synchronized = document.synchronized;
    this.renderLyrics(document.lines);
    this.elements.message.textContent = this.synchronized
      ? "Letra sincronizada encontrada en LRCLIB."
      : "Letra encontrada en LRCLIB, pero sin tiempos de sincronización.";
    this.elements.syncBadge.textContent = this.synchronized ? "SINCRONIZADA" : "SIN SINCRONIZAR";
    this.elements.syncBadge.hidden = false;
    this.elements.sourceLink.hidden = false;
    this.elements.retryButton.hidden = true;
    this.updateActiveLine(this.state.currentTime);
  }

  private renderLyrics(lines: LyricLine[]): void {
    this.lyricLines = lines;
    const fragment = document.createDocumentFragment();

    lines.forEach((line, index) => {
      const paragraph = document.createElement("p");
      paragraph.className = "karaoke-line";
      paragraph.dataset.lineIndex = String(index);
      paragraph.textContent = line.text;
      fragment.append(paragraph);
    });

    this.elements.lyrics.replaceChildren(fragment);
  }

  private updateActiveLine(currentTime: number): void {
    if (!this.synchronized || !this.sectionActive) return;

    let activeIndex = -1;
    for (let index = 0; index < this.lyricLines.length; index += 1) {
      const lineTime = this.lyricLines[index].time;
      if (lineTime !== null && lineTime <= currentTime) {
        activeIndex = index;
      } else if (lineTime !== null && lineTime > currentTime) {
        break;
      }
    }

    if (activeIndex === this.lastActiveLine) return;
    this.lastActiveLine = activeIndex;

    this.elements.lyrics
      .querySelectorAll<HTMLElement>(".karaoke-line")
      .forEach((line, index) => {
        const active = index === activeIndex;
        line.classList.toggle("is-current", active);
        if (active) line.setAttribute("aria-current", "true");
        else line.removeAttribute("aria-current");
      });

    if (activeIndex >= 0) {
      this.elements.lyrics
        .querySelector<HTMLElement>(`[data-line-index="${activeIndex}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  private showNoTrackMessage(): void {
    this.elements.message.textContent = "Reproduce una canción y aquí aparecerá su letra.";
    this.elements.lyrics.replaceChildren();
    this.elements.syncBadge.hidden = true;
    this.elements.sourceLink.hidden = true;
    this.elements.retryButton.hidden = true;
  }
}

interface KaraokeElements {
  title: HTMLElement;
  artist: HTMLElement;
  message: HTMLElement;
  lyrics: HTMLElement;
  syncBadge: HTMLElement;
  sourceLink: HTMLAnchorElement;
  retryButton: HTMLButtonElement;
}

function collectElements(): KaraokeElements {
  return {
    title: requiredElement("karaoke-track-title"),
    artist: requiredElement("karaoke-track-artist"),
    message: requiredElement("karaoke-message"),
    lyrics: requiredElement("karaoke-lyrics"),
    syncBadge: requiredElement("karaoke-sync-badge"),
    sourceLink: requiredElement("karaoke-source-link") as HTMLAnchorElement,
    retryButton: requiredElement("karaoke-retry-button") as HTMLButtonElement,
  };
}

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`No se encontró el elemento requerido #${id}.`);
  return element;
}
