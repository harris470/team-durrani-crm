import Shell from "@/components/Shell";
import ClientForm from "@/components/ClientForm";
import { createClient } from "@/app/actions";
import { requireUser } from "@/lib/supabase/server";

export default async function NewClient() {
  const { sb, user } = await requireUser();
  const { data: me } = await sb.from("profiles").select("full_name").eq("id", user.id).single();
  return (
    <Shell name={me?.full_name ?? ""} active="/">
      <div className="panel max-w-3xl">
        <h1 className="text-2xl">New client</h1>
        <p className="text-sm text-mute mt-1">Private to you until you choose to share.</p>
        <ClientForm action={createClient} submit="Add client" />
      </div>
    </Shell>
  );
}
