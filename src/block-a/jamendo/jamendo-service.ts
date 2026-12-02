
import type { Track } from "../../shared/types";

interface JamendoApiTrack {
  id: string | number;
  name: string;
  artist_name: string;
  duration: number | string;
  image: string;
  audio: string;
  license_ccurl?: string;
  musicinfo?: {
  tags?: {
    genres?: string[];
    instruments?: string[];
    vartags?: string[];
  };
};
}

interface JamendoApiResponse {
  headers: {
    status: string;
    error_message?: string;
  };
  results: JamendoApiTrack[];
}

export interface JamendoTrack extends Track {
  provider: "jamendo";
  providerId: string;
  licenseUrl?: string;
  suggested?: boolean;
}

const API_URL = "https://api.jamendo.com/v3.0/tracks/";

async function fetchTracks(
  params: URLSearchParams
): Promise<JamendoApiTrack[]> {
  const response = await fetch(`${API_URL}?${params}`);

  if (!response.ok) {
    throw new Error("No se pudo conectar con Jamendo.");
  }

  const data = (await response.json()) as JamendoApiResponse;

  if (data.headers.status !== "success") {
    throw new Error(
      data.headers.error_message ||
      "Jamendo ha devuelto un error."
    );
  }

  return data.results ?? [];
}


export async function searchJamendo(
  query: string
): Promise<JamendoTrack[]> {
  const clientId = import.meta.env.VITE_JAMENDO_CLIENT_ID;

  if (!clientId) {
    throw new Error("Falta configurar Jamendo.");
  }

  const search = query.trim().toLowerCase();
  if (!search) return [];

  const genres = [
    "rock", "pop", "jazz", "metal", "electronic",
    "hiphop", "classical", "ambient", "reggae", "folk"
  ];

  const params = new URLSearchParams({
    client_id: clientId,
    format: "json",
    limit: "20",
    imagesize: "300",
    type: "single albumtrack"
  });

  if (genres.includes(search)) {
    params.set("tags", search);
  } else {
    params.set("search", search);
  }

  // Primero: búsqueda normal en Jamendo
  let items = await fetchTracks(params);
  let suggested = false;

  if (items.length === 0) {
    // Segundo: obtener un catálogo más amplio.
    const catalogParams = new URLSearchParams({
      client_id: clientId,
      format: "json",
      limit: "200",
      imagesize: "300",
      type: "single albumtrack",
      include: "musicinfo"
    });

    const catalog = await fetchTracks(catalogParams);

    // Buscar coincidencias en los datos recibidos.
    const matches = catalog.filter((item) => {
      const tags = item.musicinfo?.tags;

      const searchableText = [
        item.name,
        item.artist_name,
        ...(tags?.genres ?? []),
        ...(tags?.instruments ?? []),
        ...(tags?.vartags ?? [])
      ]
        .join(" ")
        .toLowerCase();

      return searchableText.includes(search);
    });

    if (matches.length > 0) {
      items = matches.slice(0, 20);
    } else {
      // Si no hay coincidencias, sugerir canciones.
      items = catalog.slice(0, 20);
      suggested = true;
    }
  }

  return items
    .filter((item) => item.id && item.audio)
    .map((item) => ({
      id: `jamendo:${item.id}`,
      provider: "jamendo" as const,
      providerId: String(item.id),
      title: item.name,
      creator: item.artist_name,
      artwork: item.image
        ? `url("${item.image}")`
        : "linear-gradient(135deg, #813cdb, #17383d)",
      duration: Number(item.duration) || 0,
      kind: "audio" as const,
      source: item.audio,
      licenseUrl: item.license_ccurl,
      suggested,
      description: `Canción de ${item.artist_name} · Jamendo`
    }));
}



/**
 * Recupera canciones de Jamendo a partir de los
 * identificadores guardados en Supabase.
 *
 * Ejemplo: ["jamendo:123456"]
 */

export async function getJamendoTracksByIds(
  trackIds: string[]
): Promise<JamendoTrack[]> {
  const clientId = import.meta.env.VITE_JAMENDO_CLIENT_ID;

  if (!clientId) {
    throw new Error("Falta configurar Jamendo.");
  }

  const ids = [
    ...new Set(
      trackIds
        .filter((id) => /^jamendo:\d+$/.test(id))
        .map((id) => id.replace("jamendo:", ""))
    )
  ];

  if (ids.length === 0) return [];

  const recovered = new Map<string, JamendoApiTrack>();

  // Primero intentamos recuperar cada canción por ID.
  for (const id of ids) {
    const params = new URLSearchParams({
      client_id: clientId,
      format: "json",
      id,
      type: "single albumtrack",
      limit: "1"
    });

    try {
      const results = await fetchTracks(params);

      const match = results.find(
        (item) => String(item.id) === id && item.audio
      );

      if (match) recovered.set(id, match);
    } catch (error) {
      console.warn("Jamendo: error recuperando", id, error);
    }
  }

  // Si faltan canciones, buscamos en el catálogo general.
  const missingIds = ids.filter((id) => !recovered.has(id));

  if (missingIds.length > 0) {
    const params = new URLSearchParams({
      client_id: clientId,
      format: "json",
      limit: "200",
      type: "single albumtrack"
    });

    const generalTracks = await fetchTracks(params);

    for (const item of generalTracks) {
      const id = String(item.id);

      if (missingIds.includes(id) && item.audio) {
        recovered.set(id, item);
      }
    }
  }

  // Convertir los resultados al formato de SONORA.
  return ids
    .map((id) => recovered.get(id))
    .filter(
      (item): item is JamendoApiTrack =>
        item !== undefined
    )
    .map((item) => ({
      id: `jamendo:${item.id}`,
      provider: "jamendo" as const,
      providerId: String(item.id),
      title: item.name,
      creator: item.artist_name,
      artwork: item.image
        ? `url("${item.image}")`
        : "linear-gradient(135deg, #813cdb, #17383d)",
      duration: Number(item.duration) || 0,
      kind: "audio" as const,
      source: item.audio,
      licenseUrl: item.license_ccurl,
      description: `Canción de ${item.artist_name} · Jamendo`
    }));
}
