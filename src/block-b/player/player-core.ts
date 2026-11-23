import type { MediaItem, PlayerEngine, PlayerState, RepeatMode } from "../../shared/types";

type StateListener = (state: PlayerState) => void;

export class PlayerCore implements PlayerEngine {
  private readonly listeners = new Set<StateListener>();
  private readonly itemsById: Map<string, MediaItem>;
  private state: PlayerState;
  private loadToken = 0;
  private loadedItemId: string | null = null;
  private preferredMuted = false;

  constructor(private readonly media: HTMLVideoElement, items: MediaItem[]) {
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
      repeatMode: "off",
      shuffle: false,
      error: null,
    };
    media.volume = this.state.volume;
    this.bindMediaEvents();
  }

  getSnapshot(): PlayerState {
    return { ...this.state, queue: [...this.state.queue] };
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  async play(item?: MediaItem, queue?: string[]): Promise<void> {
    const target = item ?? this.state.currentItem;
    if (!target) return;

    const reloadSource = Boolean(item)
      || this.state.phase === "error"
      || this.loadedItemId !== target.id;
    const requestToken = ++this.loadToken;
    if (item) {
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
      this.state.duration = 0;
      this.state.muted = item.autoplayMuted ?? this.preferredMuted;
      this.media.muted = this.state.muted;
    } else if (this.state.phase === "error") {
      this.state.currentTime = 0;
    }

    this.state.phase = "loading";
    this.state.error = null;
    this.emit();

    try {
      if (!reloadSource) {
        await this.media.play();
        if (requestToken !== this.loadToken) return;
        this.state.phase = "playing";
        this.emit();
        return;
      }

      const source = typeof target.source === "function" ? await target.source() : target.source;
      if (!source.trim()) throw new Error("El medio seleccionado no tiene una fuente válida.");
      if (requestToken !== this.loadToken || this.state.currentItem?.id !== target.id) return;
      this.media.src = source;
      this.loadedItemId = target.id;
      this.media.load();
      await this.media.play();
      if (requestToken !== this.loadToken) return;
      this.state.phase = "playing";
      this.emit();
    } catch (error) {
      if (requestToken !== this.loadToken) return;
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
    if (this.state.phase === "ended" && this.state.currentItem) {
      this.media.currentTime = 0;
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
    this.media.currentTime = Math.max(0, Math.min(time, max));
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
      this.media.muted = false;
    }
    this.emit();
  }

  toggleMute(): void {
    this.state.muted = !this.state.muted;
    this.preferredMuted = this.state.muted;
    this.media.muted = this.state.muted;
    this.emit();
  }

  setMuted(muted: boolean): void {
    this.state.muted = muted;
    this.preferredMuted = muted;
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

  private bindMediaEvents(): void {
    this.media.addEventListener("timeupdate", () => {
      this.state.currentTime = this.media.currentTime || 0;
      this.emit();
    });
    this.media.addEventListener("loadedmetadata", () => {
      this.state.duration = Number.isFinite(this.media.duration) ? this.media.duration : 0;
      this.emit();
    });
    this.media.addEventListener("play", () => {
      this.state.phase = "playing";
      this.emit();
    });
    this.media.addEventListener("pause", () => {
      if (this.state.phase !== "error" && this.state.phase !== "ended" && this.state.currentItem) {
        this.state.phase = "paused";
        this.emit();
      }
    });
    this.media.addEventListener("ended", () => {
      if (this.state.repeatMode === "one") {
        this.media.currentTime = 0;
        void this.media.play().catch((error: unknown) => this.setError(messageFrom(error)));
        return;
      }
      void this.next();
    });
    this.media.addEventListener("error", () => {
      const code = this.media.error?.code;
      const detail = code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
        ? "El formato de este medio no es compatible con el navegador."
        : "No se pudo cargar el medio seleccionado.";
      this.setError(detail);
    });
    this.media.addEventListener("volumechange", () => {
      this.state.volume = this.media.volume;
      this.state.muted = this.media.muted;
      this.emit();
    });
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
    this.state.phase = "error";
    this.state.error = message;
    this.emit();
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "La reproducción se ha interrumpido.";
}
