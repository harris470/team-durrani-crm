"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, supabaseServer } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const num = (f: FormData, k: string) => {
  const v = str(f, k);
  if (v == null) return null;
  const n = Number(v.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

function clientFields(f: FormData) {
  return {
    name: str(f, "name") ?? "Unnamed client",
    company: str(f, "company"),
    email: str(f, "email"),
    phone: str(f, "phone"),
    status: str(f, "status") ?? "active",
    property_type: str(f, "property_type"),
    deal_type: str(f, "deal_type"),
    min_sf: num(f, "min_sf"),
    max_sf: num(f, "max_sf"),
    budget_min: num(f, "budget_min"),
    budget_max: num(f, "budget_max"),
    budget_unit: str(f, "budget_unit"),
    areas: (str(f, "areas") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    requirements: str(f, "requirements"),
    notes: str(f, "notes"),
  };
}

export async function createClient(f: FormData) {
  const { sb, user } = await requireUser();
  const consent = f.get("casl_consent") === "on";
  const { data, error } = await sb
    .from("clients")
    .insert({
      ...clientFields(f),
      owner_id: user.id,
      casl_consent: consent,
      casl_consent_at: consent ? new Date().toISOString() : null,
      casl_consent_source: consent ? str(f, "casl_source") ?? "Recorded by agent" : null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await sb.from("activities").insert({ client_id: data.id, kind: "note", body: "Client added", counts_as_engagement: false });
  redirect(`/clients/${data.id}`);
}

export async function updateClient(id: string, f: FormData) {
  const { sb } = await requireUser();
  const { error } = await sb.from("clients").update(clientFields(f)).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/clients/${id}`);
}

export async function logActivity(clientId: string, f: FormData) {
  const { sb, user } = await requireUser();
  const kind = str(f, "kind") ?? "note";
  const { error } = await sb.from("activities").insert({
    client_id: clientId,
    agent_id: user.id,
    kind,
    direction: str(f, "direction"),
    body: str(f, "body"),
    // A private note is not contact with the client, so it does not clear the red flag.
    counts_as_engagement: kind !== "note",
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/");
}

export async function shareClient(clientId: string, f: FormData) {
  const { sb, user } = await requireUser();
  const agentId = str(f, "agent_id");
  const access = str(f, "access") === "view" ? "view" : "collaborate";
  if (!agentId) return;
  const { error } = await sb
    .from("client_shares")
    .upsert({ client_id: clientId, agent_id: agentId, access, shared_by: user.id });
  if (error) throw new Error(error.message);
  revalidatePath(`/clients/${clientId}`);
}

export async function unshareClient(clientId: string, agentId: string) {
  const { sb } = await requireUser();
  const { error } = await sb.from("client_shares").delete().eq("client_id", clientId).eq("agent_id", agentId);
  if (error) throw new Error(error.message);
  revalidatePath(`/clients/${clientId}`);
}

export async function createProperty(f: FormData) {
  const { sb, user } = await requireUser();
  const { error } = await sb.from("properties").insert({
    created_by: user.id,
    source: str(f, "source") ?? "manual",
    source_url: str(f, "source_url"),
    address: str(f, "address") ?? "Address to confirm",
    city: str(f, "city"),
    property_type: str(f, "property_type"),
    deal_type: str(f, "deal_type"),
    size_sf: num(f, "size_sf"),
    price: num(f, "price"),
    price_unit: str(f, "price_unit"),
    zoning: str(f, "zoning"),
    description: str(f, "description"),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/properties");
}

export async function markPropertySent(clientId: string, propertyId: string, address: string) {
  const { sb, user } = await requireUser();
  const { error } = await sb.from("activities").insert({
    client_id: clientId,
    agent_id: user.id,
    kind: "property_sent",
    direction: "outbound",
    subject: address,
    body: `Sent property: ${address}`,
    external_id: null,
  });
  if (error) throw new Error(error.message);
  void propertyId;
  revalidatePath(`/clients/${clientId}`);
}

export async function sendClientEmail(clientId: string, f: FormData) {
  const { sb, user } = await requireUser();
  const { sendGmail } = await import("@/lib/gmail");
  const { data: c } = await sb.from("clients").select("email").eq("id", clientId).single();
  const { data: me } = await sb.from("profiles").select("full_name,email").eq("id", user.id).single();
  if (!c?.email) throw new Error("This client has no email address.");
  const subject = str(f, "subject") ?? "(no subject)";
  const body = str(f, "body") ?? "";
  const sent = await sendGmail(user.id, { from: me?.email ?? user.email!, fromName: me?.full_name, to: c.email, subject, body });
  const { error } = await sb.from("activities").insert({
    client_id: clientId,
    agent_id: user.id,
    kind: "email",
    direction: "outbound",
    subject,
    body: body.slice(0, 2000),
    external_id: sent.id,
    thread_id: sent.threadId,
    to_address: c.email,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/");
}

export async function syncMyMail() {
  const { user } = await requireUser();
  const { syncAgentMail } = await import("@/lib/gmail");
  const { logged } = await syncAgentMail(user.id);
  revalidatePath("/");
  redirect(`/settings?synced=${logged}`);
}

export async function signOut() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}
