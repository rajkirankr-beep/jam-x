import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const supabase = getSupabaseAdminClient();

  let body: { sessionToken?: string; queueItemId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const { sessionToken, queueItemId } = body;

  if (!sessionToken || !queueItemId) {
    return NextResponse.json(
      { error: 'sessionToken and queueItemId are required.' },
      { status: 400 }
    );
  }

  // Verify participant
  const { data: participant } = await supabase
    .from('participants')
    .select('id, room_id')
    .eq('session_token', sessionToken)
    .maybeSingle();

  if (!participant) {
    return NextResponse.json({ error: 'Invalid session.' }, { status: 401 });
  }

  // Verify queue item belongs to the same room
  const { data: room } = await supabase
    .from('rooms')
    .select('id')
    .eq('code', code)
    .eq('id', participant.room_id)
    .eq('is_active', true)
    .maybeSingle();

  if (!room) {
    return NextResponse.json({ error: 'Room not found.' }, { status: 404 });
  }

  const { data: queueItem } = await supabase
    .from('queue_items')
    .select('id')
    .eq('id', queueItemId)
    .eq('room_id', room.id)
    .maybeSingle();

  if (!queueItem) {
    return NextResponse.json({ error: 'Queue item not found.' }, { status: 404 });
  }

  // Check existing vote
  const { data: existingVote } = await supabase
    .from('votes')
    .select('id')
    .eq('queue_item_id', queueItemId)
    .eq('participant_id', participant.id)
    .maybeSingle();

  if (existingVote) {
    // Toggle off: delete vote
    await supabase.from('votes').delete().eq('id', existingVote.id);
    return NextResponse.json({ voted: false });
  }

  // Toggle on: insert vote (DB trigger recalculates priority_score)
  const { error: voteError } = await supabase.from('votes').insert({
    queue_item_id: queueItemId,
    participant_id: participant.id,
  });

  if (voteError) {
    return NextResponse.json({ error: 'Could not cast vote.' }, { status: 500 });
  }

  return NextResponse.json({ voted: true });
}
