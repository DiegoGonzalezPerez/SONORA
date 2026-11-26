import type { AuthState } from "../auth/auth-types";
import type { AuthService } from "../auth/auth-service";

export class AuthView {
  private readonly overlay = requiredElement("auth-overlay");
  private readonly loginTab = requiredElement("login-tab") as HTMLButtonElement;
  private readonly registerTab = requiredElement("register-tab") as HTMLButtonElement;
  private readonly loginPanel = requiredElement("login-panel");
  private readonly registerPanel = requiredElement("register-panel");
  private readonly profilePanel = requiredElement("profile-panel");
  private readonly authTabs = requiredElement("auth-tabs");
  private readonly loginForm = requiredElement("login-form") as HTMLFormElement;
  private readonly registerForm = requiredElement("register-form") as HTMLFormElement;
  private readonly loginSubmit = requiredElement("login-submit") as HTMLButtonElement;
  private readonly registerSubmit = requiredElement("register-submit") as HTMLButtonElement;
  private readonly loginMessage = requiredElement("login-message");
  private readonly registerMessage = requiredElement("register-message");
  private readonly unsubscribe: () => void;

  constructor(private readonly auth: AuthService) {
    this.unsubscribe = auth.subscribe((state) => this.render(state));
    this.bind();
  }

  open(): void {
    const state = this.auth.getSnapshot();
    this.overlay.hidden = false;
    document.body.classList.add("auth-open");
    if (state.user) {
      this.showProfile();
    } else {
      this.showMode(state.mode);
    }
  }

  close(): void {
    this.overlay.hidden = true;
    document.body.classList.remove("auth-open");
  }

  dispose(): void {
    this.unsubscribe();
  }

  private bind(): void {
    requiredElement("auth-button").addEventListener("click", () => this.open());
    requiredElement("auth-close").addEventListener("click", () => this.close());
    this.overlay.addEventListener("click", (event) => {
      if (event.target === this.overlay) this.close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !this.overlay.hidden) this.close();
    });
    this.loginTab.addEventListener("click", () => this.auth.setMode("login"));
    this.registerTab.addEventListener("click", () => this.auth.setMode("register"));

