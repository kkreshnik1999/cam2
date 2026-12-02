import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { completeGoalIfFinished, findCurrentTask, parseMinutes, TASK_COLUMNS, type TaskRow } from "@/lib/tasks";

const MAX_EXTENSION = 240;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Organizer-only live changes: extend time, edit / add / remove tasks. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ roomId: string }> }) {
  try {
    const { roomId } = await params;
    const identity = request.headers.get("x-anonymous-id") ?? "";
    if (!identity) return fail("Identity required.", 401);

    const body = await request.json();
    const action = String(body.action ?? "");

    const supabase = getSupabaseAdmin();
    const { data: goal, error } = await supabase
      .from("goals")
      .select("id, creator_identity, status, extended_minutes")
      .eq("room_id", roomId)
      .maybeSingle();
    if (error) throw error;
    if (!goal) return fail("Room not found.", 404);
    if (identity !== goal.creator_identity) return fail("Only the organizer can change the session.", 403);
    if (goal.status === "COMPLETED" || goal.status === "ENDED") return fail("This session has ended.", 409);

    const { data: rows, error: tasksError } = await supabase
      .from("goal_requests")
      .select(TASK_COLUMNS)
      .eq("goal_id", goal.id)
      .order("sort_order", { ascending: true });
    if (tasksError) throw tasksError;
    const tasks = (rows ?? []) as TaskRow[];
    const current = findCurrentTask(tasks);

    const minutes = Math.round(Number(body.minutes));
    const findTask = (id: unknown) => tasks.find((task) => task.id === String(id ?? ""));

    switch (action) {
      case "end_session": {
        const { error: updateError } = await supabase.from("goals").update({ status: "ENDED", completed_at: new Date().toISOString() }).eq("id", goal.id);
        if (updateError) throw updateError;
        break;
      }

      case "extend_session": {
        if (!Number.isFinite(minutes) || minutes < 1 || minutes > MAX_EXTENSION) return fail("Choose between 1 and 240 minutes.");
        const { error: updateError } = await supabase.from("goals").update({ extended_minutes: goal.extended_minutes + minutes }).eq("id", goal.id);
        if (updateError) throw updateError;
        break;
      }

      case "extend_task": {
        const task = findTask(body.requestId) ?? current;
        if (!task) return fail("Task not found.", 404);
        if (task.status === "COMPLETED") return fail("This task is already completed.", 409);
        if (!Number.isFinite(minutes) || minutes < 1 || minutes > MAX_EXTENSION) return fail("Choose between 1 and 240 minutes.");
        const { error: updateError } = await supabase.from("goal_requests").update({ extended_minutes: task.extended_minutes + minutes, updated_at: new Date().toISOString() }).eq("id", task.id);
        if (updateError) throw updateError;
        break;
      }

      case "restart_task": {
        const task = findTask(body.requestId) ?? current;
        if (!task || task.status === "COMPLETED") return fail("Task not found.", 404);
        const { error: updateError } = await supabase.from("goal_requests").update({ started_at: new Date().toISOString(), extended_minutes: 0 }).eq("id", task.id);
        if (updateError) throw updateError;
        break;
      }

      case "update_task": {
        const task = findTask(body.requestId);
        if (!task) return fail("Task not found.", 404);
        if (task.status === "COMPLETED") return fail("Completed tasks cannot be edited.", 409);
        const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (body.title !== undefined) {
          const title = String(body.title).trim();
          if (!title || title.length > 160) return fail("Task title must be between 1 and 160 characters.");
          update.title = title;
        }
        if (body.minutes !== undefined) update.duration_minutes = parseMinutes(body.minutes, task.duration_minutes);
        const { error: updateError } = await supabase.from("goal_requests").update(update).eq("id", task.id);
        if (updateError) throw updateError;
        break;
      }

      case "add_task": {
        const title = String(body.title ?? "").trim();
        if (!title || title.length > 160) return fail("Task title must be between 1 and 160 characters.");
        const maxRequests = Number(process.env.NEXT_PUBLIC_MAX_REQUESTS ?? 12);
        if (tasks.length >= maxRequests) return fail(`A session can have at most ${maxRequests} tasks.`);
        const nextOrder = tasks.reduce((max, task) => Math.max(max, task.sort_order), -1) + 1;
        const { error: insertError } = await supabase.from("goal_requests").insert({
          goal_id: goal.id,
          title,
          duration_minutes: parseMinutes(body.minutes, 10),
          sort_order: nextOrder,
        });
        if (insertError) throw insertError;
        break;
      }

      case "delete_task": {
        const task = findTask(body.requestId);
        if (!task) return fail("Task not found.", 404);
        if (task.status === "COMPLETED") return fail("Completed tasks cannot be removed.", 409);
        if (tasks.length <= 1) return fail("A session needs at least one task.", 409);
        const { error: deleteError } = await supabase.from("goal_requests").delete().eq("id", task.id);
        if (deleteError) throw deleteError;
        await completeGoalIfFinished(supabase, goal.id);
        break;
      }

      default:
        return fail("Unknown action.");
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
