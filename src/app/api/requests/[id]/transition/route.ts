import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { completeGoalIfFinished, findCurrentTask } from "@/lib/tasks";

const allowed: Record<string, Record<string, string[]>> = {
  PARTNER: {
    PENDING: ["ACCEPTED", "IN_PROGRESS"],
    ACCEPTED: ["IN_PROGRESS"],
    IN_PROGRESS: ["SUBMITTED"],
    REVISION_REQUESTED: ["SUBMITTED"],
  },
  CREATOR: {
    SUBMITTED: ["COMPLETED", "REVISION_REQUESTED"],
  },
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const identity = request.headers.get("x-anonymous-id") ?? "";
    const body = await request.json();
    const nextStatus = String(body.status ?? "");
    const revisionNote = String(body.revisionNote ?? "").trim() || null;
    if (!identity) return NextResponse.json({ error: "Identity required." }, { status: 401 });

    const supabase = getSupabaseAdmin();
    const { data: goalRequest, error } = await supabase
      .from("goal_requests")
      .select("id, goal_id, status, sort_order, goals(id, creator_identity, partner_identity, status)")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!goalRequest) return NextResponse.json({ error: "Request not found." }, { status: 404 });

    const goal = Array.isArray(goalRequest.goals) ? goalRequest.goals[0] : goalRequest.goals;
    if (!goal) return NextResponse.json({ error: "Goal not found." }, { status: 404 });
    if (goal.status === "COMPLETED" || goal.status === "ENDED") return NextResponse.json({ error: "This session has already ended." }, { status: 409 });

    const role = identity === goal.creator_identity ? "CREATOR" : identity === goal.partner_identity ? "PARTNER" : null;
    if (!role) return NextResponse.json({ error: "You do not have permission to change this request." }, { status: 403 });
    if (!allowed[role]?.[goalRequest.status]?.includes(nextStatus)) {
      return NextResponse.json({ error: `Cannot transition ${goalRequest.status} to ${nextStatus}.` }, { status: 409 });
    }

    // Tasks are worked on one at a time, in order.
    const { data: siblings, error: siblingsError } = await supabase
      .from("goal_requests")
      .select("id, status, sort_order")
      .eq("goal_id", goal.id);
    if (siblingsError) throw siblingsError;
    const current = findCurrentTask(siblings ?? []);
    if (current && current.id !== id) {
      return NextResponse.json({ error: "Finish the current task first." }, { status: 409 });
    }

    const now = new Date().toISOString();
    const { error: updateError } = await supabase
      .from("goal_requests")
      .update({
        status: nextStatus,
        revision_note: nextStatus === "REVISION_REQUESTED" ? revisionNote : null,
        completed_at: nextStatus === "COMPLETED" ? now : null,
        updated_at: now,
      })
      .eq("id", id);
    if (updateError) throw updateError;

    // Jump to the next task: its countdown starts right now.
    let nextTaskId: string | null = null;
    if (nextStatus === "COMPLETED") {
      const next = (siblings ?? [])
        .filter((item) => item.id !== id && item.status !== "COMPLETED")
        .sort((a, b) => a.sort_order - b.sort_order)[0];
      if (next) {
        nextTaskId = next.id;
        await supabase.from("goal_requests").update({ started_at: now }).eq("id", next.id);
      }
    }

    const allCompleted = await completeGoalIfFinished(supabase, goal.id);
    return NextResponse.json({ status: nextStatus, goalCompleted: allCompleted, nextTaskId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update request.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
