import type { MediaKind, PlayerEngine, PlayerState, Track } from "../../shared/types";

const audioExtensions = new Set(["aac", "flac", "m4a", "mp3", "oga", "ogg", "opus", "wav"]);
const videoExtensions = new Set(["m4v", "mov", "mp4", "ogv", "webm"]);
const acceptedFileTypes = "audio/*,video/*,.aac,.flac,.m4a,.mp3,.oga,.ogg,.opus,.wav,.m4v,.mov,.mp4,.ogv,.webm";

export class FileImportController {
  private readonly button: HTMLButtonElement;
  private readonly input: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly controls: HTMLDivElement;
  private readonly importedTracks: Track[] = [];
  private readonly unsubscribe: () => void;

  constructor(
    private readonly player: PlayerEngine,
    private readonly onImported: (tracks: Track[]) => void,
  ) {
    const toolbar = document.querySelector<HTMLElement>(".section-title");
    const heading = toolbar?.firstElementChild;
    if (!(heading instanceof HTMLElement)) {
      throw new Error("No se encontró el encabezado del catálogo para montar la importación.");
    }

    this.controls = document.createElement("div");
    this.controls.className = "feature-actions";

    this.button = document.createElement("button");
    this.button.className = "button button-primary";
    this.button.type = "button";
    this.button.textContent = "Importar archivos";
    this.button.addEventListener("click", this.openFilePicker);

    this.input = document.createElement("input");
    this.input.type = "file";
    this.input.accept = acceptedFileTypes;
    this.input.multiple = true;
    this.input.hidden = true;
    this.input.addEventListener("change", this.handleFileSelection);

    this.status = document.createElement("span");
    this.status.className = "section-hint";
    this.status.setAttribute("role", "status");
    this.status.setAttribute("aria-live", "polite");
    this.status.style.maxWidth = "280px";
    this.status.style.overflowWrap = "anywhere";

    this.controls.append(this.button, this.input, this.status);
    heading.append(this.controls);
    this.unsubscribe = this.player.subscribe((state) => this.releaseUnreferencedTracks(state));
  }

  dispose(): void {
    this.unsubscribe();
    this.button.removeEventListener("click", this.openFilePicker);
    this.input.removeEventListener("change", this.handleFileSelection);
    this.controls.remove();
    this.importedTracks.forEach(releaseImportedTrack);
    this.importedTracks.length = 0;
  }

  private readonly openFilePicker = (): void => {
    this.input.click();
  };

  private readonly handleFileSelection = (): void => {
    void this.importSelection();
  };

  private releaseUnreferencedTracks(state: PlayerState): void {
    const activeIds = new Set(state.queue);
    if (state.currentItem) activeIds.add(state.currentItem.id);

    for (let index = this.importedTracks.length - 1; index >= 0; index -= 1) {
      const track = this.importedTracks[index];
      if (activeIds.has(track.id)) continue;
      releaseImportedTrack(track);
      this.importedTracks.splice(index, 1);
    }
  }

  private async importSelection(): Promise<void> {
    const files = this.input.files;
    if (!files?.length) return;

    this.button.disabled = true;
    this.status.textContent = "Importando…";
    try {
      const candidates = importMediaFiles(Array.from(files));
      const tracks: Track[] = [];
      const rejected: Array<{ title: string; reason: string }> = [];
      for (const candidate of candidates) {
        try {
          await validateImportedTrack(candidate);
          tracks.push(candidate);
        } catch (error) {
          releaseImportedTrack(candidate);
          rejected.push({
            title: candidate.title,
            reason: error instanceof Error ? error.message : "No se pudo leer el archivo.",
          });
        }
      }

      if (tracks.length === 0) {
        this.status.textContent = rejected.length === 1
          ? `No se pudo importar "${rejected[0].title}": ${rejected[0].reason}`
          : `No se importó ningún archivo válido. ${rejected.map(({ title, reason }) => `${title}: ${reason}`).join(" ")}`;
        return;
      }

      this.importedTracks.push(...tracks);
      this.onImported(tracks);
      tracks.forEach((track) => this.player.enqueue(track));

      const queue = [...this.player.getSnapshot().queue];
      await this.player.play(tracks[0], queue);
      const playbackError = this.player.getSnapshot().error;
      const rejectedNotice = rejected.length > 0
        ? ` Se rechazaron ${rejected.length}: ${rejected.map(({ title }) => title).join(", ")}.`
        : "";
      this.status.textContent = playbackError
        ? `Se importaron ${tracks.length} archivos, pero no se pudo reproducir el primero: ${playbackError}`
        : `${tracks.length} ${tracks.length === 1 ? "archivo importado" : "archivos importados"} y añadidos a la cola.${rejectedNotice}`;
    } catch (error) {
      this.status.textContent = error instanceof Error
        ? error.message
        : "No se pudieron importar los archivos seleccionados.";
    } finally {
      this.input.value = "";
      this.button.disabled = false;
    }
  }
}

function validateImportedTrack(track: Track): Promise<void> {
  const source = track.source;
  if (typeof source !== "string") {
    return Promise.reject(new Error("El archivo no tiene una fuente reproducible."));
  }

  const media = document.createElement(track.kind);
  media.preload = "metadata";

  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      window.clearTimeout(timeout);
      media.removeEventListener("loadedmetadata", handleMetadata);
      media.removeEventListener("error", handleError);
      media.removeAttribute("src");
      media.load();
    };
    const finish = (error?: Error): void => {
      cleanup();
      if (error) reject(error);
      else resolve();
    };
    const handleMetadata = (): void => {
      if (!Number.isFinite(media.duration) || media.duration <= 0) {
        finish(new Error("El archivo no contiene una duración válida."));
        return;
      }
      track.duration = media.duration;
      finish();
    };
    const handleError = (): void => {
      finish(new Error("El navegador no reconoce o no puede decodificar este archivo."));
    };
    const timeout = window.setTimeout(
      () => finish(new Error("Se agotó el tiempo de lectura del archivo.")),
      15_000,
    );

    media.addEventListener("loadedmetadata", handleMetadata);
    media.addEventListener("error", handleError);
    try {
      media.src = source;
      media.load();
    } catch (error) {
      finish(error instanceof Error ? error : new Error("No se pudo leer el archivo."));
    }
  });
}

export function importMediaFiles(files: readonly File[]): Track[] {
  const kinds: MediaKind[] = files.map((file) => {
    const kind = getMediaKind(file);
    if (!kind) throw new Error(`El formato de "${file.name}" no es compatible para importación.`);
    return kind;
  });

  return files.map((file, index) => {
    const kind = kinds[index];
    return {
      id: crypto.randomUUID(),
      title: file.name.replace(/\.[^.]+$/, "") || file.name,
      creator: "Archivo local",
      artwork: kind === "video"
        ? "linear-gradient(135deg, #e99762, #a34555 55%, #422e64)"
        : "linear-gradient(135deg, #9b64ff, #30204e 65%, #f28c77)",
      duration: 0,
      kind,
      source: URL.createObjectURL(file),
      description: `Importado desde este dispositivo (${formatBytes(file.size)}).`,
    };
  });
}

export function releaseImportedTrack(track: Track): void {
  if (typeof track.source === "string" && track.source.startsWith("blob:")) {
    URL.revokeObjectURL(track.source);
  }
}

function getMediaKind(file: File): MediaKind | null {
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension && audioExtensions.has(extension)) return "audio";
  if (extension && videoExtensions.has(extension)) return "video";
  return null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
