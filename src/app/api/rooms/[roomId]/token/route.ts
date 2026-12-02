import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(request: NextRequest, { params }: { params: Promise<{ roomId: string }> }) {
  try {
    const { roomId } = await params;
    const identity = request.headers.get("x-anonymous-id") ?? "";
    const name = request.headers.get("x-display-name")?.trim() ?? "Anonymous";
    if (!identity) return NextResponse.json({ error: "Identity required." }, { status: 401 });

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    if (!apiKey || !apiSecret) return NextResponse.json({ error: "LiveKit is not configured." }, { status: 503 });

    const supabase = getSupabaseAdmin();
    const { data: goal, error } = await supabase
      .from("goals")
      .select("creator_identity, partner_identity")
      .eq("room_id", roomId)
      .maybeSingle();
    if (error) throw error;
    if (!goal) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    if (identity !== goal.creator_identity && identity !== goal.partner_identity) {
      return NextResponse.json({ error: "You do not have access to this room." }, { status: 403 });
    }

    const token = new AccessToken(apiKey, apiSecret, { identity, name, ttl: "2h" });
    token.addGrant({ roomJoin: true, room: roomId, canPublish: true, canSubscribe: true });

    return NextResponse.json({ token: await token.toJwt(), url: process.env.NEXT_PUBLIC_LIVEKIT_URL });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create LiveKit token.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
