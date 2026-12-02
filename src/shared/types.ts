export type MediaKind = "audio" | "video";
export type RepeatMode = "off" | "all" | "one";
export type PlaybackPhase = "idle" | "loading" | "playing" | "paused" | "ended" | "error";
export interface LiveMediaPlayback {
  stream: MediaStream;
  setCurrentTime(time: number): void;
  dispose(): void;
}

export interface StreamMediaSource {
  kind: "stream";
  duration: number;
  create(): LiveMediaPlayback;
}

export type ResolvedMediaSource = string | StreamMediaSource;
export type MediaSource = ResolvedMediaSource | (() => Promise<ResolvedMediaSource>);
export const EQUALIZER_BANDS = [60, 250, 1_000, 4_000, 16_000] as const;
export type EqualizerBand = (typeof EQUALIZER_BANDS)[number];

export interface Track {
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

export type MediaItem = Track;

export interface Playlist {
  id: string;
  name: string;
  description: string;
  itemIds: string[];
}

export interface PlayerState {
  phase: PlaybackPhase;
  currentItem: Track | null;
  queue: string[];
  queueIndex: number;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  preferredMuted: boolean;
  mutePreferenceExplicit: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  error: string | null;
  audioProcessingError: string | null;
  audioProcessingAvailable: boolean;
  playbackNotice: string | null;
  equalizerGains: Record<EqualizerBand, number>;
}

export interface PlayerEngine {
  getSnapshot(): PlayerState;
  getFrequencyData(): Uint8Array | null;
  getQueueTracks(): Track[];
  setEqualizerGain(frequency: EqualizerBand, gain: number): void;
  subscribe(listener: (state: PlayerState) => void): () => void;
  play(item?: Track, queue?: string[]): Promise<void>;
  togglePlay(): Promise<void>;
  pause(): void;
  next(): Promise<void>;
  previous(): Promise<void>;
  seek(time: number): void;
  setVolume(volume: number): void;
  toggleMute(): void;
  setMuted(muted: boolean, explicit?: boolean): void;
  setRepeatMode(mode: RepeatMode): void;
  cycleRepeatMode(): void;
  toggleShuffle(): void;
  setShuffle(shuffle: boolean): void;
  setQueue(queue: string[]): void;
  enqueue(track: Track): void;
  removeFromQueue(index: number): boolean;
  moveQueueItem(fromIndex: number, toIndex: number): boolean;
  clearQueue(): void;
  dispose(): Promise<void>;
}

export interface UserPreferences {
  volume: number;
  muted: boolean;
  mutePreferenceExplicit?: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  lastMediaId: string | null;
  favoriteIds: string[];
}

export interface User {
  id: string;
  username: string;
  email: string;
  createdAt: string;
  preferences: UserPreferences;
}
