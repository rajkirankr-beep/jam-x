import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { exchangeCodeForTokens } from '@/lib/spotify';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

async function generateUniqueRoomCode(): Promise<string> {
  const supabase = getSupabaseAdminClient();

  for (let attempt = 0; attempt < 15; attempt++) {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    const { data } = await supabase
      .from('rooms')
      .select('id')
      .eq('code', code)
      .eq('is_active', true)
      .maybeSingle();

    if (!data) return code;
  }

  throw new Error('Unable to allocate a unique 4-digit room code');
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  const rawOrigin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const baseUrl = rawOrigin.replace('://localhost:', '://127.0.0.1:');

  if (error || !code || !state) {
    return NextResponse.redirect(`${baseUrl}/host/create?error=spotify_auth_cancelled`);
  }

  let parsedState: { csrf: string; hostName: string };
  try {
    parsedState = JSON.parse(Buffer.from(state, 'base64url').toString('utf-8'));
  } catch {
    return NextResponse.redirect(`${baseUrl}/host/create?error=invalid_state`);
  }

  const storedCsrf = request.cookies.get('jamx_oauth_state')?.value;
  if (!storedCsrf || storedCsrf !== parsedState.csrf) {
    return NextResponse.redirect(`${baseUrl}/host/create?error=csrf_mismatch`);
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    if (!tokens.refresh_token) {
      throw new Error('Spotify did not return a refresh_token');
    }

    const supabase = getSupabaseAdminClient();
    const roomCode = await generateUniqueRoomCode();
    const hostId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(24).toString('hex');
    const tokenExpiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    // 1. Create active room
    const { data: room, error: roomError } = await supabase
      .from('rooms')
      .insert({
        code: roomCode,
        host_id: hostId,
        host_access_token: tokens.access_token,
        host_refresh_token: tokens.refresh_token,
        token_expires_at: tokenExpiresAt,
        is_active: true,
      })
      .select('id, code')
      .single();

    if (roomError || !room) {
      throw new Error(roomError?.message || 'Failed to insert room');
    }

    // 2. Register host as first participant
    const { data: participant, error: participantError } = await supabase
      .from('participants')
      .insert({
        room_id: room.id,
        username: parsedState.hostName || 'Host',
        session_token: sessionToken,
        is_host: true,
      })
      .select('id')
      .single();

    if (participantError || !participant) {
      throw new Error(participantError?.message || 'Failed to insert host participant');
    }

    // 3. Redirect to room with one-time bootstrap query params for localStorage hydration
    const redirectUrl = new URL(`${baseUrl}/room/${room.code}`);
    redirectUrl.searchParams.set('session_token', sessionToken);
    redirectUrl.searchParams.set('participant_id', participant.id);

    const response = NextResponse.redirect(redirectUrl);
    response.cookies.delete('jamx_oauth_state');
    return response;
  } catch (err) {
    console.error('Spotify callback error:', err);
    return NextResponse.redirect(`${baseUrl}/host/create?error=room_creation_failed`);
  }
}