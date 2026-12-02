import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface TaskRow {
  id: string;
  title: string;
  status: string;
  revision_note: string | null;
  sort_order: number;
  duration_minutes: number;
  extended_minutes: number;
  started_at: string | null;
  completed_at: string | null;
}

export const TASK_COLUMNS = "id, title, status, revision_note, sort_order, duration_minutes, extended_minutes, started_at, completed_at";
export const MIN_TASK_MINUTES = 1;
export const MAX_TASK_MINUTES = 240;

/** The current task is the first one (by order) that is not completed yet. */
export function findCurrentTask<T extends { status: string; sort_order: number }>(tasks: T[]): T | null {
  return [...tasks].sort((a, b) => a.sort_order - b.sort_order).find((task) => task.status !== "COMPLETED") ?? null;
}

export function parseMinutes(value: unknown, fallback = 10) {
  const minutes = Math.round(Number(value ?? fallback));
  if (!Number.isFinite(minutes)) return fallback;
  return Math.min(MAX_TASK_MINUTES, Math.max(MIN_TASK_MINUTES, minutes));
}

/**
 * Makes sure the current task has a start timestamp so its countdown is
 * authoritative on the server (identical for both participants).
 */
export async function ensureCurrentTaskStarted(
  supabase: SupabaseClient,
  tasks: TaskRow[],
  goalStartedAt: string | null,
): Promise<TaskRow[]> {
  const current = findCurrentTask(tasks);
  if (!current || current.started_at) return tasks;

  const anyCompleted = tasks.some((task) => task.status === "COMPLETED");
  const startedAt = !anyCompleted && goalStartedAt ? goalStartedAt : new Date().toISOString();
  const { error } = await supabase.from("goal_requests").update({ started_at: startedAt }).eq("id", current.id).is("started_at", null);
  if (error) throw error;
  return tasks.map((task) => (task.id === current.id ? { ...task, started_at: startedAt } : task));
}

/** Completes the goal automatically once every task is done. */
export async function completeGoalIfFinished(supabase: SupabaseClient, goalId: string) {
  const { data } = await supabase.from("goal_requests").select("id, status").eq("goal_id", goalId);
  const finished = (data ?? []).length > 0 && data!.every((item) => item.status === "COMPLETED");
  if (finished) {
    await supabase.from("goals").update({ status: "COMPLETED", completed_at: new Date().toISOString() }).eq("id", goalId);
  }
  return finished;
}
