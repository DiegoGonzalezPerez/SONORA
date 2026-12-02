import {
  EQUALIZER_BANDS,
  type EqualizerBand,
  type LiveMediaPlayback,
  type MediaItem,
  type PlayerEngine,
  type PlayerState,
  type RepeatMode,
  type ResolvedMediaSource,
} from "../../shared/types.js";
import { AudioProcessor } from "./audio-processor.js";

type StateListener = (state: PlayerState) => void;

export class PlayerCore implements PlayerEngine {
  private readonly listeners = new Set<StateListener>();
  private readonly itemsById: Map<string, MediaItem>;
  private readonly videoStage: HTMLVideoElement;
  private media: HTMLMediaElement;
  private directAudio: HTMLAudioElement | null = null;
  private unbindMediaEvents: (() => void) | null = null;
  private audioProcessor: AudioProcessor | null = null;
  private audioProcessorPromise: Promise<AudioProcessor | null> | null = null;
  private livePlayback: LiveMediaPlayback | null = null;
  private liveClockStartedAt = 0;
  private liveClockTimer = 0;
  private pendingLiveSeekTime: number | null = null;
  private state: PlayerState;
  private loadToken = 0;
  private loadedItemId: string | null = null;
  private loadedSource: string | null = null;
  private preferredMuted = false;

  constructor(videoStage: HTMLVideoElement, items: MediaItem[]) {
    this.videoStage = videoStage;
    this.media = videoStage;
    this.itemsById = new Map(items.map((item) => [item.id, item]));
    this.state = {
      phase: "idle",
      currentItem: null,
      queue: items.map((item) => item.id),
      queueIndex: -1,
      currentTime: 0,
      duration: 0,
      volume: 0.72,
      muted: false,
      preferredMuted: false,
      mutePreferenceExplicit: false,
      repeatMode: "off",
      shuffle: false,
      error: null,
      audioProcessingError: null,
      audioProcessingAvailable: true,
      playbackNotice: null,
      equalizerGains: {
        60: 0,
        250: 0,
        1_000: 0,
        4_000: 0,
        16_000: 0,
      },
    };
    this.media.volume = this.state.volume;
    this.unbindMediaEvents = this.bindMediaEvents(this.media);
  }

  getSnapshot(): PlayerState {
    return {
      ...this.state,
      queue: [...this.state.queue],
      equalizerGains: { ...this.state.equalizerGains },
    };
  }

  getFrequencyData(): Uint8Array | null {
    if (!this.state.audioProcessingAvailable) return null;
    return this.audioProcessor?.getFrequencyData() ?? null;
  }

  getQueueTracks(): MediaItem[] {
    return this.state.queue
      .map((id) => this.itemsById.get(id))
      .filter((item): item is MediaItem => item !== undefined);
  }

