import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { ensureCurrentTaskStarted, findCurrentTask, TASK_COLUMNS, type TaskRow } from "@/lib/tasks";

export async function GET(request: NextRequest, { params }: { params: Promise<{ roomId: string }> }) {
  try {
    const { roomId } = await params;
    const identity = request.headers.get("x-anonymous-id") ?? "";
    if (!identity) return NextResponse.json({ error: "Identity required." }, { status: 401 });

    const supabase = getSupabaseAdmin();
    const { data: goal, error } = await supabase
      .from("goals")
      .select("id, room_id, title, description, demo_reward, duration_minutes, extended_minutes, status, creator_identity, creator_name, partner_identity, partner_name, started_at, completed_at, discord_link")
      .eq("room_id", roomId)
      .maybeSingle();
    if (error) throw error;
    if (!goal) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const role = identity === goal.creator_identity ? "CREATOR" : identity === goal.partner_identity ? "PARTNER" : null;
    if (!role) return NextResponse.json({ error: "You do not have access to this room." }, { status: 403 });

    const { data: rows, error: requestError } = await supabase
      .from("goal_requests")
      .select(TASK_COLUMNS)
      .eq("goal_id", goal.id)
      .order("sort_order", { ascending: true });
    if (requestError) throw requestError;

    const requests: TaskRow[] = goal.status === "ACTIVE"
      ? await ensureCurrentTaskStarted(supabase, (rows ?? []) as TaskRow[], goal.started_at)
      : ((rows ?? []) as TaskRow[]);
    const current = findCurrentTask(requests);

    return NextResponse.json({
      serverNow: new Date().toISOString(),
      goal: {
        id: goal.id,
        title: goal.title,
        description: goal.description,
        demoReward: goal.demo_reward,
        durationMinutes: goal.duration_minutes + goal.extended_minutes,
        extendedMinutes: goal.extended_minutes,
        status: goal.status,
        creatorName: goal.creator_name,
        partnerName: goal.partner_name,
        startedAt: goal.started_at,
        completedAt: goal.completed_at,
        discordUrl: goal.discord_link || process.env.DISCORD_INVITATION_URL || null,
      },
      role,
      currentRequestId: current?.id ?? null,
      requests,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load room.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
