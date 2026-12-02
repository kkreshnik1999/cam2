import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { createIdentity } from "@/lib/security";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous";
    if (!(await checkRateLimit(`goal-accept:${ip}`, 10, 300))) {
      return NextResponse.json({ error: "Too many join requests." }, { status: 429 });
    }

    const body = await request.json();
    const partnerName = String(body.partnerName ?? "").trim();
    if (!partnerName) return NextResponse.json({ error: "Display name is required." }, { status: 400 });
    if (body.agreedToPrivacy !== true) return NextResponse.json({ error: "You must agree to keep the session private." }, { status: 400 });

    const supabase = getSupabaseAdmin();
    const { data: goal, error } = await supabase
      .from("goals")
      .select("id, room_id, status, partner_identity")
      .eq("invite_token", token)
      .maybeSingle();
    if (error) throw error;
    if (!goal) return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
    if (goal.status !== "CREATED") return NextResponse.json({ error: "This goal is no longer available." }, { status: 409 });

    const partnerIdentity = createIdentity();
    const { error: updateError } = await supabase
      .from("goals")
      .update({ partner_identity: partnerIdentity, partner_name: partnerName, status: "ACTIVE", started_at: new Date().toISOString() })
      .eq("id", goal.id);
    if (updateError) throw updateError;

    // Start the first task's countdown together with the session.
    const { data: firstTask } = await supabase
      .from("goal_requests")
      .select("id")
      .eq("goal_id", goal.id)
      .order("sort_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (firstTask) {
      await supabase.from("goal_requests").update({ started_at: new Date().toISOString() }).eq("id", firstTask.id);
    }

    return NextResponse.json({ roomId: goal.room_id, partnerIdentity, partnerName });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not accept the goal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
