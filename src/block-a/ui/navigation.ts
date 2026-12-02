
type SonoraSection =
  | "inicio"
  | "explorar"
  | "biblioteca"
  | "mi-musica"
  | "estudio"
  | "karaoke";

const sections: {
  id: SonoraSection;
  icon: string;
  label: string;
}[] = [
  { id: "inicio", icon: "⌂", label: "Inicio" },
  { id: "explorar", icon: "◉", label: "Explorar" },
  { id: "biblioteca", icon: "♫", label: "Biblioteca" },
  { id: "mi-musica", icon: "▣", label: "Mi música" },
  { id: "estudio", icon: "≋", label: "Estudio" },
  {
    id: "karaoke",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/></svg>',
    label: "Karaoke",
  },
];

export function setupNavigation(): void {
  const sidebar = document.querySelector<HTMLElement>(".sidebar");
  const sidebarTop = document.querySelector<HTMLElement>(".sidebar-top");

  const views = new Map<SonoraSection, HTMLElement>();

  for (const section of sections) {
    const view = document.getElementById(
      `sonora-view-${section.id}`
    );

    if (!view) {
      console.error(`Falta la vista ${section.id}`);
      return;
    }

    views.set(section.id, view);
  }

  if (!sidebar || !sidebarTop) return;

  const navigation = document.createElement("nav");
  navigation.className = "sonora-navigation";
  navigation.setAttribute("aria-label", "Navegación principal");

  navigation.innerHTML = sections.map((section) => `
    <button
      type="button"
      class="sonora-nav-button"
      data-sonora-section="${section.id}"
      aria-label="${section.label}"
    >
      <span class="sonora-nav-icon" aria-hidden="true">${section.icon}</span>
      <span>${section.label}</span>
    </button>
  `).join("");

  sidebarTop.insertAdjacentElement("afterend", navigation);

  // Guardamos dónde estaban los componentes dinámicos
  // para poder devolverlos a su posición original.
  const playlistContainer = document.getElementById(
    "user-playlists-container"
  );

  const libraryContent = document.getElementById(
    "sonora-library-content"
  );

  const studioContent = document.getElementById(
    "sonora-studio-content"
  );

  const visualizer = document.querySelector<HTMLElement>(
    ".frequency-visualizer"
  );

  const equalizer = document.querySelector<HTMLElement>(
    ".equalizer-panel"
  );

  const playlistAnchor = document.createComment(
    "Posición original de las playlists"
  );

  const studioAnchor = document.createComment(
    "Posición original del visualizador"
  );

  if (playlistContainer?.parentNode) {
    playlistContainer.parentNode.insertBefore(
      playlistAnchor,
      playlistContainer
    );
  }

  if (visualizer?.parentNode) {
    visualizer.parentNode.insertBefore(
      studioAnchor,
      visualizer
    );
  }

  function restoreComponents(): void {
    if (playlistContainer && playlistAnchor.parentNode) {
      playlistAnchor.parentNode.insertBefore(
        playlistContainer,
        playlistAnchor.nextSibling
      );
    }

    if (visualizer && studioAnchor.parentNode) {
      studioAnchor.parentNode.insertBefore(
        visualizer,
        studioAnchor.nextSibling
      );
    }

    if (equalizer && visualizer) {
      visualizer.insertAdjacentElement(
        "afterend",
        equalizer
      );
    }
  }

  function navigateTo(section: SonoraSection): void {
    restoreComponents();


    // Actualizar la cabecera según la sección activa
    const collectionName = document.getElementById("collection-name");

    const sectionNames: Record<SonoraSection, string> = {
      inicio: "Inicio",
      explorar: "Explorar",
      biblioteca: "Biblioteca",
      "mi-musica": "Mi música",
      estudio: "Estudio",
      karaoke: "Karaoke"
    };

    if (collectionName) {
      collectionName.textContent = sectionNames[section];
    }


    // Mostrar solamente la pantalla seleccionada
    views.forEach((view, id) => {
      view.hidden = id !== section;
    });

    if (section === "biblioteca") {
      if (playlistContainer && libraryContent) {
        libraryContent.append(playlistContainer);
      }
    }

    if (section === "estudio") {
      if (studioContent) {
        if (visualizer) studioContent.append(visualizer);
        if (equalizer) studioContent.append(equalizer);
      }
    }

    // Resaltar la sección actual
    navigation
      .querySelectorAll<HTMLButtonElement>(
        "[data-sonora-section]"
      )
      .forEach((button) => {
        const active =
          button.dataset.sonoraSection === section;

        button.classList.toggle("active", active);

        if (active) {
          button.setAttribute("aria-current", "page");
        } else {
          button.removeAttribute("aria-current");
        }
      });

    // Cerrar el menú hamburguesa si estaba abierto
    const menuToggle = document.getElementById(
      "mobile-menu-toggle"
    );

    if (
      menuToggle?.getAttribute("aria-expanded") === "true"
    ) {
      menuToggle.click();
    }

    window.scrollTo({ top: 0, behavior: "instant" });
    document.dispatchEvent(
      new CustomEvent("sonora:section-change", { detail: { section } }),
    );
  }

  navigation.addEventListener("click", (event) => {
    const button = (
      event.target as HTMLElement
    ).closest<HTMLButtonElement>(
      "[data-sonora-section]"
    );

    if (!button) return;

    const section = button.dataset.sonoraSection;

    if (
      section === "inicio" ||
      section === "explorar" ||
      section === "biblioteca" ||
      section === "mi-musica" ||
      section === "estudio" ||
      section === "karaoke"
    ) {
      navigateTo(section);
    }
  });

  // Los accesos rápidos de Inicio también cambian de vista.
  document
    .querySelector(".discover-music")
    ?.addEventListener("click", (event) => {
      event.preventDefault();
      navigateTo("explorar");
    });

  document
    .querySelector(".discover-studio")
    ?.addEventListener("click", (event) => {
      event.preventDefault();
      navigateTo("estudio");
    });


document
  .querySelector(".discover-library")
  ?.addEventListener("click", (event) => {
    event.preventDefault();
    navigateTo("biblioteca");
  });



  // =========================================
  // SONORA 2.0 — Accesos de la barra lateral
  // =========================================

  const favoritesLink = document.getElementById(
    "sidebar-favorites-link"
  );

  const playlistsLink = document.getElementById(
    "sidebar-playlists-link"
  );

  // Acceso a Favoritos
  favoritesLink?.addEventListener("click", () => {
    navigateTo("biblioteca");
  });

  // Acceso a Mis playlists
  playlistsLink?.addEventListener("click", () => {
    navigateTo("biblioteca");

    const playlists = document.getElementById(
      "sonora-library-content"
    );

    playlists?.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  });

  // SONORA — Búsqueda desde las tarjetas de géneros
  const genreCards = document.querySelectorAll<HTMLButtonElement>(
    ".sonora-genre-card"
  );

  const searchInput = document.querySelector<HTMLInputElement>(
    "#sonora-search-input"
  );

  const searchButton = document.querySelector<HTMLButtonElement>(
    ".sonora-search-box button"
  );

  genreCards.forEach((card) => {
    card.addEventListener("click", () => {
      const genre = card.dataset.genre;

      if (!genre || !searchInput || !searchButton) return;

      searchInput.value = genre;
      searchButton.click();

      document.querySelector(".sonora-search-section")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
    });
  });


  // Comenzar siempre en Inicio.
  navigateTo("inicio");
}
