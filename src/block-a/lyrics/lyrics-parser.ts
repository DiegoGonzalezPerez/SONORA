export interface LyricLine {
  time: number | null;
  text: string;
}

export interface LyricsDocument {
  lines: LyricLine[];
  synchronized: boolean;
}

const TIMESTAMP_PATTERN = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseSyncedLyrics(value: string): LyricLine[] {
  const lines: LyricLine[] = [];

  for (const rawLine of value.split(/\r?\n/)) {
    const timestamps = [...rawLine.matchAll(TIMESTAMP_PATTERN)];
    if (timestamps.length === 0) continue;

    const text = rawLine.replace(TIMESTAMP_PATTERN, "").trim();
    if (!text) continue;

    for (const timestamp of timestamps) {
      const minutes = Number(timestamp[1]);
      const seconds = Number(timestamp[2]);
      const milliseconds = Number((timestamp[3] ?? "").padEnd(3, "0").slice(0, 3));
      if (seconds >= 60) continue;

      lines.push({
        time: minutes * 60 + seconds + milliseconds / 1000,
        text,
      });
    }
  }

  return lines.sort((left, right) => (left.time ?? 0) - (right.time ?? 0));
}

export function parseLyricsText(value: string): LyricsDocument {
  const syncedLines = parseSyncedLyrics(value);
  if (syncedLines.length > 0) {
    return { lines: syncedLines, synchronized: true };
  }

  const plainLines = value
    .split(/\r?\n/)
    .map((text) => text.trim())
    .filter((text) => text.length > 0)
    .map((text) => ({ time: null, text }));

  return { lines: plainLines, synchronized: false };
}
