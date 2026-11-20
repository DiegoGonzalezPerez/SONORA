export type MediaKind = "audio" | "video";
export type RepeatMode = "off" | "all" | "one";
export type PlaybackPhase = "idle" | "loading" | "playing" | "paused" | "ended" | "error";
export type MediaSource = string | (() => Promise<string>);

export interface MediaItem {
  id: string;
  title: string;
  creator: string;
  artwork: string;
  duration: number;
  kind: MediaKind;
  source: MediaSource;
  autoplayMuted?: boolean;
  description?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  itemIds: string[];
}

export interface PlayerState {
  phase: PlaybackPhase;
  currentItem: MediaItem | null;
  queue: string[];
  queueIndex: number;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  error: string | null;
}
