import type { MediaKind, Track } from "../../shared/types";

const audioExtensions = new Set(["aac", "flac", "m4a", "mp3", "oga", "ogg", "opus", "wav"]);
const videoExtensions = new Set(["m4v", "mov", "mp4", "ogv", "webm"]);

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
