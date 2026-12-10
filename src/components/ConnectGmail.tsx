"use client";

import { supabaseBrowser } from "@/lib/supabase/client";

const SCOPES = "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly";

export default function ConnectGmail({ connected }: { connected: boolean }) {
  const connect = async () => {
    await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: {
        scopes: SCOPES,
        redirectTo: `${window.location.origin}/auth/callback?gmail=1`,
        // offline + consent makes Google return a refresh token every time.
        queryParams: { access_type: "offline", prompt: "consent", hd: process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN ?? "" },
      },
    });
  };
  return (
    <button onClick={connect} className={`btn ${connected ? "" : "btn-pri"}`}>
      {connected ? "Reconnect Gmail" : "Connect Gmail"}
    </button>
  );
}
