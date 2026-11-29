import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const code = String(body.code || '').trim();
    const username = String(body.username || '').trim().slice(0, 30);
    const existingToken = body.sessionToken ? String(body.sessionToken).trim() : null;

    if (!/^\d{4}$/.test(code)) {
      return NextResponse.json({ error: 'Enter a valid 4-digit room code.' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();

    // 1. Find active room
    const { data: room, error: roomError } = await supabase
      .from('rooms')
      .select('id, code, is_active')
      .eq('code', code)
      .eq('is_active', true)
      .maybeSingle();

    if (roomError || !room) {
      return NextResponse.json({ error: 'Room not found or has already ended.' }, { status: 404 });
    }

    // 2. Check if returning participant in the same browser session
    if (existingToken) {
      const { data: existingParticipant } = await supabase
        .from('participants')
        .select('id, username, session_token, is_host, suggestions_count')
        .eq('room_id', room.id)
        .eq('session_token', existingToken)
        .maybeSingle();

      if (existingParticipant) {
        return NextResponse.json({
          roomCode: room.code,
          roomId: room.id,
          participant: existingParticipant,
        });
      }
    }

    // 3. Require username for new guest join
    if (!username || username.length < 2) {
      return NextResponse.json({ error: 'Enter a display name (2–30 characters).' }, { status: 400 });
    }

    const sessionToken = crypto.randomBytes(24).toString('hex');

    const { data: participant, error: insertError } = await supabase
      .from('participants')
      .insert({
        room_id: room.id,
        username,
        session_token: sessionToken,
        is_host: false,
      })
      .select('id, username, session_token, is_host, suggestions_count')
      .single();

    if (insertError || !participant) {
      return NextResponse.json({ error: 'Could not join room. Try again.' }, { status: 500 });
    }

    return NextResponse.json({
      roomCode: room.code,
      roomId: room.id,
      participant,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}