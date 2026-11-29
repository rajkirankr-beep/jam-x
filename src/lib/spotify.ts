import 'server-only';
import { getSupabaseAdminClient } from './supabase/admin';

const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
  expires_in: number;
  refresh_token?: string;
}

function getBasicAuthHeader(): string {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET');
  }

  return Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
}

export async function exchangeCodeForTokens(code: string): Promise<SpotifyTokenResponse> {
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;
  if (!redirectUri) {
    throw new Error('Missing SPOTIFY_REDIRECT_URI');
  }

  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${getBasicAuthHeader()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Spotify token exchange failed (${response.status}): ${errorText}`);
  }

  return response.json();
}

export async function getValidRoomAccessToken(roomId: string): Promise<string> {
  const supabase = getSupabaseAdminClient();

  const { data: room, error } = await supabase
    .from('rooms')
    .select('host_access_token, host_refresh_token, token_expires_at')
    .eq('id', roomId)
    .single();

  if (error || !room) {
    throw new Error('Room not found when resolving Spotify access token');
  }

  // Refresh if token expires within the next 60 seconds
  const expiresAt = new Date(room.token_expires_at).getTime();
  if (Date.now() < expiresAt - 60_000) {
    return room.host_access_token;
  }

  const refreshResponse = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${getBasicAuthHeader()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: room.host_refresh_token,
    }),
    cache: 'no-store',
  });

  if (!refreshResponse.ok) {
    const errText = await refreshResponse.text();
    throw new Error(`Spotify token refresh failed (${refreshResponse.status}): ${errText}`);
  }

  const refreshed: SpotifyTokenResponse = await refreshResponse.json();
  const nextExpiresAt = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();

  await supabase
    .from('rooms')
    .update({
      host_access_token: refreshed.access_token,
      host_refresh_token: refreshed.refresh_token ?? room.host_refresh_token,
      token_expires_at: nextExpiresAt,
    })
    .eq('id', roomId);

  return refreshed.access_token;
}

export async function spotifyFetch<T>(
  roomId: string,
  endpoint: string,
  init?: RequestInit
): Promise<{ status: number; data: T | null; retryAfter?: number }> {
  const accessToken = await getValidRoomAccessToken(roomId);

  const response = await fetch(`${SPOTIFY_API_BASE}${endpoint}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });

  if (response.status === 429) {
    const retryHeader = response.headers.get('Retry-After');
    return {
      status: 429,
      data: null,
      retryAfter: retryHeader ? parseInt(retryHeader, 10) : 5,
    };
  }

  if (response.status === 204) {
    return { status: 204, data: null };
  }

  if (!response.ok) {
    return { status: response.status, data: null };
  }

  const data = (await response.json()) as T;
  return { status: response.status, data };
}