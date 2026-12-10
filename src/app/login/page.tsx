"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

const MESSAGES: Record<string, string> = {
  domain: "Please sign in with your teamdurrani.com Google account.",
  no_code: "Google didn't send a sign-in code back. Please try again.",
};

export default function Login() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Errors can come back in the query string or, from Supabase, in the URL hash.
    const q = new URLSearchParams(window.location.search);
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code = q.get("error") ?? h.get("error");
    const detail = q.get("error_description") ?? h.get("error_description") ?? q.get("detail");
    if (code) setError(`${MESSAGES[code] ?? "Sign-in didn't finish."}${detail ? ` (${detail.replace(/\+/g, " ")})` : ""}`);
  }, []);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setError(error.message);
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center bg-sky p-6">
      <div className="bg-card rounded-2xl p-8 w-full max-w-sm shadow-lg">
        <h1 className="text-3xl mb-2">Team Durrani CRM</h1>
        <p className="text-mute mb-6">Sign in with your team Google account.</p>
        {error && <p className="mb-4 rounded-xl bg-redbg text-red px-3 py-2 text-sm" role="alert">{error}</p>}
        <button onClick={signIn} disabled={busy} className="btn btn-pri w-full">
          {busy ? "Opening Google…" : "Continue with Google"}
        </button>
      </div>
    </main>
  );
}
