import type { MediaKind, PlayerEngine, Track } from "../../shared/types";

const audioExtensions = new Set(["aac", "flac", "m4a", "mp3", "oga", "ogg", "opus", "wav"]);
const videoExtensions = new Set(["m4v", "mov", "mp4", "ogv", "webm"]);
const acceptedFileTypes = "audio/*,video/*,.aac,.flac,.m4a,.mp3,.oga,.ogg,.opus,.wav,.m4v,.mov,.mp4,.ogv,.webm";

export class FileImportController {
  private readonly button: HTMLButtonElement;
  private readonly input: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly controls: HTMLDivElement;
  private readonly importedTracks: Track[] = [];

  constructor(private readonly player: PlayerEngine) {
    const heading = document.getElementById(
  "sonora-local-import-controls"
);

if (!heading) {
  throw new Error(
    "No se encontró el contenedor de importación de Mi música."
  );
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
  }

  dispose(): void {
    this.button.removeEventListener("click", this.openFilePicker);
    this.input.removeEventListener("change", this.handleFileSelection);
    this.controls.remove();
    this.importedTracks.forEach(releaseImportedTrack);
  }

  private readonly openFilePicker = (): void => {
    this.input.click();
  };

  private readonly handleFileSelection = (): void => {
    void this.importSelection();
  };

  private async importSelection(): Promise<void> {
    const files = this.input.files;
    if (!files?.length) return;

    this.button.disabled = true;
    this.status.textContent = "Importando…";
    try {
      const tracks = importMediaFiles(Array.from(files));
      this.importedTracks.push(...tracks);
      tracks.forEach((track) => this.player.enqueue(track));


window.dispatchEvent(
  new CustomEvent("sonora:files-imported", {
    detail: tracks,
  })
);


      const queue = [...this.player.getSnapshot().queue];
      await this.player.play(tracks[0], queue);
      const playbackError = this.player.getSnapshot().error;
      this.status.textContent = playbackError
        ? `Se importaron ${tracks.length} archivos, pero no se pudo reproducir el primero: ${playbackError}`
        : `${tracks.length} ${tracks.length === 1 ? "archivo importado" : "archivos importados"} y añadidos a la cola.`;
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
