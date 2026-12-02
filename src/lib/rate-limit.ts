import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function checkRateLimit(key: string, limit = 30, windowSeconds = 60) {
  const supabase = getSupabaseAdmin();
  const now = new Date();
  const { data } = await supabase.from("rate_limits").select("window_started, request_count").eq("key", key).maybeSingle();

  if (!data) {
    await supabase.from("rate_limits").insert({ key, window_started: now.toISOString(), request_count: 1 });
    return true;
  }

  const windowStart = new Date(data.window_started);
  if (now.getTime() - windowStart.getTime() >= windowSeconds * 1000) {
    await supabase.from("rate_limits").update({ window_started: now.toISOString(), request_count: 1 }).eq("key", key);
    return true;
  }

  if (data.request_count >= limit) return false;
  await supabase.from("rate_limits").update({ request_count: data.request_count + 1 }).eq("key", key);
  return true;
}
