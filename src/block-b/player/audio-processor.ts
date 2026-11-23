const equalizerBands = [
  { frequency: 60, type: "lowshelf" },
  { frequency: 250, type: "peaking" },
  { frequency: 1_000, type: "peaking" },
  { frequency: 4_000, type: "peaking" },
  { frequency: 16_000, type: "highshelf" },
] as const satisfies readonly { frequency: number; type: BiquadFilterType }[];

export type EqualizerBand = (typeof equalizerBands)[number]["frequency"];

export class AudioProcessor {
  private constructor(
    private readonly context: AudioContext,
    private readonly analyser: AnalyserNode,
    private readonly filters: BiquadFilterNode[],
    private readonly source: MediaElementAudioSourceNode,
  ) {}

  static async create(media: HTMLMediaElement): Promise<AudioProcessor> {
    if (typeof window.AudioContext === "undefined") {
      throw new Error("Este navegador no admite Web Audio API.");
    }

    const context = new AudioContext();
    try {
      const analyser = context.createAnalyser();
      analyser.fftSize = 2_048;
      const filters = equalizerBands.map(({ frequency, type }) => {
        const filter = context.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        filter.gain.value = 0;
        return filter;
      });
      const source = context.createMediaElementSource(media);
      source.connect(filters[0]);
      filters.forEach((filter, index) => {
        filter.connect(filters[index + 1] ?? analyser);
      });
      analyser.connect(context.destination);
      return new AudioProcessor(context, analyser, filters, source);
    } catch (error) {
      try {
        await context.close();
      } catch (closeError) {
        throw new AggregateError(
          [error, closeError],
          "No se pudo preparar el procesamiento de audio ni cerrar el contexto.",
        );
      }
      throw error;
    }
  }

  async resume(): Promise<void> {
    if (this.context.state === "suspended") await this.context.resume();
  }

  setGain(frequency: EqualizerBand, gain: number): void {
    if (!Number.isFinite(gain)) throw new Error("La ganancia del ecualizador debe ser un número finito.");
    const filter = this.filters.find((entry) => entry.frequency.value === frequency);
    if (!filter) throw new Error(`No existe una banda de ecualización de ${frequency} Hz.`);
    filter.gain.value = Math.max(-12, Math.min(gain, 12));
  }

  getFrequencyData(): Uint8Array {
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    return data;
  }

  async dispose(): Promise<void> {
    try {
      this.source.disconnect();
      this.filters.forEach((filter) => filter.disconnect());
      this.analyser.disconnect();
    } finally {
      await this.context.close();
    }
  }
}
