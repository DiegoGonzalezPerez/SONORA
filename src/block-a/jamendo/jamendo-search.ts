
import { searchJamendo } from "./jamendo-service";

import { requestAddTrackToPlaylist } from "../playlists/playlist-events";

import { JamendoRegistry } from "./jamendo-registry";
import type { PlayerEngine } from "../../shared/types";


export function setupJamendoSearch(
  registry: JamendoRegistry,
  player: PlayerEngine,
): void {
  const input = document.querySelector<HTMLInputElement>(
    "#sonora-search-input"
  );

  const searchBox = document.querySelector<HTMLElement>(
    ".sonora-search-box"
  );

  const button = searchBox?.querySelector<HTMLButtonElement>(
    "button"
  );

  const section = document.querySelector<HTMLElement>(
    ".sonora-search-section"
  );

  if (!input || !button || !section) return;

  // Activar el buscador
  input.disabled = false;
  button.disabled = false;

  const tag = section.querySelector(".sonora-search-tag");
  if (tag) tag.textContent = "JAMENDO";

  const note = section.querySelector(".sonora-search-note");
  if (note) {
    note.textContent =
      "Descubre música independiente gracias a Jamendo.";
  }

  // Zona donde aparecerán las canciones
  const results = document.createElement("div");
  results.className = "sonora-jamendo-results";
  results.setAttribute("aria-live", "polite");
  section.append(results);

  let requestNumber = 0;

  async function performSearch(): Promise<void> {
    const currentRequest = ++requestNumber;
    const query = input!.value.trim();
    if (!query) {
      results.replaceChildren();
      button!.disabled = false;
      button!.textContent = "Buscar";
      return;
    }

    button!.disabled = true;
    button!.textContent = "Buscando...";
    results.textContent = "Buscando canciones...";

    try {
      const tracks = await searchJamendo(query);

      if (currentRequest !== requestNumber) return;

      results.replaceChildren();

      if (tracks.length === 0) {
        results.textContent =
          "No encontramos canciones con esa búsqueda.";
        return;
      }

      const heading = document.createElement("h3");
      heading.textContent = tracks.every((track) => track.suggested)
  ? `Sin coincidencias exactas. Te sugerimos estas ${tracks.length} canciones:`
  : `${tracks.length} resultados encontrados`;
      results.append(heading);

      const list = document.createElement("div");
      list.className = "sonora-jamendo-list";

      for (const track of tracks) {
        const card = document.createElement("article");
        card.className = "sonora-jamendo-track";

        const artwork = document.createElement("div");
        artwork.className = "sonora-jamendo-artwork";

        const image = document.createElement("img");
        const match = track.artwork.match(
          /^url\("(.+)"\)$/
        );

        if (match) {
          const imageUrl = new URL(match[1]);

          if (imageUrl.protocol === "https:") {
            image.src = imageUrl.href;
          }
        }

        image.alt = "";
        image.loading = "lazy";
        artwork.append(image);

        const info = document.createElement("div");
        info.className = "sonora-jamendo-info";

        const title = document.createElement("strong");
        title.textContent = track.title;

        const artist = document.createElement("span");
        artist.textContent = track.creator;

        const attribution = document.createElement("a");
        attribution.href = track.providerUrl;
        attribution.target = "_blank";
        attribution.rel = "noopener noreferrer";
        attribution.textContent = "Jamendo";

        info.append(title, artist, attribution);

        if (track.licenseUrl) {
          const license = document.createElement("a");
          license.href = track.licenseUrl;
          license.target = "_blank";
          license.rel = "noopener noreferrer";
          license.textContent = "Licencia";
          info.append(license);
        }

        const duration = document.createElement("span");
        duration.className = "sonora-jamendo-duration";

        const minutes = Math.floor(track.duration / 60);
        const seconds = Math.floor(track.duration % 60);

        duration.textContent =
          `${minutes}:${String(seconds).padStart(2, "0")}`;

        const previewStatus = document.createElement("span");
        previewStatus.className = "sonora-jamendo-play-status";
        previewStatus.setAttribute("role", "status");
        previewStatus.hidden = true;

        const previewButton = document.createElement("button");
        previewButton.type = "button";
        previewButton.className = "sonora-jamendo-play";
        previewButton.textContent = "▶ Probar";
        previewButton.setAttribute(
          "aria-label",
          `Escuchar ${track.title}`,
        );
        previewButton.addEventListener("click", () => {
          previewButton.disabled = true;
          previewButton.textContent = "Cargando…";
          previewStatus.hidden = true;
          previewStatus.textContent = "";
          registry.register(track);

          void player.play(track)
            .then(() => {
              const error = player.getSnapshot().error;
              if (error) {
                previewStatus.textContent = error;
                previewStatus.hidden = false;
              }
            })
            .catch((error: unknown) => {
              previewStatus.textContent = error instanceof Error
                ? error.message
                : "No se pudo reproducir esta canción.";
              previewStatus.hidden = false;
            })
            .finally(() => {
              previewButton.disabled = false;
              previewButton.textContent = "▶ Probar";
            });
        });

const addButton = document.createElement("button");

addButton.type = "button";
addButton.className = "sonora-jamendo-add";
addButton.textContent = "+";
addButton.title = "Añadir a una playlist";
addButton.setAttribute(
  "aria-label",
  `Añadir ${track.title} a una playlist`
);


addButton.addEventListener("click", () => {
  registry.register(track);

  requestAddTrackToPlaylist(track.id);
});


info.append(previewStatus);
card.append(artwork, info, duration, previewButton, addButton);
list.append(card);

      }

      results.append(list);
    } catch (error) {
      if (currentRequest !== requestNumber) return;

      results.textContent =
        error instanceof Error
          ? error.message
          : "No se pudo completar la búsqueda.";
    } finally {
      if (currentRequest === requestNumber) {
        button!.disabled = false;
        button!.textContent = "Buscar";
      }
    }
  }

  button.addEventListener("click", () => {
    void performSearch();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void performSearch();
    }
  });
}
