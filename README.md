# cam2

cam2 is a premium MVP platform for private, goal-based live video sessions between two users.

## Phase 1

- Next.js App Router foundation
- Responsive premium dark landing page
- Visual live-session preview
- Environment template for Supabase, LiveKit, Discord, and platform settings

## Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment

Copy `.env.example` to `.env.local`, then configure:

- Supabase project URL and service-role key
- LiveKit API key, secret, and websocket URL
- Discord invitation URL
- Default session duration and maximum requests

Run `supabase/schema.sql` in the Supabase SQL editor. Never place `SUPABASE_SERVICE_ROLE_KEY` or `LIVEKIT_API_SECRET` in a `NEXT_PUBLIC_*` variable.

## Current implementation

- Anonymous display-name identity
- Server-side goal and invitation APIs
- Supabase PostgreSQL goal/request storage
- Secure room and invite validation
- LiveKit access-token API
- Role-aware request status transitions
- Supabase broadcast updates with polling fallback
- Goal completion and Discord handoff

This demo does not process real payments or payouts.
