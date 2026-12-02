
import type { User as SupabaseUser } from "@supabase/supabase-js";
import type { UserPreferences, UserProfile } from "./auth-types";
import type { AuthAdapter } from "./web-crypto-auth";
import { getSupabaseClient } from "./supabase-client";

const defaultPreferences = (): UserPreferences => ({
  volume: 0.72,
  muted: false,
  mutePreferenceExplicit: false,
  repeatMode: "off",
  shuffle: false,
  lastMediaId: null,
  favoriteIds: [],
});

function toProfile(user: SupabaseUser): UserProfile {
  return {
    id: user.id,
    username:
      user.user_metadata?.username ??
      user.email?.split("@")[0] ??
      "Usuario",
    email: user.email ?? "",
    createdAt: user.created_at,
    preferences: {
      ...defaultPreferences(),
      ...(user.user_metadata?.preferences ?? {}),
    },
  };
}

export class SupabaseAuthAdapter implements AuthAdapter {

  async register(
    username: string,
    email: string,
    password: string
  ): Promise<UserProfile> {

    const { data, error } = await getSupabaseClient().auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { username: username.trim() },
      },
    });

    if (error) throw new Error(error.message);

    if (!data.user) {
      throw new Error("No se pudo crear la cuenta.");
    }

    if (!data.session) {
      throw new EmailConfirmationRequiredError();
    }

    return toProfile(data.user);
  }

  async login(
    identity: string,
    password: string
  ): Promise<UserProfile> {

    const { data, error } =
      await getSupabaseClient().auth.signInWithPassword({
        email: identity.trim().toLowerCase(),
        password,
      });

    if (error) throw new Error(error.message);

    return toProfile(data.user);
  }

  async restore(): Promise<UserProfile | null> {
    const { data, error } = await getSupabaseClient().auth.getUser();

    if (error || !data.user) return null;

    return toProfile(data.user);
  }

  async logout(): Promise<void> {
    const { error } = await getSupabaseClient().auth.signOut({
      scope: "local",
    });

    if (error) throw new Error(error.message);
  }

  async updatePreferences(
    userId: string,
    preferences: UserPreferences
  ): Promise<UserProfile> {

    const { data: current, error: currentError } =
      await getSupabaseClient().auth.getUser();

    if (currentError || !current.user ||
        current.user.id !== userId) {
      throw new Error("Usuario no autenticado.");
    }

    const { data, error } = await getSupabaseClient().auth.updateUser({
      data: { preferences },
    });

    if (error) throw new Error(error.message);
    if (!data.user) throw new Error("No se pudieron guardar las preferencias.");

    return toProfile(data.user);
  }

  async seedDemoAccount(): Promise<UserProfile> {
    throw new Error(
      "El modo demo automático no está disponible con Supabase."
    );
  }

  setGuest(): void {
    void this.logout().catch(console.error);
  }

  accountExists(_identity: string): boolean {
    // Supabase no permite comprobar públicamente
    // qué correos están registrados.
    return false;
  }
}


export class EmailConfirmationRequiredError extends Error {
  constructor() {
    super("Cuenta creada. Revisa tu correo para confirmar el registro.");
    this.name = "EmailConfirmationRequiredError";
  }
}

