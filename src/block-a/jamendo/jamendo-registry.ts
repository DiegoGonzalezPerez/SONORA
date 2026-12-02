
import type { PlayerEngine, Track } from "../../shared/types";

export class JamendoRegistry {
  constructor(
    private readonly items: Track[],
    private readonly player: PlayerEngine
  ) {}

  register(track: Track): void {
    // Añadir la canción al catálogo si no existe.
    const exists = this.items.some(
      (item) => item.id === track.id
    );

    if (!exists) {
      this.items.push(track);
    }

    // Evitar volver a registrar una canción conocida.
    // Los resultados nuevos se registran en PlayerCore.
    if (exists) return;

    // Conservar la cola actual.
    const previousQueue = [
      ...this.player.getSnapshot().queue
    ];

    // enqueue registra la canción en el motor.
    this.player.enqueue(track);

    // Recuperar la cola original para que guardar
    // canciones no altere la reproducción.
    this.player.setQueue(previousQueue);
  }

  registerMany(tracks: Track[]): void {
    for (const track of tracks) {
      this.register(track);
    }
  }
}
