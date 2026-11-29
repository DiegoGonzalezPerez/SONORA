import type { AuthState, UserPreferences, UserProfile } from "./auth-types";
import type { AuthAdapter } from "./web-crypto-auth";
import { EmailConfirmationRequiredError } from "./supabase-auth";

type AuthListener = (state: AuthState) => void;

export class AuthService {
  private state: AuthState = {
    status: "guest",
    user: null,
    mode: "login",
    error: null,
    success: null,
  };
  private readonly listeners = new Set<AuthListener>();

  constructor(private readonly adapter: AuthAdapter) {}

  getSnapshot(): AuthState {
    return {
      ...this.state,
      user: this.state.user ? { ...this.state.user, preferences: { ...this.state.user.preferences } } : null,
    };
  }

  subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  setMode(mode: AuthState["mode"]): void {
    this.update({ mode, error: null, success: null });
  }

  async restore(): Promise<void> {
    this.update({ status: "loading", error: null, success: null });
    try {
      const user = await this.adapter.restore();
      this.update({ status: user ? "authenticated" : "guest", user, error: null });
    } catch (error) {
      this.update({ status: "guest", error: messageFrom(error) });
    }
  }

  
async register(
  username: string,
  email: string,
  password: string
): Promise<UserProfile | null> {
  this.update({
    status: "loading",
    error: null,
    success: null,
  });

  await this.waitForFeedback();

  try {
    const user = await this.adapter.register(
      username,
      email,
      password
    );

    this.update({
      status: "authenticated",
      user,
      error: null,
      success: "Cuenta creada y sesión iniciada.",
    });

    return user;

  } catch (error) {
    if (error instanceof EmailConfirmationRequiredError) {
      this.update({
        status: "guest",
        user: null,
        mode: "register",
        error: null,
        success: error.message,
      });

      return null;
    }

    this.update({
      status: "guest",
      user: null,
      error: messageFrom(error),
      success: null,
    });

    return null;
  }
}


  async login(identity: string, password: string): Promise<UserProfile | null> {
    this.update({ status: "loading", error: null, success: null });
    await this.waitForFeedback();
    try {
      const user = await this.adapter.login(identity, password);
      this.update({ status: "authenticated", user, success: "Sesión iniciada." });
      return user;
    } catch (error) {
      this.update({ status: "guest", error: messageFrom(error) });
      return null;
    }
  }

  async loginDemo(): Promise<UserProfile | null> {
    this.update({ status: "loading", error: null, success: null });
    await this.waitForFeedback();
    try {
      const user = await this.adapter.seedDemoAccount();
      this.update({
        status: "authenticated",
        user,
        success: "Modo demo activado: preferencias y favoritos cargados.",
      });
      return user;
    } catch (error) {
      this.update({ status: "guest", error: messageFrom(error) });
      return null;
    }
  }

  async logout(): Promise<void> {
    await this.adapter.logout();
    this.update({ status: "guest", user: null, error: null, success: "Sesión cerrada." });
  }

  continueAsGuest(): void {
    this.adapter.setGuest();
    this.update({ status: "guest", user: null, mode: "login", error: null, success: "Modo invitado activo." });
  }

  async updatePreferences(preferences: UserPreferences): Promise<UserProfile | null> {
    if (!this.state.user) return null;
    try {
      const user = await this.adapter.updatePreferences(this.state.user.id, preferences);
      this.update({ user });
      return user;
    } catch (error) {
      this.update({ error: messageFrom(error) });
      return null;
    }
  }

  private update(patch: Partial<AuthState>): void {
    this.state = { ...this.state, ...patch };
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private waitForFeedback(): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, 250));
  }
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "No se pudo completar la operación.";
}
