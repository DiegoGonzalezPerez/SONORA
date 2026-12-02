import type { StoredAccount, UserPreferences, UserProfile } from "./auth-types";

export interface AuthAdapter {
  register(username: string, email: string, password: string): Promise<UserProfile>;
  login(identity: string, password: string): Promise<UserProfile>;
  logout(): Promise<void>;
  restore(): Promise<UserProfile | null>;
  updatePreferences(userId: string, preferences: UserPreferences): Promise<UserProfile>;
  seedDemoAccount(): Promise<UserProfile>;
  setGuest(): void;
  accountExists(identity: string): boolean;
}

export class WebCryptoAuthAdapter implements AuthAdapter {
  private readonly accountsKey = "sonora.accounts.v1";
  private readonly sessionKey = "sonora.session.v1";
  private readonly iterations = 210_000;

  async register(username: string, email: string, password: string): Promise<UserProfile> {
    const normalizedUsername = username.trim().toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();
    if (this.accountExists(normalizedEmail) || this.accountExists(normalizedUsername)) {
      throw new Error("Ya existe una cuenta con ese usuario o email.");
    }

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const passwordHash = await this.derivePassword(password, salt);
    const profile: UserProfile = {
      id: crypto.randomUUID(),
      username: username.trim(),
      email: normalizedEmail,
      createdAt: new Date().toISOString(),
      preferences: {
        volume: 0.72,
        muted: false,
        mutePreferenceExplicit: false,
        repeatMode: "off",
        shuffle: false,
        lastMediaId: null,
        favoriteIds: [],
      },
    };
    const account: StoredAccount = {
      profile,
      passwordHash,
      passwordSalt: this.encode(salt),
      iterations: this.iterations,
    };
    const accounts = this.readAccounts();
    accounts.push(account);
    localStorage.setItem(this.accountsKey, JSON.stringify(accounts));
    localStorage.setItem(this.sessionKey, profile.id);
    return profile;
  }

  async login(identity: string, password: string): Promise<UserProfile> {
    const normalizedIdentity = identity.trim().toLowerCase();
    const account = this.readAccounts().find((entry) =>
      entry.profile.email === normalizedIdentity
      || entry.profile.username.toLowerCase() === normalizedIdentity,
    );
    if (!account) throw new Error("Credenciales inválidas.");

    const salt = this.decode(account.passwordSalt);
    const passwordHash = await this.derivePassword(password, salt, account.iterations);
    if (!this.timingSafeEqual(passwordHash, account.passwordHash)) {
      throw new Error("Credenciales inválidas.");
    }

    localStorage.setItem(this.sessionKey, account.profile.id);
    return account.profile;
  }

  async restore(): Promise<UserProfile | null> {
    const userId = localStorage.getItem(this.sessionKey);
    if (!userId) return null;
    return this.readAccounts().find((entry) => entry.profile.id === userId)?.profile ?? null;
  }

  async logout(): Promise<void> {
    localStorage.removeItem(this.sessionKey);
  }

  async updatePreferences(userId: string, preferences: UserPreferences): Promise<UserProfile> {
    const accounts = this.readAccounts();
    const accountIndex = accounts.findIndex((entry) => entry.profile.id === userId);
    if (accountIndex < 0) throw new Error("La sesión del usuario ya no existe.");
    const profile: UserProfile = {
      ...accounts[accountIndex].profile,
      preferences: { ...preferences, favoriteIds: [...preferences.favoriteIds] },
    };
    accounts[accountIndex] = { ...accounts[accountIndex], profile };
    localStorage.setItem(this.accountsKey, JSON.stringify(accounts));
    return profile;
  }

  async seedDemoAccount(): Promise<UserProfile> {
    if (!this.accountExists("demo@sonora.local")) {
      await this.register("demo", "demo@sonora.local", "Demo123!");
    }
    const profile = await this.login("demo@sonora.local", "Demo123!");
    const updated = await this.updatePreferences(profile.id, {
      volume: 0.68,
      muted: false,
      mutePreferenceExplicit: false,
      repeatMode: "all",
      shuffle: false,
      lastMediaId: "noche-electrica",
      favoriteIds: ["noche-electrica", "ondas-de-papel"],
    });
    localStorage.setItem(this.sessionKey, updated.id);
    return updated;
  }

  setGuest(): void {
    localStorage.removeItem(this.sessionKey);
  }

  accountExists(identity: string): boolean {
    const normalized = identity.trim().toLowerCase();
    return this.readAccounts().some((entry) =>
      entry.profile.email.toLowerCase() === normalized
      || entry.profile.username.toLowerCase() === normalized,
    );
  }

  private readAccounts(): StoredAccount[] {
    try {
      const value = JSON.parse(localStorage.getItem(this.accountsKey) ?? "[]");
      return Array.isArray(value) ? value as StoredAccount[] : [];
    } catch {
      return [];
    }
  }

  private async derivePassword(password: string, salt: Uint8Array, iterations = this.iterations): Promise<string> {
    if (!globalThis.crypto?.subtle) {
      throw new Error("Este navegador no admite Web Crypto. Usa Chrome, Edge o Firefox actualizado.");
    }
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
      keyMaterial,
      256,
    );
    return this.encode(new Uint8Array(bits));
  }

  private encode(bytes: Uint8Array): string {
    let binary = "";
    bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
    return btoa(binary);
  }

  private decode(value: string): Uint8Array {
    const binary = atob(value);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  private timingSafeEqual(left: string, right: string): boolean {
    if (left.length !== right.length) return false;
    let difference = 0;
    for (let index = 0; index < left.length; index += 1) {
      difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
    }
    return difference === 0;
  }
}
