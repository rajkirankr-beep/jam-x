export type QueueStatus = 'queued' | 'playing' | 'played';

export interface PublicRoom {
  id: string;
  code: string;
  host_id: string;
  is_active: boolean;
  created_at: string;
}

export interface Participant {
  id: string;
  room_id: string;
  username: string;
  session_token: string;
  is_host: boolean;
  suggestions_count: number;
  created_at: string;
}

export interface QueueItem {
  id: string;
  room_id: string;
  added_by: string | null;
  spotify_track_id: string;
  artist_id: string;
  title: string;
  artist_name: string;
  album_art_url: string | null;
  duration_ms: number;
  status: QueueStatus;
  upvote_count: number;
  duplicate_count: number;
  priority_score: number;
  created_at: string;
}

export interface Vote {
  id: string;
  queue_item_id: string;
  participant_id: string;
  created_at: string;
}