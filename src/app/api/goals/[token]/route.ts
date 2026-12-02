import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    if (!token || token.length < 32) {
      return NextResponse.json({ error: "Invalid invitation." }, { status: 404 });
    }

    const supabase = getSupabaseAdmin();
    const { data: goal, error } = await supabase
      .from("goals")
      .select("id, room_id, invite_token, title, description, demo_reward, duration_minutes, conditions, discord_link, status, creator_name, partner_name, started_at, completed_at, created_at")
      .eq("invite_token", token)
      .maybeSingle();

    if (error) throw error;
    if (!goal) return NextResponse.json({ error: "This invitation is invalid or has expired." }, { status: 404 });

    const { data: requests, error: requestsError } = await supabase
      .from("goal_requests")
      .select("id, title, status, revision_note, sort_order, duration_minutes")
      .eq("goal_id", goal.id)
      .order("sort_order", { ascending: true });
    if (requestsError) throw requestsError;

    return NextResponse.json({ goal, requests: requests ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load invitation.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
