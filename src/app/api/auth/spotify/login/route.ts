import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

const SPOTIFY_SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
].join(' ');

export async function GET(request: NextRequest) {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    return NextResponse.json(
      { error: 'Spotify environment variables are not configured' },
      { status: 500 }
    );
  }

  const hostName = request.nextUrl.searchParams.get('hostName')?.trim().slice(0, 30) || 'Host';
  const csrfToken = crypto.randomBytes(16).toString('hex');
  const statePayload = Buffer.from(JSON.stringify({ csrf: csrfToken, hostName })).toString('base64url');

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: SPOTIFY_SCOPES,
    state: statePayload,
    show_dialog: 'true',
  });

  const response = NextResponse.redirect(
    `https://accounts.spotify.com/authorize?${params.toString()}`
  );

  response.cookies.set('jamx_oauth_state', csrfToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 600, // 10 minutes
  });

  return response;
}