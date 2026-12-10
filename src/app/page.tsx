import Link from "next/link";
import { after } from "next/server";
import Shell from "@/components/Shell";
import { requireUser } from "@/lib/supabase/server";
import { ago, sf } from "@/lib/format";
import { label, type ClientRow } from "@/lib/types";

const FILTERS = [
  ["all", "All"],
  ["mine", "My clients"],
  ["shared", "Shared with me"],
  ["red", "Red flags"],
] as const;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const { f = "all", q = "" } = await searchParams;
  const { sb, user } = await requireUser();
  const [{ data: me }, { data }] = await Promise.all([
    sb.from("profiles").select("full_name").eq("id", user.id).single(),
    sb.from("my_clients").select("*").order("is_flagged", { ascending: false }).order("last_engaged_at", { ascending: true }),
  ]);
  const all = (data ?? []) as ClientRow[];

  // Pick up new client emails in the background when Gmail hasn't synced in 10 minutes.
  const { data: gmail } = await sb.rpc("my_gmail_status");
  const g = Array.isArray(gmail) ? (gmail[0] as { last_synced_at: string | null } | undefined) : undefined;
  if (g && (!g.last_synced_at || Date.now() - new Date(g.last_synced_at).getTime() > 10 * 60_000)) {
    after(async () => {
      const { syncAgentMail } = await import("@/lib/gmail");
      await syncAgentMail(user.id).catch(() => {});
    });
  }

  let rows = all;
  if (f === "mine") rows = rows.filter((c) => c.is_mine);
  if (f === "shared") rows = rows.filter((c) => !c.is_mine);
  if (f === "red") rows = rows.filter((c) => c.is_flagged);
  if (q) {
    const needle = q.toLowerCase();
    rows = rows.filter((c) =>
      [c.name, c.company, c.requirements, c.property_type, ...c.areas].join(" ").toLowerCase().includes(needle),
    );
  }

  const figures = [
    { value: all.filter((c) => c.status === "active").length, label: "Active clients" },
    { value: all.filter((c) => c.is_flagged).length, label: "Need contact today", alert: true },
    { value: all.filter((c) => !c.is_mine).length, label: "Shared with me" },
    { value: all.filter((c) => c.is_mine && c.share_count > 0).length, label: "I'm sharing" },
  ];

  return (
    <Shell name={me?.full_name ?? user.email ?? ""} active="/" figures={figures}>
      <form className="flex flex-wrap gap-2 mb-3" action="/">
        <input type="hidden" name="f" value={f} />
        <input name="q" defaultValue={q} placeholder="Search name, company, criteria, area" className="field flex-[1_1_240px] bg-card" aria-label="Search clients" />
        {FILTERS.map(([k, l]) => (
          <Link key={k} href={`/?f=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`btn ${f === k ? "btn-pri" : ""}`}>
            {l}
          </Link>
        ))}
        <Link href="/clients/new" className="btn btn-pri">+ New client</Link>
      </form>

      <div className="bg-card border border-line rounded-2xl overflow-hidden">
        {rows.length === 0 && <p className="p-5 text-mute">No clients here yet. Add your first client to get started.</p>}
        {rows.map((c) => (
          <Link
            key={c.id}
            href={`/clients/${c.id}`}
            className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 px-4 py-3.5 border-b border-line last:border-0 hover:bg-sky/10 ${
              c.is_flagged ? "bg-redbg shadow-[inset_4px_0_0_var(--red)]" : ""
            }`}
          >
            <div>
              <div className="font-semibold">
                {c.name} {c.company && <span className="text-sm text-mute font-normal">· {c.company}</span>}
              </div>
              <div className="text-sm text-mute">
                {[label(c.deal_type), label(c.property_type), c.min_sf || c.max_sf ? `${sf(c.min_sf)}–${sf(c.max_sf)}` : "", c.areas.join(", ")]
                  .filter((s) => s && s !== "—")
                  .join(" · ") || c.requirements}
              </div>
              <div className="mt-1">
                {c.is_flagged && <span className="tag !bg-red text-white">No contact 2+ days</span>}
                <span className="tag">{label(c.status)}</span>
                {!c.is_mine && <span className="tag !bg-amber-200/60">Owned by {c.owner_name}</span>}
                {c.is_mine && c.share_count > 0 && <span className="tag">Shared with {c.share_count}</span>}
              </div>
            </div>
            <div className={`text-right text-sm whitespace-nowrap ${c.is_flagged ? "text-red font-semibold" : ""}`}>
              {ago(c.last_engaged_at)}
            </div>
          </Link>
        ))}
      </div>
    </Shell>
  );
}