  setEqualizerGain(frequency: EqualizerBand, gain: number): void {
    if (!Number.isFinite(gain)) throw new Error("La ganancia del ecualizador debe ser un número finito.");
    if (!this.state.audioProcessingAvailable) return;
    const boundedGain = Math.max(-12, Math.min(gain, 12));
    this.state.equalizerGains[frequency] = boundedGain;
    this.audioProcessor?.setGain(frequency, boundedGain);
    this.emit();
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  async play(item?: MediaItem, queue?: string[]): Promise<void> {
    const target = item ?? this.state.currentItem;
    if (!target) return;

    const reuseDirectAudio = Boolean(
      item
      && this.media === this.directAudio
      && item.id === this.state.currentItem?.id,
    );
    if (item && !reuseDirectAudio) this.restoreVideoStage();

    const reloadSource = (Boolean(item) && !reuseDirectAudio)
      || this.state.phase === "error"
      || this.loadedItemId !== target.id;
    const requestToken = ++this.loadToken;
    if (item) {
      this.pendingLiveSeekTime = null;
      this.itemsById.set(item.id, item);
      this.media.pause();
      this.state.queue = queue?.length ? [...queue] : this.state.queue;
      this.state.queueIndex = this.state.queue.indexOf(item.id);
      if (this.state.queueIndex < 0) {
        this.state.queue.push(item.id);
        this.state.queueIndex = this.state.queue.length - 1;
      }
      this.state.currentItem = item;
      this.state.currentTime = 0;
      if (reuseDirectAudio) this.media.currentTime = 0;
      this.state.duration = 0;
      this.state.muted = item.autoplayMuted ?? this.preferredMuted;
      this.media.muted = this.state.muted;
    } else if (this.state.phase === "error") {
      this.state.currentTime = 0;
    }

    this.state.phase = "loading";
    this.state.error = null;
    this.emit();

    let resolvedSource: ResolvedMediaSource | null = null;
    try {
      await this.startAudioProcessing();
      if (requestToken !== this.loadToken) return;

      if (!reloadSource) {
        await this.media.play();
        if (requestToken !== this.loadToken) return;
        this.state.phase = "playing";
        this.emit();
        return;
      }

      const source = typeof target.source === "function" ? await target.source() : target.source;
      resolvedSource = source;
      if (requestToken !== this.loadToken || this.state.currentItem?.id !== target.id) return;
      if (typeof source === "string") {
        if (!source.trim()) throw new Error("El medio seleccionado no tiene una fuente válida.");
        this.disposeLivePlayback();
        this.media.srcObject = null;
        this.media.crossOrigin = isHttpSource(source) ? "anonymous" : null;
        this.media.src = source;
        this.loadedItemId = target.id;
        this.loadedSource = source;
        this.state.duration = 0;
        this.media.load();
      } else {
        if (!Number.isFinite(source.duration) || source.duration <= 0) {
          throw new Error("La duración de la muestra de vídeo no es válida.");
        }
        this.disposeLivePlayback();
        this.media.removeAttribute("src");
        this.loadedSource = null;
        const playback = source.create();
        this.livePlayback = playback;
        this.media.srcObject = playback.stream;
        this.loadedItemId = target.id;
        this.state.duration = source.duration;
        if (this.pendingLiveSeekTime !== null) {
          this.state.currentTime = Math.min(this.pendingLiveSeekTime, source.duration);
          playback.setCurrentTime(this.state.currentTime);
          this.pendingLiveSeekTime = null;
        }
      }
      await this.media.play();
      if (requestToken !== this.loadToken) return;
      this.state.phase = "playing";
      this.emit();
    } catch (error) {
      if (requestToken !== this.loadToken) return;
      if (
        typeof resolvedSource === "string"
        && target.kind === "audio"
        && isHttpSource(resolvedSource)
        && isUnsupportedSourceError(error, this.media.error?.code)
      ) {
        const recovered = await this.playWithoutAudioProcessing(resolvedSource, target, requestToken);
        if (requestToken !== this.loadToken) return;
        if (recovered) return;
      }
      this.disposeLivePlayback();
      this.setError(error instanceof Error ? error.message : "No se pudo iniciar la reproducción.");
    }
  }

  async togglePlay(): Promise<void> {
    if (this.state.phase === "playing" || this.state.phase === "loading") {
      this.loadToken += 1;
      this.media.pause();
      this.state.phase = "paused";
      this.emit();
      return;
    }
    if (this.state.phase === "ended" && this.state.currentItem && !this.livePlayback) {
      if (this.loadedItemId === this.state.currentItem.id) this.media.currentTime = 0;
      this.state.currentTime = 0;
    }
    await this.play();
  }

  pause(): void {
    this.loadToken += 1;
    this.media.pause();
    if (this.state.currentItem) this.state.phase = "paused";
    this.emit();
  }

  async next(): Promise<void> {
    const nextIndex = this.getNextIndex();
    if (nextIndex === null) {
      this.media.pause();
      this.disposeLivePlayback();
      this.state.phase = "ended";
      this.emit();
      return;
    }
    this.state.queueIndex = nextIndex;
    const nextItem = this.findItem(this.state.queue[nextIndex]);
    if (nextItem) await this.play(nextItem);
  }

  async previous(): Promise<void> {
    if (this.state.currentTime > 3) {
      this.seek(0);
      return;
    }

    let previousIndex = this.state.queueIndex - 1;
    if (previousIndex < 0 && this.state.repeatMode === "all" && this.state.queue.length > 0) {
      previousIndex = this.state.queue.length - 1;
    }
    if (previousIndex < 0) {
      this.seek(0);
      return;
    }

    this.state.queueIndex = previousIndex;
    const previousItem = this.findItem(this.state.queue[this.state.queueIndex]);
    if (previousItem) await this.play(previousItem);
  }

  seek(time: number): void {
    if (!Number.isFinite(time) || !this.state.currentItem || this.state.duration <= 0) return;
    const max = this.state.duration;
    const targetTime = Math.max(0, Math.min(time, max));
    if (this.livePlayback) {
      this.state.currentTime = targetTime;
      this.livePlayback.setCurrentTime(targetTime);
      if (this.state.phase === "playing") {
        this.liveClockStartedAt = performance.now() - targetTime * 1_000;
      }
      if (targetTime >= max) {
        this.finishLivePlayback();
      } else {
        this.emit();
      }
      return;
    }

    if (
      this.state.phase === "ended"
      && this.loadedItemId !== this.state.currentItem.id
    ) {
      this.state.currentTime = targetTime;
      this.pendingLiveSeekTime = targetTime;
      this.emit();
      void this.play();
      return;
    }

    this.media.currentTime = targetTime;
    this.state.currentTime = this.media.currentTime;
    this.emit();
  }

  setVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.state.volume = Math.max(0, Math.min(volume, 1));
    this.media.volume = this.state.volume;
    if (this.state.volume > 0 && this.state.muted) {
      this.preferredMuted = false;
      this.state.muted = false;
      this.state.preferredMuted = false;
      this.state.mutePreferenceExplicit = true;
      this.media.muted = false;
    }
    this.emit();
  }

