import Shell from "@/components/Shell";
import ConnectGmail from "@/components/ConnectGmail";
import { syncMyMail } from "@/app/actions";
import { requireUser } from "@/lib/supabase/server";
import { dateTime } from "@/lib/format";

const NOTICES: Record<string, string> = {
  connected: "Gmail connected. Emails with your clients will now be logged automatically.",
  missing: "Google didn't return offline access. Please try Connect Gmail again and accept all permissions.",
  error: "Couldn't save the Gmail connection. Please try again.",
};

export default async function Settings({ searchParams }: { searchParams: Promise<{ gmail?: string; synced?: string }> }) {
  const { gmail, synced } = await searchParams;
  const { sb, user } = await requireUser();
  const [{ data: me }, { data: status }] = await Promise.all([
    sb.from("profiles").select("full_name").eq("id", user.id).single(),
    sb.rpc("my_gmail_status"),
  ]);
  const g = (status ?? [])[0] as { email: string; last_synced_at: string | null; last_error: string | null } | undefined;

  return (
    <Shell name={me?.full_name ?? ""} active="/settings">
      <section className="panel max-w-2xl">
        <h1 className="text-2xl">Gmail</h1>
        {gmail && NOTICES[gmail] && <p className="mt-3 rounded-xl bg-sky/15 px-3 py-2 text-sm">{NOTICES[gmail]}</p>}
        {synced && <p className="mt-3 rounded-xl bg-sky/15 px-3 py-2 text-sm">Sync finished: {synced} new emails logged.</p>}
        <p className="text-mute mt-2 text-sm">
          Connect your teamdurrani.com mailbox so you can email clients from the CRM. Emails to and from your clients are
          added to their timeline whenever you open the CRM (and once overnight), and a client&apos;s reply clears their red flag. Only emails with people
          saved as your clients are logged. Nothing else in your inbox is stored.
        </p>
        {g ? (
          <dl className="grid grid-cols-[9em_minmax(0,1fr)] gap-y-1 mt-4 text-sm">
            <dt className="text-mute">Connected</dt>
            <dd>{g.email}</dd>
            <dt className="text-mute">Last sync</dt>
            <dd>{g.last_synced_at ? dateTime(g.last_synced_at) : "Not yet"}</dd>
            {g.last_error && (
              <>
                <dt className="text-mute">Problem</dt>
                <dd className="text-red">{g.last_error}</dd>
              </>
            )}
          </dl>
        ) : (
          <p className="mt-4 text-sm">Not connected yet.</p>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          <ConnectGmail connected={!!g} />
          {g && (
            <form action={syncMyMail}>
              <button className="btn">Sync now</button>
            </form>
          )}
        </div>
      </section>
    </Shell>
  );
}
