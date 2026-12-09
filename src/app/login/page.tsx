"use client";

import { supabaseBrowser } from "@/lib/supabase/client";

export default function Login() {
  const signIn = async () => {
    await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { hd: process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN ?? "", prompt: "select_account" },
      },
    });
  };
  return (
    <main className="min-h-screen grid place-items-center bg-sky p-6">
      <div className="bg-card rounded-2xl p-8 w-full max-w-sm shadow-lg">
        <h1 className="text-3xl mb-2">Team Durrani CRM</h1>
        <p className="text-mute mb-6">Sign in with your team Google account.</p>
        <button onClick={signIn} className="btn btn-pri w-full">Continue with Google</button>
      </div>
    </main>
  );
}
