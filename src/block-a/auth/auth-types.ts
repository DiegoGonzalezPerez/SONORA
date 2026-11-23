import type { User, UserPreferences } from "../../shared/types";

export type AuthMode = "login" | "register";

export type UserProfile = User;
export type { UserPreferences };

export interface StoredAccount {
  profile: UserProfile;
  passwordHash: string;
  passwordSalt: string;
  iterations: number;
}

export interface AuthState {
  status: "guest" | "loading" | "authenticated";
  user: UserProfile | null;
  mode: AuthMode;
  error: string | null;
  success: string | null;
}