  toggleMute(): void {
    this.state.muted = !this.state.muted;
    this.preferredMuted = this.state.muted;
    this.state.preferredMuted = this.preferredMuted;
    this.state.mutePreferenceExplicit = true;
    this.media.muted = this.state.muted;
    this.emit();
  }

  setMuted(muted: boolean, explicit = false): void {
    this.state.muted = muted;
    this.preferredMuted = muted;
    this.state.preferredMuted = muted;
    this.state.mutePreferenceExplicit = explicit;
    this.media.muted = muted;
    this.emit();
  }

  setRepeatMode(mode: RepeatMode): void {
    this.state.repeatMode = mode;
    this.emit();
  }

  cycleRepeatMode(): void {
    const next: Record<RepeatMode, RepeatMode> = { off: "all", all: "one", one: "off" };
    this.setRepeatMode(next[this.state.repeatMode]);
  }

  toggleShuffle(): void {
    this.state.shuffle = !this.state.shuffle;
    this.emit();
  }

  setShuffle(shuffle: boolean): void {
    this.state.shuffle = shuffle;
    this.emit();
  }

  setQueue(queue: string[]): void {
    this.state.queue = queue.filter((id) => this.itemsById.has(id));
    this.state.queueIndex = this.state.currentItem
      ? this.state.queue.indexOf(this.state.currentItem.id)
      : -1;
    this.emit();
  }

  enqueue(item: MediaItem): void {
    this.itemsById.set(item.id, item);
    if (!this.state.queue.includes(item.id)) this.state.queue.push(item.id);
    this.emit();
  }

  removeFromQueue(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.state.queue.length) return false;

