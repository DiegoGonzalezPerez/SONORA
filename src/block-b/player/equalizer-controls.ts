import { EQUALIZER_BANDS, type EqualizerBand, type PlayerEngine, type PlayerState } from "../../shared/types";

const bandLabels: Record<EqualizerBand, string> = {
  60: "60 Hz",
  250: "250 Hz",
  1_000: "1 kHz",
  4_000: "4 kHz",
  16_000: "16 kHz",
};

export class EqualizerControls {
  private readonly panel: HTMLDetailsElement;
  private readonly sliders = new Map<EqualizerBand, HTMLInputElement>();
  private readonly outputs = new Map<EqualizerBand, HTMLOutputElement>();
  private readonly unsubscribe: () => void;

  constructor(private readonly player: PlayerEngine) {
    const visualizer = document.querySelector<HTMLElement>(".frequency-visualizer");
    if (!visualizer) throw new Error("No se encontró el visualizador para montar el ecualizador.");

    this.panel = document.createElement("details");
    this.panel.className = "equalizer-panel";

    const summary = document.createElement("summary");
    summary.textContent = "Ecualizador de audio";

    const description = document.createElement("p");
    description.className = "equalizer-description";
    description.textContent = "Ajusta cinco bandas entre -12 y +12 dB.";

    const bands = document.createElement("div");
    bands.className = "equalizer-bands";
    EQUALIZER_BANDS.forEach((frequency) => {
      const label = document.createElement("label");
      label.className = "equalizer-band";

      const name = document.createElement("span");
      name.textContent = bandLabels[frequency];

      const slider = document.createElement("input");
      slider.type = "range";
      slider.min = "-12";
      slider.max = "12";
      slider.step = "0.5";
      slider.id = `equalizer-${frequency}`;
      slider.setAttribute("aria-label", `Ganancia de ${bandLabels[frequency]}`);
      slider.addEventListener("input", () => {
        this.player.setEqualizerGain(frequency, Number(slider.value));
      });

      const output = document.createElement("output");
      output.setAttribute("for", slider.id);
      output.textContent = "0 dB";

      label.append(name, slider, output);
      bands.append(label);
      this.sliders.set(frequency, slider);
      this.outputs.set(frequency, output);
    });

    this.panel.append(summary, description, bands);
    visualizer.insertAdjacentElement("afterend", this.panel);
    this.unsubscribe = player.subscribe((state) => this.render(state));
  }

  dispose(): void {
    this.unsubscribe();
    this.panel.remove();
  }

  private render(state: PlayerState): void {
    const available = state.audioProcessingAvailable;
    this.panel.classList.toggle("is-disabled", !available);
    this.panel.setAttribute("aria-label", available
      ? "Ecualizador de audio"
      : "Ecualizador no disponible para esta pista");
    const description = this.panel.querySelector<HTMLParagraphElement>(".equalizer-description");
    if (description) {
      description.textContent = available
        ? "Ajusta cinco bandas entre -12 y +12 dB."
        : "No disponible para esta pista; se está reproduciendo en modo directo.";
    }

    EQUALIZER_BANDS.forEach((frequency) => {
      const gain = state.equalizerGains[frequency];
      const slider = this.sliders.get(frequency);
      const output = this.outputs.get(frequency);
      if (!slider || !output) return;

      slider.value = String(gain);
      slider.disabled = !available;
      output.textContent = `${gain > 0 ? "+" : ""}${gain.toFixed(1)} dB`;
    });
  }
}
