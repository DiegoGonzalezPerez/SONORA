
import { getSupabaseClient } from "../auth/supabase-client";

export interface UserPlaylist {
  id: string;
  user_id: string;
  name: string;
  description: string;
  item_ids: string[];
  created_at: string;
}

export class PlaylistService {

  async getPlaylists(): Promise<UserPlaylist[]> {
    const { data, error } = await getSupabaseClient()
      .from("playlists")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    return (data ?? []) as UserPlaylist[];
  }

  async createPlaylist(
    name: string,
    description = ""
  ): Promise<UserPlaylist> {

    const { data: userData, error: userError } =
      await getSupabaseClient().auth.getUser();

    if (userError || !userData.user) {
      throw new Error("Debes iniciar sesión.");
    }

    const { data, error } = await getSupabaseClient()
      .from("playlists")
      .insert({
        user_id: userData.user.id,
        name: name.trim(),
        description: description.trim(),
        item_ids: [],
      })
      .select()
      .single();

    if (error) throw new Error(error.message);

    return data as UserPlaylist;
  }

  async updatePlaylist(
    id: string,
    changes: {
      name?: string;
      description?: string;
      item_ids?: string[];
    }
  ): Promise<UserPlaylist> {

    const { data, error } = await getSupabaseClient()
      .from("playlists")
      .update(changes)
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    return data as UserPlaylist;
  }

  async deletePlaylist(id: string): Promise<void> {
    const { error } = await getSupabaseClient()
      .from("playlists")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);
  }
}