    this.state.queue.splice(index, 1);
    if (index < this.state.queueIndex) {
      this.state.queueIndex -= 1;
    } else if (index === this.state.queueIndex) {
      this.state.queueIndex = this.state.currentItem
        ? this.state.queue.indexOf(this.state.currentItem.id)
        : -1;
    }
    this.emit();
    return true;
  }

  moveQueueItem(fromIndex: number, toIndex: number): boolean {
    const lastIndex = this.state.queue.length - 1;
    if (
      !Number.isInteger(fromIndex)
      || !Number.isInteger(toIndex)
      || fromIndex < 0
      || fromIndex > lastIndex
      || toIndex < 0
      || toIndex > lastIndex
    ) {
      return false;
    }
    if (fromIndex === toIndex) return true;

    const [itemId] = this.state.queue.splice(fromIndex, 1);
    this.state.queue.splice(toIndex, 0, itemId);
    if (this.state.queueIndex === fromIndex) {
      this.state.queueIndex = toIndex;
    } else if (fromIndex < this.state.queueIndex && toIndex >= this.state.queueIndex) {
      this.state.queueIndex -= 1;
    } else if (fromIndex > this.state.queueIndex && toIndex <= this.state.queueIndex) {
      this.state.queueIndex += 1;
    }
    this.emit();
    return true;
  }

  clearQueue(): void {
    this.state.queue = [];
    this.state.queueIndex = -1;
    this.emit();
  }

  async dispose(): Promise<void> {
    this.disposeLivePlayback();
    this.unbindMediaEvents?.();
    this.unbindMediaEvents = null;
    if (this.directAudio) {
      this.directAudio.pause();
      this.directAudio.removeAttribute("src");
      this.directAudio.load();
      this.directAudio = null;
    }
    const processor = this.audioProcessor ?? await this.audioProcessorPromise;
    if (processor) await processor.dispose();
  }

  private async startAudioProcessing(): Promise<void> {
    const processor = await this.getOrCreateAudioProcessor();
    if (!processor) return;

    try {
      await processor.resume();
      if (this.state.audioProcessingError) {
        this.state.audioProcessingError = null;
        this.emit();
      }
    } catch (error) {
      this.state.audioProcessingError = messageFrom(error);
      this.emit();
    }
  }

  private getOrCreateAudioProcessor(): Promise<AudioProcessor | null> {
    this.audioProcessorPromise ??= AudioProcessor.create(this.videoStage)
      .then((processor) => {
        this.audioProcessor = processor;
        EQUALIZER_BANDS.forEach((frequency) => {
          processor.setGain(frequency, this.state.equalizerGains[frequency]);
        });
        return processor;
      })
      .catch((error: unknown) => {
        this.state.audioProcessingError = messageFrom(error);
        this.emit();
        return null;
      });
    return this.audioProcessorPromise;
  }

  private bindMediaEvents(media: HTMLMediaElement): () => void {
    const handlers: Record<string, EventListener> = {
      timeupdate: () => {
        if (media !== this.media || this.livePlayback) return;
        this.state.currentTime = media.currentTime || 0;
        this.emit();
      },
      loadedmetadata: () => {
        if (media !== this.media) return;
        this.state.duration = this.livePlayback
          ? this.state.duration
          : Number.isFinite(media.duration) ? media.duration : 0;
        this.emit();
      },
      play: () => {
        if (media !== this.media) return;
        this.state.phase = "playing";
        if (this.livePlayback) this.startLiveClock();
        this.emit();
      },
      pause: () => {
        if (media !== this.media) return;
        this.stopLiveClock();
        if (this.state.phase !== "error" && this.state.phase !== "ended" && this.state.currentItem) {
          this.state.phase = "paused";
          this.emit();
        }
      },
      ended: () => {
        if (media !== this.media) return;
        if (this.livePlayback) {
          this.finishLivePlayback();
          return;
        }
        if (this.state.repeatMode === "one") {
          media.currentTime = 0;
          void media.play().catch((error: unknown) => this.setError(messageFrom(error)));
          return;
        }
        void this.next();
      },
      error: () => {
        if (media !== this.media) return;
        const code = media.error?.code;
        if (
          code === 4
          && media === this.videoStage
          && this.state.currentItem?.kind === "audio"
          && this.loadedSource
          && isHttpSource(this.loadedSource)
        ) {
          return;
        }
        const detail = code === 4
          ? "El formato no es compatible o el servidor no permite reproducir este medio desde la web (CORS)."
          : "No se pudo cargar el medio seleccionado.";
        this.setError(detail);
      },
      volumechange: () => {
        if (media !== this.media) return;
        this.state.volume = media.volume;
        this.state.muted = media.muted;
        this.emit();
      },
    };

    Object.entries(handlers).forEach(([event, handler]) => {
      media.addEventListener(event, handler);
    });

    return () => {
      Object.entries(handlers).forEach(([event, handler]) => {
        media.removeEventListener(event, handler);
      });
    };
  }

  private async playWithoutAudioProcessing(
    source: string,
    item: MediaItem,
    requestToken: number,
  ): Promise<boolean> {
    if (requestToken !== this.loadToken || this.media !== this.videoStage) return false;

    this.unbindMediaEvents?.();
    this.unbindMediaEvents = null;
    this.videoStage.pause();
    this.videoStage.srcObject = null;
    this.videoStage.removeAttribute("src");
    this.videoStage.load();

    const audio = document.createElement("audio");
    audio.preload = "auto";
    audio.volume = this.state.volume;
    audio.muted = this.state.muted;
    this.directAudio = audio;
    this.media = audio;
    this.unbindMediaEvents = this.bindMediaEvents(audio);
    this.loadedItemId = item.id;
    this.loadedSource = source;
    this.state.duration = 0;
    this.state.audioProcessingAvailable = false;
    this.state.audioProcessingError = null;
    this.state.playbackNotice =
      "Esta pista se reproduce en modo directo: su servidor no permite usar el ecualizador ni el visualizador.";
    this.emit();

    try {
      audio.src = source;
      audio.load();
      await audio.play();
      if (requestToken !== this.loadToken) return false;
      this.state.phase = "playing";
      this.emit();
      return true;
    } catch {
      if (requestToken === this.loadToken) this.restoreVideoStage();
      return false;
    }
  }

  private restoreVideoStage(): void {
    if (!this.directAudio) return;

    this.unbindMediaEvents?.();
    this.unbindMediaEvents = null;
    this.directAudio.pause();
    this.directAudio.removeAttribute("src");
    this.directAudio.load();
    this.directAudio = null;
    this.media = this.videoStage;
    this.unbindMediaEvents = this.bindMediaEvents(this.videoStage);
    this.loadedItemId = null;
    this.loadedSource = null;
    this.state.audioProcessingAvailable = true;
    this.state.audioProcessingError = null;
    this.state.playbackNotice = null;
  }

  private getNextIndex(): number | null {
    if (this.state.shuffle && this.state.queue.length > 1) {
      const candidates = this.state.queue
        .map((_, index) => index)
        .filter((index) => index !== this.state.queueIndex);
      return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
    }

    const candidate = this.state.queueIndex + 1;
    if (candidate < this.state.queue.length) return candidate;
    return this.state.repeatMode === "all" && this.state.queue.length > 0 ? 0 : null;
  }

  private findItem(id: string): MediaItem | undefined {
    return this.itemsById.get(id);
  }

  private setError(message: string): void {
    this.disposeLivePlayback();
    this.restoreVideoStage();
    this.state.phase = "error";
    this.state.error = message;
    this.emit();
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private startLiveClock(): void {
    this.stopLiveClock();
    this.liveClockStartedAt = performance.now() - this.state.currentTime * 1_000;
    this.liveClockTimer = window.setInterval(() => {
      if (!this.livePlayback) {
        this.stopLiveClock();
        return;
      }

      const currentTime = Math.min(
        this.state.duration,
        (performance.now() - this.liveClockStartedAt) / 1_000,
      );
      this.state.currentTime = currentTime;
      this.livePlayback.setCurrentTime(currentTime);
      if (currentTime >= this.state.duration) {
        this.finishLivePlayback();
      } else {
        this.emit();
      }
    }, 100);
  }

  private finishLivePlayback(): void {
    this.stopLiveClock();
    this.state.currentTime = this.state.duration;
    this.emit();
    if (this.state.repeatMode === "one" && this.state.currentItem) {
      void this.play(this.state.currentItem);
      return;
    }
    void this.next();
  }

  private stopLiveClock(): void {
    window.clearInterval(this.liveClockTimer);
    this.liveClockTimer = 0;
  }

  private disposeLivePlayback(): void {
    this.stopLiveClock();
    if (!this.livePlayback) return;

    const playback = this.livePlayback;
    this.livePlayback = null;
    this.loadedItemId = null;
    this.media.srcObject = null;
    playback.dispose();
  }
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "La reproducción se ha interrumpido.";
}

function isHttpSource(source: string): boolean {
  return /^https?:\/\//i.test(source);
}

function isUnsupportedSourceError(error: unknown, mediaErrorCode: number | undefined): boolean {
  return mediaErrorCode === 4 || (error instanceof Error && error.name === "NotSupportedError");
}
