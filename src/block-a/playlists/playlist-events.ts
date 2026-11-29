
export const PLAYLIST_ADD_TRACK_EVENT =
  "sonora:playlist-add-track";

export interface PlaylistAddTrackDetail {
  trackId: string;
}

export function requestAddTrackToPlaylist(
  trackId: string
): void {
  window.dispatchEvent(
    new CustomEvent<PlaylistAddTrackDetail>(
      PLAYLIST_ADD_TRACK_EVENT,
      {
        detail: { trackId },
      }
    )
  );
}


export const PLAYLIST_OPEN_EVENT = "sonora:playlist-open";

export interface PlaylistOpenDetail {
  id: string;
  name: string;
  description: string;
  itemIds: string[];
}

export function requestOpenPlaylist(
  playlist: PlaylistOpenDetail
): void {
  window.dispatchEvent(
    new CustomEvent<PlaylistOpenDetail>(
      PLAYLIST_OPEN_EVENT,
      {
        detail: playlist,
      }
    )
  );
}


export const PLAYLIST_REMOVE_TRACK_EVENT =
  "sonora:playlist-remove-track";

export interface PlaylistRemoveTrackDetail {
  trackId: string;
}

export function requestRemoveTrackFromPlaylist(
  trackId: string
): void {
  window.dispatchEvent(
    new CustomEvent<PlaylistRemoveTrackDetail>(
      PLAYLIST_REMOVE_TRACK_EVENT,
      {
        detail: { trackId },
      }
    )
  );
}

