import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { createIdentity, createInviteToken, createRoomId } from "@/lib/security";
import { getSupabaseAdmin } from "@/lib/supabase";
import { parseMinutes } from "@/lib/tasks";

/** Accepts either plain strings or `{ title, minutes }` objects. */
function parseRequests(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => {
      if (typeof item === "object" && item !== null) {
        const value = item as { title?: unknown; minutes?: unknown };
        return { title: String(value.title ?? "").trim(), minutes: parseMinutes(value.minutes) };
      }
      return { title: String(item ?? "").trim(), minutes: 10 };
    })
    .filter((item) => item.title);
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous";
    if (!(await checkRateLimit(`goal-create:${ip}`, 10, 300))) {
      return NextResponse.json({ error: "Too many goal creation requests." }, { status: 429 });
    }

    const body = await request.json();
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const creatorName = String(body.creatorName ?? "").trim();
    const requests = parseRequests(body.requests);
    const duration = Number(body.durationMinutes);
    const maxRequests = Number(process.env.NEXT_PUBLIC_MAX_REQUESTS ?? 12);

    if (!title || !description || !creatorName) {
      return NextResponse.json({ error: "Title, description, and display name are required." }, { status: 400 });
    }
    if (requests.length < 1 || requests.length > maxRequests) {
      return NextResponse.json({ error: `Add between 1 and ${maxRequests} requests.` }, { status: 400 });
    }
    if (!Number.isInteger(duration) || duration < 5 || duration > 480) {
      return NextResponse.json({ error: "Duration must be between 5 and 480 minutes." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const creatorIdentity = createIdentity();
    const goal = {
      room_id: createRoomId(),
      invite_token: createInviteToken(),
      title,
      description,
      demo_reward: String(body.demoReward ?? "No reward specified").trim(),
      duration_minutes: duration,
      conditions: String(body.conditions ?? "").trim() || null,
      discord_link: String(body.discordLink ?? "").trim() || null,
      creator_identity: creatorIdentity,
      creator_name: creatorName,
    };

    const { data, error } = await supabase.from("goals").insert(goal).select("id, invite_token, room_id").single();
    if (error) throw error;

    const { error: requestError } = await supabase.from("goal_requests").insert(
      requests.map((item, index) => ({ goal_id: data.id, title: item.title, duration_minutes: item.minutes, sort_order: index }))
    );
    if (requestError) throw requestError;

    return NextResponse.json({ ...data, creatorIdentity, creatorName }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "Could not create goal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
