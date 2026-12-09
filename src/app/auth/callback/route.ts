import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

// Google sends people back here after sign-in. Only team email addresses are let in.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const sb = await supabaseServer();
  if (code) await sb.auth.exchangeCodeForSession(code);

  const { data } = await sb.auth.getUser();
  const domain = process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN;
  if (data.user && domain && !data.user.email?.toLowerCase().endsWith(`@${domain.toLowerCase()}`)) {
    await sb.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=domain", url.origin));
  }
  return NextResponse.redirect(new URL(data.user ? "/" : "/login", url.origin));
}
