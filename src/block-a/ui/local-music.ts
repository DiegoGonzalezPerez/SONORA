
import type { PlayerEngine, Track } from "../../shared/types";
import type { AuthService } from "../auth/auth-service";
import { requestAddTrackToPlaylist } from "../playlists/playlist-events";

export function setupLocalMusic(player: PlayerEngine, auth: AuthService): void {
  const list = document.getElementById("sonora-local-files-list");
  const count = document.getElementById("sonora-local-files-count");

  if (!list || !count) return;

  const importedTracks: Track[] = [];

  function render(): void {
    if (!list || !count) return;

    const total = importedTracks.length;

    count.textContent =
      `${total} ${total === 1 ? "archivo" : "archivos"}`;

    list.replaceChildren();

    if (total === 0) {
      const empty = document.createElement("p");
      empty.className = "sonora-local-empty";
      empty.textContent =
        "Todavía no has importado canciones ni vídeos.";
      list.append(empty);
      return;
    }

    importedTracks.forEach((track) => {
      const row = document.createElement("div");
      row.className = "sonora-local-file-row";

      const artwork = document.createElement("div");
      artwork.className = "sonora-local-file-artwork";
      artwork.style.background = track.artwork;
      artwork.textContent = track.kind === "video" ? "▣" : "♫";

      const info = document.createElement("div");
      info.className = "sonora-local-file-info";

      const title = document.createElement("strong");
      title.textContent = track.title;

      const subtitle = document.createElement("span");
      subtitle.textContent =
        track.kind === "video" ? "Vídeo local" : "Audio local";

      info.append(title, subtitle);

      const playButton = document.createElement("button");
      playButton.type = "button";
      playButton.className = "sonora-local-file-play";
      playButton.textContent = "▶";
      playButton.setAttribute(
        "aria-label",
        `Reproducir ${track.title}`
      );

      playButton.addEventListener("click", () => {
        void player.play(
          track,
          importedTracks.map((item) => item.id)
        ).catch((error: unknown) => {
          console.error("Error al reproducir archivo local:", error);
        });
      });

      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.className = "sonora-local-file-add";
      addButton.textContent = "＋";
      addButton.title = "Añadir a una playlist";
      addButton.setAttribute(
        "aria-label",
        `Añadir ${track.title} a una playlist`,
      );
      addButton.addEventListener("click", () => {
        if (!auth.getSnapshot().user) {
          auth.setMode("login");
          document.getElementById("auth-button")?.click();
          return;
        }

        requestAddTrackToPlaylist(track.id);
      });

      const actions = document.createElement("div");
      actions.className = "sonora-local-file-actions";
      actions.append(addButton, playButton);

      row.append(artwork, info, actions);
      list.append(row);
    });
  }

  window.addEventListener("sonora:files-imported", (event) => {
    const tracks = (event as CustomEvent<Track[]>).detail;

    if (!Array.isArray(tracks)) return;

    importedTracks.push(...tracks);
    render();
  });

  render();
}
