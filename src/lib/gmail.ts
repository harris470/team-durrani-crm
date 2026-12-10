import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
].join(" ");

async function accessTokenFor(userId: string) {
  const db = supabaseAdmin();
  const { data: acct } = await db.from("gmail_accounts").select("refresh_token").eq("user_id", userId).maybeSingle();
  if (!acct) throw new Error("Gmail isn't connected. Connect it under Settings.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: acct.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    await db.from("gmail_accounts").update({ last_error: `Token refresh failed: ${json.error ?? res.status}` }).eq("user_id", userId);
    throw new Error("Gmail access expired. Reconnect Gmail under Settings.");
  }
  return json.access_token as string;
}

const b64url = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// RFC 2047 encoding so names and subjects with accents survive.
const encWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);
const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

export async function sendGmail(userId: string, opts: { from: string; fromName?: string; to: string; subject: string; body: string; threadId?: string | null }) {
  const token = await accessTokenFor(userId);
  const mime = [
    `From: ${opts.fromName ? `${encWord(clean(opts.fromName))} <${clean(opts.from)}>` : clean(opts.from)}`,
    `To: ${clean(opts.to)}`,
    `Subject: ${encWord(clean(opts.subject))}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(opts.body, "utf8").toString("base64"),
  ].join("\r\n");
  const res = await fetch(`${API}/messages/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: b64url(mime), ...(opts.threadId ? { threadId: opts.threadId } : {}) }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Gmail send failed: ${json.error?.message ?? res.status}`);
  return { id: json.id as string, threadId: json.threadId as string };
}

type Header = { name: string; value: string };
const header = (hs: Header[], n: string) => hs.find((h) => h.name.toLowerCase() === n)?.value ?? "";
const addresses = (v: string) => (v.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []).map((a) => a.toLowerCase());

/**
 * Pulls recent mail for one agent and logs any message to or from one of their
 * clients (owned or shared with them) on that client's timeline. Replies from a
 * client count as engagement and clear the red flag.
 */
export async function syncAgentMail(userId: string) {
  const db = supabaseAdmin();
  const { data: acct } = await db.from("gmail_accounts").select("email,last_synced_at").eq("user_id", userId).single();
  if (!acct) return { logged: 0 };

  const [{ data: owned }, { data: shared }] = await Promise.all([
    db.from("clients").select("id,email").eq("owner_id", userId).not("email", "is", null),
    db.from("client_shares").select("access,clients(id,email)").eq("agent_id", userId).eq("access", "collaborate"),
  ]);
  const byEmail = new Map<string, string>();
  for (const c of owned ?? []) if (c.email) byEmail.set(c.email.toLowerCase(), c.id);
  for (const s of (shared ?? []) as unknown as { clients: { id: string; email: string | null } | null }[])
    if (s.clients?.email) byEmail.set(s.clients.email.toLowerCase(), s.clients.id);
  if (byEmail.size === 0) {
    await db.from("gmail_accounts").update({ last_synced_at: new Date().toISOString(), last_error: null }).eq("user_id", userId);
    return { logged: 0 };
  }

  const token = await accessTokenFor(userId);
  const since = acct.last_synced_at ? new Date(acct.last_synced_at).getTime() - 10 * 60_000 : Date.now() - 7 * 86_400_000;
  const q = `after:${Math.floor(since / 1000)} -in:chats -in:spam -in:trash`;
  const startedAt = new Date().toISOString();
  const me = acct.email.toLowerCase();

  let logged = 0;
  let pageToken: string | undefined;
  let pages = 0;
  do {
    const url = new URL(`${API}/messages`);
    url.searchParams.set("q", q);
    url.searchParams.set("maxResults", "100");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const list = await fetch(url, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
    if (list.error) throw new Error(`Gmail list failed: ${list.error.message}`);

    for (const m of (list.messages ?? []) as { id: string }[]) {
      const msgUrl = new URL(`${API}/messages/${m.id}`);
      msgUrl.searchParams.set("format", "metadata");
      for (const h of ["From", "To", "Cc", "Subject"]) msgUrl.searchParams.append("metadataHeaders", h);
      const msg = await fetch(msgUrl, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
      if (msg.error) continue;
      const hs: Header[] = msg.payload?.headers ?? [];
      const from = addresses(header(hs, "from"));
      const to = [...addresses(header(hs, "to")), ...addresses(header(hs, "cc"))];
      const inbound = !from.includes(me);
      const other = inbound ? from : to;
      const clientIds = [...new Set(other.map((a) => byEmail.get(a)).filter(Boolean))] as string[];
      for (const clientId of clientIds) {
        const { error } = await db.from("activities").insert({
          client_id: clientId,
          agent_id: userId,
          kind: "email",
          direction: inbound ? "inbound" : "outbound",
          subject: header(hs, "subject") || "(no subject)",
          body: msg.snippet ?? null,
          external_id: clientIds.length > 1 ? `${m.id}:${clientId}` : m.id,
          thread_id: msg.threadId,
          from_address: from[0] ?? null,
          to_address: to.join(", ") || null,
          occurred_at: new Date(Number(msg.internalDate)).toISOString(),
          counts_as_engagement: true,
        });
        if (!error) logged++;
        // A duplicate external_id means it was already logged (e.g. sent from the CRM); skip quietly.
      }
    }
    pageToken = list.nextPageToken;
    pages++;
  } while (pageToken && pages < 5);

  await db.from("gmail_accounts").update({ last_synced_at: startedAt, last_error: null }).eq("user_id", userId);
  return { logged };
}

export async function syncAllMail() {
  const { data } = await supabaseAdmin().from("gmail_accounts").select("user_id");
  const results: Record<string, number | string> = {};
  for (const a of data ?? []) {
    try {
      results[a.user_id] = (await syncAgentMail(a.user_id)).logged;
    } catch (e) {
      results[a.user_id] = (e as Error).message;
      await supabaseAdmin().from("gmail_accounts").update({ last_error: (e as Error).message }).eq("user_id", a.user_id);
    }
  }
  return results;
}
