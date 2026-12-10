import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Google (via Supabase) sends people back here after sign-in.
// The session cookies are written straight onto the redirect response so they
// can't be lost between the code exchange and the next page load.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = url.origin;
  const toLogin = (error: string, detail?: string) => {
    const dest = new URL("/login", origin);
    dest.searchParams.set("error", error);
    if (detail) dest.searchParams.set("detail", detail.slice(0, 300));
    return NextResponse.redirect(dest);
  };

  const oauthError = url.searchParams.get("error");
  if (oauthError) return toLogin(oauthError, url.searchParams.get("error_description") ?? undefined);

  const code = url.searchParams.get("code");
  if (!code) return toLogin("no_code");

  const gmail = url.searchParams.get("gmail") === "1";
  let res = NextResponse.redirect(new URL(gmail ? "/settings" : "/", origin));
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
    },
  });

  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  if (error || !data.user) return toLogin("exchange_failed", error?.message);

  const domain = process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase();
  if (domain && !data.user.email?.toLowerCase().endsWith(`@${domain}`)) {
    await sb.auth.signOut();
    return toLogin("domain", data.user.email ?? undefined);
  }

  if (gmail) {
    const refresh = data.session?.provider_refresh_token;
    let status = "missing";
    if (refresh) {
      const { supabaseAdmin } = await import("@/lib/supabase/admin");
      const { error: saveError } = await supabaseAdmin().from("gmail_accounts").upsert({
        user_id: data.user.id,
        email: data.user.email!,
        refresh_token: refresh,
        last_error: null,
        connected_at: new Date().toISOString(),
      });
      status = saveError ? "error" : "connected";
    }
    const cookies = res.cookies.getAll();
    res = NextResponse.redirect(new URL(`/settings?gmail=${status}`, origin));
    cookies.forEach((c) => res.cookies.set(c));
  }
  return res;
}
