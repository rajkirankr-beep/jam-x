# Jam X — Project State & Architecture Context

## Product Summary
Real-time collaborative Spotify queue web app. Host links Spotify Premium to generate an active 4-digit room code (`1000`–`9999`) + QR invite. Guests join without logging in, search tracks, suggest up to 2 songs, and upvote tracks ordered by `priority_score`.

## Database Schema (Already Migrated in Supabase)
- `rooms`: `id`, `code`, `host_id`, `host_access_token`, `host_refresh_token`, `token_expires_at`, `is_active`, `transition_lock_until`, `created_at`
- `participants`: `id`, `room_id`, `username`, `session_token`, `is_host`, `suggestions_count` (0..2), `created_at`
- `queue_items`: `id`, `room_id`, `added_by`, `spotify_track_id`, `artist_id`, `title`, `artist_name`, `album_art_url`, `duration_ms`, `status` (`queued`|`playing`|`played`), `upvote_count`, `duplicate_count`, `priority_score`, `created_at`
- `votes`: `id`, `queue_item_id`, `participant_id`, `created_at` (`unique(queue_item_id, participant_id)`)
- **DB Trigger:** `trg_votes_recalculate_score` auto-updates `upvote_count` and `priority_score = (upvote_count * 10) + (duplicate_count * 15) - streak_penalty` (12 if `artist_id` matches `status='playing'`).
- **Realtime Enabled:** `rooms`, `participants`, `queue_items`.

## Completed Files (Do Not Overwrite Unless Bugfixing)
- `src/types/database.ts` — `QueueStatus`, `PublicRoom`, `Participant`, `QueueItem`, `Vote`
- `src/lib/supabase/client.ts` — `getSupabaseBrowserClient()`
- `src/lib/supabase/admin.ts` — `getSupabaseAdminClient()`
- `src/lib/spotify.ts` — `exchangeCodeForTokens()`, `getValidRoomAccessToken(roomId)`, `spotifyFetch<T>(roomId, endpoint, init)`
- `src/app/api/auth/spotify/login/route.ts` — OAuth redirect + `jamx_oauth_state` cookie
- `src/app/api/auth/spotify/callback/route.ts` — Token exchange, room creation, redirects to `/room/[code]?session_token=...&participant_id=...`
- `src/app/api/rooms/join/route.ts` — `POST { code, username, sessionToken }` -> `{ roomCode, roomId, participant }`
- `src/app/api/rooms/[code]/search/route.ts` — `GET ?q=...` -> `{ tracks }`
- `src/app/api/rooms/[code]/queue/route.ts` — `POST { sessionToken, track }` -> `{ action: 'added'|'boosted', queueItemId }`
- `src/app/api/rooms/[code]/vote/route.ts` — `POST { sessionToken, queueItemId }` -> `{ voted: boolean }`
- `src/app/page.tsx` — Landing page
- `src/app/host/create/page.tsx` — Native GET form to `/api/auth/spotify/login`
- `src/app/lobby/page.tsx` — Guest 4-digit join page

## Remaining Empty Files to Implement
1. `src/app/api/rooms/[code]/sync/route.ts`
2. `src/app/room/[code]/page.tsx`
3. `src/components/NowPlayingCard.tsx`
4. `src/components/QueueList.tsx`
5. `src/components/SearchDrawer.tsx`
6. `src/components/QrModal.tsx`