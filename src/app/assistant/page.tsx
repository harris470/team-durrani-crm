import Shell from "@/components/Shell";
import Assistant from "@/components/Assistant";
import { requireUser } from "@/lib/supabase/server";

export default async function AssistantPage() {
  const { sb, user } = await requireUser();
  const { data: me } = await sb.from("profiles").select("full_name").eq("id", user.id).single();
  return (
    <Shell name={me?.full_name ?? user.email ?? ""} active="/assistant">
      <section className="panel max-w-[900px] mx-auto">
        <h1 className="text-2xl">AI assistant</h1>
        <p className="text-sm text-mute mt-1 mb-4">
          Ask about your clients, get follow-up drafts, reports and business plans, or look up zoning and by-laws.
          It only sees your own clients and the ones shared with you, and it never sends anything for you.
        </p>
        <Assistant />
      </section>
    </Shell>
  );
}
