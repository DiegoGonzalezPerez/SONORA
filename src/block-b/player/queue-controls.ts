import type { PlayerEngine, PlayerState, Track } from "../../shared/types";

export class QueueControls {
  private readonly panel: HTMLElement;
  private readonly summary: HTMLElement;
  private readonly count: HTMLSpanElement;
  private readonly clearButton: HTMLButtonElement;
  private readonly list: HTMLOListElement;
  private readonly unsubscribe: () => void;
  private lastQueue: string[] = [];
  private lastCurrentIndex = -2;
  private lastIsPlaying = false;

  constructor(private readonly player: PlayerEngine) {
    const catalog = document.querySelector<HTMLElement>(".catalog-section");
    const catalogHeading = catalog?.querySelector<HTMLElement>(".section-title");
    if (!catalog || !catalogHeading) {
      throw new Error("No se encontró la sección del catálogo para montar la cola.");
    }

    this.panel = document.createElement("section");
    this.panel.className = "queue-panel";
    this.panel.setAttribute("aria-label", "Cola de reproducción");

    const details = document.createElement("details");
    details.className = "queue-details";

    this.summary = document.createElement("summary");
    this.summary.textContent = "Cola de reproducción";

    const header = document.createElement("div");
    header.className = "queue-header";
    this.count = document.createElement("span");
    this.count.className = "queue-count";

    this.clearButton = document.createElement("button");
    this.clearButton.className = "queue-clear";
    this.clearButton.type = "button";
    this.clearButton.textContent = "Vaciar cola";
    this.clearButton.addEventListener("click", this.clearQueue);
    header.append(this.count, this.clearButton);

    this.list = document.createElement("ol");
    this.list.className = "queue-list";
    this.list.addEventListener("click", this.handleQueueAction);

    details.append(this.summary, header, this.list);
    this.panel.append(details);
    catalogHeading.insertAdjacentElement("afterend", this.panel);
    this.unsubscribe = player.subscribe((state) => this.render(state));
  }

  dispose(): void {
    this.unsubscribe();
    this.clearButton.removeEventListener("click", this.clearQueue);
    this.list.removeEventListener("click", this.handleQueueAction);
    this.panel.remove();
  }

  private readonly clearQueue = (): void => {
    this.player.clearQueue();
  };

  private readonly handleQueueAction = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>("button[data-queue-action]");
    if (!button) return;

    const index = Number(button.dataset.index);
    if (!Number.isInteger(index)) return;

    switch (button.dataset.queueAction) {
      case "play": {
        const state = this.player.getSnapshot();
        if (state.queueIndex === index) {
          void this.player.togglePlay();
          break;
        }
        const track = this.player.getQueueTracks()[index];
        if (track) void this.player.play(track);
        break;
      }
      case "up":
        this.player.moveQueueItem(index, index - 1);
        break;
      case "down":
        this.player.moveQueueItem(index, index + 1);
        break;
      case "remove":
        this.player.removeFromQueue(index);
        break;
    }
  };

  private render(state: PlayerState): void {
    const tracks = this.player.getQueueTracks();
    this.summary.textContent = `Cola de reproducción (${tracks.length})`;
    this.count.textContent = tracks.length === 0
      ? "No hay pistas en cola."
      : `${tracks.length} ${tracks.length === 1 ? "pista" : "pistas"}`;
    this.clearButton.disabled = tracks.length === 0;
    const queueChanged = this.lastQueue.length !== state.queue.length
      || this.lastQueue.some((id, index) => id !== state.queue[index])
      || this.lastCurrentIndex !== state.queueIndex
      || this.lastIsPlaying !== (state.phase === "playing");
    if (!queueChanged) return;

    this.list.replaceChildren();
    tracks.forEach((track, index) => {
      const current = index === state.queueIndex;
      this.list.append(this.createQueueItem(track, index, tracks.length, current, state.phase));
    });
    this.lastQueue = [...state.queue];
    this.lastCurrentIndex = state.queueIndex;
    this.lastIsPlaying = state.phase === "playing";
  }

  private createQueueItem(
    track: Track,
    index: number,
    length: number,
    current: boolean,
    phase: PlayerState["phase"],
  ): HTMLLIElement {
    const item = document.createElement("li");
    item.className = `queue-item${current ? " current" : ""}`;
    if (current) item.setAttribute("aria-current", "true");

    const isPlaying = current && phase === "playing";
    const playButton = this.createButton(
      "play",
      index,
      isPlaying ? `Pausar ${track.title}` : current ? `Reanudar ${track.title}` : `Reproducir ${track.title}`,
    );
    playButton.className = "queue-play";
    playButton.textContent = isPlaying ? "Ⅱ" : "▶";

    const copy = document.createElement("span");
    copy.className = "queue-track-copy";
    const title = document.createElement("strong");
    title.textContent = track.title;
    const creator = document.createElement("span");
    creator.textContent = track.creator;
    copy.append(title, creator);

    const actions = document.createElement("div");
    actions.className = "queue-actions";
    actions.append(
      this.createButton("up", index, `Mover ${track.title} hacia arriba`, index === 0, "↑"),
      this.createButton("down", index, `Mover ${track.title} hacia abajo`, index === length - 1, "↓"),
      this.createButton("remove", index, `Quitar ${track.title} de la cola`, false, "×"),
    );

    item.append(playButton, copy, actions);
    return item;
  }

  private createButton(
    action: string,
    index: number,
    label: string,
    disabled = false,
    text = "",
  ): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.queueAction = action;
    button.dataset.index = String(index);
    button.setAttribute("aria-label", label);
    button.textContent = text;
    button.disabled = disabled;
    return button;
  }
}
