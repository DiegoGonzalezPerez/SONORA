import type { Track } from "../../shared/types";
import type { LyricsDocument } from "./lyrics-parser.js";
import { parseLyricsText, parseSyncedLyrics } from "./lyrics-parser.js";

const API_BASE_URL = "https://lrclib.net/api";
const CLIENT_HEADERS = { "Lrclib-Client": "SONORA/0.1.0" };
let rateLimitResetAt = 0;

export interface TrackLyrics {
  trackName: string;
  artistName: string;
  duration: number | null;
  plainLyrics: string | null;
  syncedLyrics: string | null;
  instrumental: boolean;
}

export class LyricsRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LyricsRateLimitError";
  }
}

export async function findTrackLyrics(
  track: Pick<Track, "title" | "creator" | "duration">,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<TrackLyrics | null> {
  throwIfRateLimited();

  const exactParams = new URLSearchParams({
    track_name: track.title,
    artist_name: track.creator,
  });

  if (Number.isFinite(track.duration) && track.duration > 0 && track.duration <= 3600) {
    exactParams.set("duration", String(Math.round(track.duration)));
  }

  const exactMatch = await requestJson(
    `${API_BASE_URL}/get?${exactParams}`,
    signal,
    request,
  );
  if (exactMatch !== null) {
    const lyrics = toTrackLyrics(exactMatch);
    if (!lyrics) throw new Error("LRCLIB devolvió una respuesta de letra no válida.");
    return lyrics;
  }

  const searchParams = new URLSearchParams({
    track_name: track.title,
    artist_name: track.creator,
  });
  const searchResults = await requestJson(
    `${API_BASE_URL}/search?${searchParams}`,
    signal,
    request,
  );
  if (!Array.isArray(searchResults)) {
    throw new Error("LRCLIB devolvió una respuesta de búsqueda no válida.");
  }

  const matches = searchResults
    .map(toTrackLyrics)
    .filter((lyrics): lyrics is TrackLyrics => lyrics !== null)
    .filter((lyrics) => isSameTrack(lyrics, track));

  matches.sort((left, right) => {
    const durationDifference =
      durationDistance(left, track.duration) - durationDistance(right, track.duration);
    if (durationDifference !== 0) return durationDifference;

    return Number(Boolean(right.syncedLyrics)) - Number(Boolean(left.syncedLyrics));
  });

  return matches[0] ?? null;
}

export function toLyricsDocument(lyrics: TrackLyrics): LyricsDocument | null {
  const syncedLines = parseSyncedLyrics(lyrics.syncedLyrics ?? "");
  if (syncedLines.length > 0) {
    return { lines: syncedLines, synchronized: true };
  }

  const plainLyrics = parseLyricsText(lyrics.plainLyrics ?? "");
  return plainLyrics.lines.length > 0 ? plainLyrics : null;
}

async function requestJson(
  url: string,
  signal: AbortSignal,
  request: typeof fetch,
): Promise<unknown | null> {
  const response = await request(url, {
    headers: CLIENT_HEADERS,
    signal,
  });

  if (response.status === 404) return null;
  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After");
    const retryAfterSeconds = retryAfter && /^\d+$/.test(retryAfter)
      ? Number(retryAfter)
      : null;
    const retryAfterDate = retryAfterSeconds === null && retryAfter
      ? Date.parse(retryAfter)
      : Number.NaN;
    if (retryAfterSeconds !== null) {
      rateLimitResetAt = Date.now() + retryAfterSeconds * 1000;
    } else if (Number.isFinite(retryAfterDate)) {
      rateLimitResetAt = retryAfterDate;
    }

    const waitMessage = retryAfterSeconds !== null
      ? ` Inténtalo de nuevo en ${retryAfterSeconds} segundos.`
      : " Espera un poco antes de volver a intentarlo.";
    throw new LyricsRateLimitError(
      `LRCLIB ha limitado temporalmente las consultas.${waitMessage}`,
    );
  }
  if (!response.ok) {
    throw new Error(`No se pudieron cargar las letras (LRCLIB: HTTP ${response.status}).`);
  }
  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    throw new Error("LRCLIB devolvió un formato de respuesta no válido.");
  }

  return response.json();
}

function throwIfRateLimited(): void {
  const remainingSeconds = Math.ceil((rateLimitResetAt - Date.now()) / 1000);
  if (remainingSeconds > 0) {
    throw new LyricsRateLimitError(
      `LRCLIB ha limitado temporalmente las consultas. Inténtalo de nuevo en ${remainingSeconds} segundos.`,
    );
  }
}

function toTrackLyrics(value: unknown): TrackLyrics | null {
  if (!isRecord(value)) return null;

  const trackName = typeof value.trackName === "string"
    ? value.trackName
    : typeof value.name === "string"
      ? value.name
      : null;
  const artistName = typeof value.artistName === "string" ? value.artistName : null;
  if (!trackName || !artistName) return null;

  return {
    trackName,
    artistName,
    duration: typeof value.duration === "number" ? value.duration : null,
    plainLyrics: typeof value.plainLyrics === "string" ? value.plainLyrics : null,
    syncedLyrics: typeof value.syncedLyrics === "string" ? value.syncedLyrics : null,
    instrumental: value.instrumental === true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSameTrack(
  lyrics: TrackLyrics,
  track: Pick<Track, "title" | "creator">,
): boolean {
  const lyricTitle = normalize(lyrics.trackName);
  const requestedTitle = normalize(track.title);
  const lyricArtist = normalize(lyrics.artistName);
  const requestedArtist = normalize(track.creator);

  return lyricTitle === requestedTitle
    && (lyricArtist === requestedArtist
      || lyricArtist.includes(requestedArtist)
      || requestedArtist.includes(lyricArtist));
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function durationDistance(lyrics: TrackLyrics, requestedDuration: number): number {
  return Number.isFinite(requestedDuration)
    && requestedDuration > 0
    && lyrics.duration !== null
    ? Math.abs(requestedDuration - lyrics.duration)
    : 0;
}
