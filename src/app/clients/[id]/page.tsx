import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import ClientForm from "@/components/ClientForm";
import Assistant from "@/components/Assistant";
import { logActivity, markPropertySent, sendClientEmail, shareClient, unshareClient, updateClient } from "@/app/actions";
import { requireUser } from "@/lib/supabase/server";
import { ago, dateTime, money, sf } from "@/lib/format";
import { ACTIVITY_KINDS, label, type Activity, type ClientRow, type Property } from "@/lib/types";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, user } = await requireUser();
  const { data: c } = await sb.from("my_clients").select("*").eq("id", id).maybeSingle<ClientRow>();
  if (!c) notFound();

  const [{ data: me }, { data: acts }, { data: matches }, { data: shares }, { data: team }, { data: gmail }] = await Promise.all([
    sb.from("profiles").select("full_name").eq("id", user.id).single(),
    sb.from("activities").select("id,kind,direction,subject,body,occurred_at,agent:profiles(full_name)").eq("client_id", id).order("occurred_at", { ascending: false }).limit(100),
    sb.rpc("matching_properties", { cid: id }),
    c.is_mine
      ? sb.from("client_shares").select("agent_id,access,agent:profiles!client_shares_agent_id_fkey(full_name)").eq("client_id", id)
      : Promise.resolve({ data: [] as never[] }),
    c.is_mine ? sb.from("profiles").select("id,full_name").neq("id", user.id).order("full_name") : Promise.resolve({ data: [] as never[] }),
    sb.rpc("my_gmail_status"),
  ]);
  const gmailConnected = Array.isArray(gmail) && gmail.length > 0;
  const activities = (acts ?? []) as unknown as Activity[];
  const props = (matches ?? []) as Property[];
  const shareRows = (shares ?? []) as unknown as { agent_id: string; access: string; agent: { full_name: string } }[];
  const canEdit = c.is_mine || c.my_access === "collaborate";

  return (
    <Shell name={me?.full_name ?? ""} active="/">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-start">
        <section className="panel">
          <h1 className="text-3xl">{c.name}</h1>
          <p className="text-mute text-sm mt-1">
            {c.company && `${c.company} · `}
            {c.is_mine ? "You own this client" : `Owned by ${c.owner_name} · shared with you (${c.my_access === "view" ? "view only" : "collaborate"})`}
          </p>
          {c.is_flagged && (
            <p className="bg-redbg text-red font-semibold rounded-xl px-3 py-2.5 mt-3 text-sm">
              Active client, last contact {ago(c.last_engaged_at)}. Reach out today.
            </p>
          )}
          <dl className="grid grid-cols-[8em_minmax(0,1fr)] gap-x-3 gap-y-1 mt-4 text-[15px]">
            <dt className="text-mute">Looking for</dt>
            <dd>{[label(c.deal_type), label(c.property_type)].filter((s) => s !== "—").join(" · ") || "—"}</dd>
            <dt className="text-mute">Size</dt>
            <dd>{c.min_sf || c.max_sf ? `${sf(c.min_sf) || "any"} to ${sf(c.max_sf) || "any"}` : "—"}</dd>
            <dt className="text-mute">Budget</dt>
            <dd>{c.budget_max ? `${money(c.budget_min, c.budget_unit) || "up to"} ${c.budget_min ? "to " : ""}${money(c.budget_max, c.budget_unit)}` : "—"}</dd>
            <dt className="text-mute">Areas</dt>
            <dd>{c.areas.join(", ") || "—"}</dd>
            <dt className="text-mute">Requirements</dt>
            <dd>{c.requirements || "—"}</dd>
            <dt className="text-mute">Phone</dt>
            <dd>{c.phone ? <a className="underline" href={`tel:${c.phone}`}>{c.phone}</a> : "—"}</dd>
            <dt className="text-mute">Email</dt>
            <dd>{c.email ? <a className="underline" href={`mailto:${c.email}`}>{c.email}</a> : "—"}</dd>
            <dt className="text-mute">CASL consent</dt>
            <dd>{c.casl_consent ? "Yes" : <span className="text-red">Not recorded, don&apos;t send marketing</span>}</dd>
          </dl>

          {canEdit && (
            <form action={logActivity.bind(null, id)} className="mt-5 grid gap-2 sm:grid-cols-[10em_minmax(0,1fr)_auto] items-end">
              <div>
                <label className="lbl" htmlFor="kind">Log</label>
                <select id="kind" name="kind" className="field">
                  {ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
                </select>
              </div>
              <div>
                <label className="lbl" htmlFor="body">What happened</label>
                <input id="body" name="body" className="field" placeholder="Toured 2 buildings, wants dock count" />
              </div>
              <button className="btn btn-pri">Save</button>
            </form>
          )}

          <h2 className="text-lg mt-6 mb-2">Matching properties</h2>
          {props.length === 0 && <p className="text-sm text-mute">No matches yet. Add properties and they&apos;re matched to this client&apos;s criteria automatically.</p>}
          {props.map((p) => (
            <div key={p.id} className="flex gap-3 justify-between items-center py-2.5 border-t border-line text-sm">
              <div>
                <b>{p.address}</b>
                <div className="text-mute">
                  {[label(p.source), p.city, sf(p.size_sf), money(p.price, p.price_unit)].filter(Boolean).join(" · ")}
                </div>
              </div>
              {canEdit && (
                <form action={markPropertySent.bind(null, id, p.id, p.address)}>
                  <button className="btn">Mark sent</button>
                </form>
              )}
            </div>
          ))}

          <h2 className="text-lg mt-6 mb-2">Activity</h2>
          <ul className="text-sm">
            {activities.map((a) => (
              <li key={a.id} className="flex gap-3 py-2 border-t border-line">
                <time className="text-mute w-36 flex-none">{dateTime(a.occurred_at)}</time>
                <span>
                  <b>{label(a.kind)}</b>
                  {" "}{a.body ?? a.subject}
                  {a.agent && <span className="text-mute"> · {a.agent.full_name}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-4">
          <section className="panel">
            <h2 className="text-lg">Ask AI about {c.name.split(" ")[0]}</h2>
            <p className="text-sm text-mute mt-1 mb-3">Summaries, next steps and drafts based on this client&apos;s file. Nothing is sent for you.</p>
            <Assistant clientId={id} compact />
          </section>
          {canEdit && c.email && (
            <section className="panel">
              <h2 className="text-lg">Email {c.name.split(" ")[0]}</h2>
              {gmailConnected ? (
                <form action={sendClientEmail.bind(null, id)}>
                  <p className="text-sm text-mute mt-1">Sends from your Gmail to {c.email} and logs it here.</p>
                  {!c.casl_consent && (
                    <p className="text-sm text-red mt-2">No CASL consent recorded. Only send one-to-one messages about their search, not marketing.</p>
                  )}
                  <label className="lbl" htmlFor="subject">Subject</label>
                  <input id="subject" name="subject" required className="field" defaultValue={c.company ? `Options for ${c.company}` : ""} />
                  <label className="lbl" htmlFor="ebody">Message</label>
                  <textarea id="ebody" name="body" required rows={7} className="field" defaultValue={`Hi ${c.name.split(" ")[0]},\n\n\n\nBest,\n${me?.full_name ?? ""}\nTeam Durrani`} />
                  <button className="btn btn-pri mt-3">Send email</button>
                </form>
              ) : (
                <p className="text-sm mt-2">
                  <a className="underline" href="/settings">Connect your Gmail</a> to email clients from here.
                </p>
              )}
            </section>
          )}
          {c.is_mine && (
            <section className="panel">
              <h2 className="text-lg">Sharing</h2>
              <p className="text-sm text-mute mt-1">You stay the owner. Teammates you share with can help, and everything they do is logged under their name.</p>
              <ul className="mt-3 text-sm">
                {shareRows.length === 0 && <li className="text-mute">Private to you.</li>}
                {shareRows.map((s) => (
                  <li key={s.agent_id} className="flex justify-between items-center py-2 border-t border-line">
                    <span>{s.agent.full_name} · {s.access === "view" ? "View only" : "Collaborate"}</span>
                    <form action={unshareClient.bind(null, id, s.agent_id)}>
                      <button className="btn">Stop sharing</button>
                    </form>
                  </li>
                ))}
              </ul>
              <form action={shareClient.bind(null, id)} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end mt-2">
                <div>
                  <label className="lbl" htmlFor="agent_id">Teammate</label>
                  <select id="agent_id" name="agent_id" className="field" required>
                    {(team ?? []).map((t: { id: string; full_name: string }) => (
                      <option key={t.id} value={t.id}>{t.full_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="lbl" htmlFor="access">Access</label>
                  <select id="access" name="access" className="field">
                    <option value="collaborate">Collaborate</option>
                    <option value="view">View only</option>
                  </select>
                </div>
                <button className="btn btn-pri">Share</button>
              </form>
            </section>
          )}
          {canEdit && (
            <section className="panel">
              <h2 className="text-lg">Edit details</h2>
              <ClientForm action={updateClient.bind(null, id)} client={c} submit="Save changes" />
            </section>
          )}
        </div>
      </div>
    </Shell>
  );
}
