# Jam X — Agent Execution Rules

## Stack & Environment
- Next.js 15+ (App Router, `src/` directory, TypeScript, Tailwind CSS)
- Supabase (`@supabase/supabase-js`, PostgreSQL + Realtime)
- Icons: `lucide-react` | QR Codes: `qrcode.react`
- Local OAuth origin: `http://127.0.0.1:3000` (never mix `localhost` and `127.0.0.1`)

## Hard Architectural Constraints
1. **Token Isolation:** Never expose `SUPABASE_SERVICE_ROLE_KEY`, `host_access_token`, or `host_refresh_token` to client components. All DB mutations and Spotify Web API calls run exclusively inside `src/app/api/**` using `getSupabaseAdminClient()`.
2. **Client Supabase Usage:** `'use client'` files may only import `getSupabaseBrowserClient()` for `SELECT` queries and Realtime subscriptions (`rooms`, `participants`, `queue_items`).
3. **Spotify 2026 API Limits:** Search endpoint (`GET /v1/search`) must use `limit=10` max, server-side 60s cache, and `429 Retry-After` passthrough.
4. **Guest Rules:** Guests authenticate via `localStorage` (`jamx_token_[code]`, `jamx_participant_[code]`), are capped at `suggestions_count <= 2` (hosts bypass), and toggle upvotes via `POST /api/rooms/[code]/vote`.
5. **Atomic Playback Handoff:** `POST /api/rooms/[code]/sync` must claim `rooms.transition_lock_until` (`now() + 10s`) before calling `POST /v1/me/player/queue` so concurrent polling clients never double-queue the next track.

## Aesthetic & UI Spec
- Mobile-first dark bento UI: `#101214` page background, `#171A1D` surface cards, `border-zinc-800`, `#E2FF32` electric lime primary accent, `font-mono` for codes/badges/timers.
- No gradients, no glass blur bloat, no filler text.

## Token-Efficiency Protocol
- Read `CONTEXT.md` first; do NOT scan `node_modules`, `.next`, or re-read already-complete files unless fixing a type error.
- Only edit empty/incomplete files listed in `CONTEXT.md`.
- Run `npx tsc --noEmit` once after writing all files to verify zero TypeScript errors.