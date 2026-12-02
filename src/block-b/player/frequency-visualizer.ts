import type { PlayerEngine, PlayerState } from "../../shared/types";

export class FrequencyVisualizer {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly status: HTMLParagraphElement;
  private readonly container: HTMLDivElement;
  private state: PlayerState;
  private animationFrame = 0;
  private unsubscribe: () => void = () => undefined;

  constructor(private readonly player: PlayerEngine) {
    const host = document.querySelector<HTMLElement>(".feature-copy");
    if (!host) throw new Error("No se encontró el área de presentación para montar el visualizador.");

    this.container = document.createElement("div");
    this.container.className = "frequency-visualizer";

    this.canvas = document.createElement("canvas");
    this.canvas.width = 640;
    this.canvas.height = 100;
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute("aria-label", "Espectro de frecuencias del medio reproducido");
    this.context = this.canvas.getContext("2d") ?? (() => {
      throw new Error("No se pudo inicializar el lienzo del visualizador de frecuencias.");
    })();

    this.status = document.createElement("p");
    this.status.className = "frequency-visualizer-status";
    this.status.setAttribute("role", "status");
    this.status.setAttribute("aria-live", "polite");

    this.container.append(this.canvas, this.status);
    host.append(this.container);
    this.state = player.getSnapshot();
    this.unsubscribe = player.subscribe((state) => this.update(state));
    this.draw();
  }

  dispose(): void {
    this.unsubscribe();
    window.cancelAnimationFrame(this.animationFrame);
    this.container.remove();
  }

  private update(state: PlayerState): void {
    this.state = state;
    this.canvas.hidden = !state.audioProcessingAvailable;
    this.status.textContent = !state.audioProcessingAvailable
      ? state.playbackNotice ?? "El visualizador no está disponible para esta pista."
      : state.audioProcessingError
      ? `Visualizador no disponible: ${state.audioProcessingError}`
      : state.phase === "playing"
        ? "Frecuencias en tiempo real"
        : "Reproduce un medio para ver sus frecuencias.";

    if (state.phase === "playing" && state.audioProcessingAvailable) {
      if (!this.animationFrame) this.animationFrame = window.requestAnimationFrame(this.renderFrame);
    } else {
      window.cancelAnimationFrame(this.animationFrame);
      this.animationFrame = 0;
      this.draw();
    }
  }

  private readonly renderFrame = (): void => {
    this.draw();
    this.animationFrame = this.state.phase === "playing"
      ? window.requestAnimationFrame(this.renderFrame)
      : 0;
  };

  private draw(): void {
    const bounds = this.canvas.getBoundingClientRect();
    const pixelRatio = window.devicePixelRatio || 1;
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);

    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }

    const context = this.context;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);

    const data = this.player.getFrequencyData();
    const barCount = 36;
    const gap = 3;
    const barWidth = (width - gap * (barCount - 1)) / barCount;
    const gradient = context.createLinearGradient(0, height, 0, 0);
    gradient.addColorStop(0, "#8cbd55");
    gradient.addColorStop(0.55, "#c3f276");
    gradient.addColorStop(1, "#e5f7bc");
    context.fillStyle = gradient;
    context.shadowColor = "rgba(195, 242, 118, 0.35)";
    context.shadowBlur = 8;

    for (let index = 0; index < barCount; index += 1) {
      const start = data ? Math.floor(data.length ** (index / barCount)) : 0;
      const end = data
        ? Math.max(start + 1, Math.floor(data.length ** ((index + 1) / barCount)))
        : 0;
      let peak = 0;
      for (let bin = start; data && bin < Math.min(end, data.length); bin += 1) {
        peak = Math.max(peak, data[bin]);
      }

      const barHeight = Math.max(2, (peak / 255) * (height - 8));
      const x = index * (barWidth + gap);
      context.fillRect(x, height - barHeight, barWidth, barHeight);
    }

    context.shadowBlur = 0;
  }
}