    this.loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!this.validateLogin()) return;
      const identity = (requiredElement("login-identity") as HTMLInputElement).value;
      const password = (requiredElement("login-password") as HTMLInputElement).value;
      void this.auth.login(identity, password);
    });
    this.registerForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!this.validateRegister()) return;
      const username = (requiredElement("register-username") as HTMLInputElement).value;
      const email = (requiredElement("register-email") as HTMLInputElement).value;
      const password = (requiredElement("register-password") as HTMLInputElement).value;
      void this.auth.register(username, email, password);
    });

    requiredElement("guest-login").addEventListener("click", () => {
      this.auth.continueAsGuest();
      this.close();
    });
    requiredElement("logout-button").addEventListener("click", () => void this.auth.logout());

    document.querySelectorAll<HTMLButtonElement>("[data-toggle-password]").forEach((button) => {
      button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.togglePassword ?? "") as HTMLInputElement | null;
        if (!input) return;
        input.type = input.type === "password" ? "text" : "password";
        button.textContent = input.type === "password" ? "Mostrar" : "Ocultar";
        button.setAttribute("aria-label", input.type === "password" ? "Mostrar contraseña" : "Ocultar contraseña");
      });
    });

    (requiredElement("login-identity") as HTMLInputElement).addEventListener("input", () => this.validateLoginField("login-identity"));
    (requiredElement("login-password") as HTMLInputElement).addEventListener("input", () => this.validateLoginField("login-password"));
    (requiredElement("register-username") as HTMLInputElement).addEventListener("input", () => this.validateRegisterField("register-username"));
    (requiredElement("register-email") as HTMLInputElement).addEventListener("input", () => this.validateRegisterField("register-email"));
    (requiredElement("register-password") as HTMLInputElement).addEventListener("input", () => {
      this.validateRegisterField("register-password");
      this.renderPasswordStrength();
    });
    (requiredElement("register-confirm") as HTMLInputElement).addEventListener("input", () => this.validateRegisterField("register-confirm"));
  }

  private showMode(mode: "login" | "register"): void {
    this.authTabs.hidden = false;
    const isLogin = mode === "login";
    this.loginPanel.hidden = !isLogin;
    this.registerPanel.hidden = isLogin;
    this.profilePanel.hidden = true;
    this.loginTab.classList.toggle("active", isLogin);
    this.registerTab.classList.toggle("active", !isLogin);
    this.loginTab.setAttribute("aria-selected", String(isLogin));
    this.registerTab.setAttribute("aria-selected", String(!isLogin));
  }

  private showProfile(): void {
    this.authTabs.hidden = true;
    this.loginPanel.hidden = true;
    this.registerPanel.hidden = true;
    this.profilePanel.hidden = false;
  }

  private render(state: AuthState): void {
    const buttonLabel = requiredElement("auth-button-label");
    const avatar = requiredElement("auth-avatar");
    buttonLabel.textContent = state.user ? state.user.username : state.status === "guest" ? "Iniciar sesión" : "Cargando...";
    avatar.textContent = state.user ? state.user.username.charAt(0).toUpperCase() : "I";

    this.loginSubmit.disabled = state.status === "loading";
    this.registerSubmit.disabled = state.status === "loading";
    this.loginSubmit.textContent = state.status === "loading" && state.mode === "login" ? "Iniciando…" : "Iniciar sesión";
    this.registerSubmit.textContent = state.status === "loading" && state.mode === "register" ? "Creando cuenta…" : "Crear cuenta";

    this.loginMessage.textContent = state.error ?? state.success ?? "";
    this.loginMessage.className = `auth-message${state.error ? " error" : state.success ? " success" : ""}`;
    this.registerMessage.textContent = state.error ?? state.success ?? "";
    this.registerMessage.className = `auth-message${state.error ? " error" : state.success ? " success" : ""}`;

    if (state.user) {
      this.showProfile();
      requiredElement("profile-avatar").textContent = state.user.username.charAt(0).toUpperCase();
      requiredElement("profile-name").textContent = state.user.username;
      requiredElement("profile-email").textContent = state.user.email;
      requiredElement("profile-volume").textContent = `${Math.round(state.user.preferences.volume * 100)}%`;
      requiredElement("profile-favorites").textContent = String(state.user.preferences.favoriteIds.length);
      requiredElement("profile-last-media").textContent = state.user.preferences.lastMediaId ?? "Sin reproducir";
      if (state.success) window.setTimeout(() => this.close(), 650);
    } else {
      this.showMode(state.mode);
    }
  }

  private validateLogin(): boolean {
    return this.validateLoginField("login-identity") && this.validateLoginField("login-password");
  }

  private validateLoginField(id: string): boolean {
    const input = requiredElement(id) as HTMLInputElement;
    let message = "";
    if (id === "login-identity") {
  if (!input.value.trim()) {
    message = "Introduce tu correo electrónico.";
  } else if (!input.validity.valid) {
    message = "Introduce un correo electrónico válido.";
  }
}
    if (id === "login-password" && input.value.length === 0) message = "Introduce tu contraseña.";
    this.setFieldError(id, message);
    return message.length === 0;
  }

  private validateRegister(): boolean {
    return [
      this.validateRegisterField("register-username"),
      this.validateRegisterField("register-email"),
      this.validateRegisterField("register-password"),
      this.validateRegisterField("register-confirm"),
    ].every(Boolean);
  }

  private validateRegisterField(id: string): boolean {
    const input = requiredElement(id) as HTMLInputElement;
    const value = input.value.trim();
    let message = "";
    if (id === "register-username" && !/^[a-zA-Z0-9_-]{3,20}$/.test(value)) {
      message = "Usa entre 3 y 20 caracteres válidos.";
    }
    if (id === "register-email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      message = "Introduce un email válido.";
    }
    if (id === "register-password") {
      if (value.length < 8) message = "La contraseña debe tener al menos 8 caracteres.";
      else if (!/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/[0-9]/.test(value)) {
        message = "Debe incluir mayúscula, minúscula y número.";
      }
    }
    if (id === "register-confirm") {
      const password = (requiredElement("register-password") as HTMLInputElement).value;
      if (value !== password) message = "Las contraseñas no coinciden.";
    }
    this.setFieldError(id, message);
    return message.length === 0;
  }

  private setFieldError(id: string, message: string): void {
    const input = requiredElement(id);
    const error = document.querySelector<HTMLElement>(`[data-error-for="${id}"]`);
    input.classList.toggle("invalid", Boolean(message));
    input.setAttribute("aria-invalid", String(Boolean(message)));
    if (error) error.textContent = message;
  }

  private renderPasswordStrength(): void {
    const password = (requiredElement("register-password") as HTMLInputElement).value;
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password) && password.length >= 12) score += 1;
    const strength = requiredElement("password-strength");
    Array.from(strength.children).forEach((child, index) => {
      child.classList.toggle("active", index < score);
    });
  }
}

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`No se encontró el elemento requerido #${id}.`);
  return element;
}
