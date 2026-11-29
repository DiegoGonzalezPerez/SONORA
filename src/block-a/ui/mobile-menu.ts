
export function setupMobileMenu(): void {
  const sidebar = document.getElementById("sidebar");
  const button = document.getElementById("mobile-menu-toggle");
  const content = document.getElementById("mobile-menu-content");

  if (!sidebar || !button || !content) return;

  const closeMenu = (): void => {
    sidebar.classList.remove("menu-open");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Abrir menú de biblioteca");
  };

  button.addEventListener("click", () => {
    const isOpen = sidebar.classList.toggle("menu-open");

    button.setAttribute("aria-expanded", String(isOpen));
    button.setAttribute(
      "aria-label",
      isOpen ? "Cerrar menú de biblioteca" : "Abrir menú de biblioteca"
    );
  });

  content.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;

    if (
      target.closest("[data-playlist-id]") ||
      target.closest(".playlist-name")
    ) {
      closeMenu();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 720) {
      closeMenu();
    }
  });
}
