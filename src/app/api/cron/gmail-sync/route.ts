import { NextResponse, type NextRequest } from "next/server";
import { syncAllMail } from "@/lib/gmail";

export const maxDuration = 60;

// Called by Vercel Cron (see vercel.json). Vercel sends "Authorization: Bearer $CRON_SECRET".
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const results = await syncAllMail();
  return NextResponse.json({ ok: true, agents: Object.keys(results).length });
}
