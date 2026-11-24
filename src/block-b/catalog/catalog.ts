import type { MediaItem, Playlist, ResolvedMediaSource } from "../../shared/types";

export function createCatalog(
  audioSources: [string, string],
  videoSource: () => Promise<ResolvedMediaSource>,
): { items: MediaItem[]; playlists: Playlist[] } {
  const items: MediaItem[] = [
    {
      id: "noche-electrica",
      title: "Noche eléctrica",
      creator: "Luna Norte",
      artwork: "linear-gradient(135deg, #9b64ff, #30204e 65%, #f28c77)",
      duration: 8,
      kind: "audio",
      source: audioSources[0],
      description: "Un pulso tranquilo para cuando la ciudad baja el ritmo.",
    },
    {
      id: "ondas-de-papel",
      title: "Ondas de papel",
      creator: "Mar Abierto",
      artwork: "linear-gradient(135deg, #63c8b4, #1d5e66 62%, #d2ae76)",
      duration: 8,
      kind: "audio",
      source: audioSources[1],
      description: "Texturas cálidas y un pequeño paisaje sonoro local.",
    },
    {
      id: "luz-en-movimiento",
      title: "Luz en movimiento",
      creator: "SONORA Studio",
      artwork: "linear-gradient(135deg, #e99762, #a34555 55%, #422e64)",
      duration: 6,
      kind: "video",
      source: videoSource,
      autoplayMuted: true,
      description: "Una pieza visual generada en el navegador para probar vídeo.",
    },
  ];

  const playlists: Playlist[] = [
    {
      id: "all",
      name: "Todo el catálogo",
      description: "Audio y vídeo de muestra, listos para reproducir.",
      itemIds: items.map((item) => item.id),
    },
    {
      id: "audio",
      name: "Sesión tranquila",
      description: "Pistas de audio de muestra generadas localmente.",
      itemIds: items.filter((item) => item.kind === "audio").map((item) => item.id),
    },
    {
      id: "video",
      name: "En pantalla",
      description: "Una muestra audiovisual para probar el reproductor de vídeo.",
      itemIds: items.filter((item) => item.kind === "video").map((item) => item.id),
    },
  ];

  return { items, playlists };
}
