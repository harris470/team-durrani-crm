import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROPERTY_KINDS, DEAL_KINDS, type ClientRow, type Property } from "@/lib/types";

// Every tool runs with the signed-in agent's own Supabase session, so row-level
// security decides what the assistant can see: the agent's own clients plus the
// ones shared with them. The assistant never gets the service-role key.
// All tools are read-only. The assistant drafts; the agent sends.

export const TOOLS: Anthropic.Beta.BetaToolUnion[] = [
  {
    name: "list_clients",
    description:
      "List the clients this agent can see (their own plus any shared with them), red-flagged first. " +
      "Use it to answer questions about the agent's pipeline, who needs follow-up, or to find a client's id by name.",
    input_schema: {
      type: "object",
      properties: {
        filter: {
          type: "string",
          enum: ["all", "red_flag", "active", "mine", "shared"],
          description: "red_flag = active clients with no contact in 48 hours.",
        },
        search: { type: "string", description: "Optional text to match name, company, requirements or areas." },
      },
      required: ["filter"],
      additionalProperties: false,
    },
  },
  {
    name: "get_client",
    description:
      "Get one client's full profile, their recent activity timeline (calls, emails, notes, showings) and the properties " +
      "that match their criteria. Use before summarizing a client, drafting a follow-up, or writing a report about them.",
    input_schema: {
      type: "object",
      properties: { client_id: { type: "string", description: "The client's id from list_clients." } },
      required: ["client_id"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "search_properties",
    description:
      "Search the team's property inventory (MLS, website, off-market, manual entries). All filters are optional.",
    input_schema: {
      type: "object",
      properties: {
        property_type: { type: "string", enum: [...PROPERTY_KINDS] },
        deal_type: { type: "string", enum: [...DEAL_KINDS] },
        city: { type: "string" },
        min_sf: { type: "number" },
        max_sf: { type: "number" },
        text: { type: "string", description: "Matches address, description or zoning." },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    type: "web_search_20260318",
    name: "web_search",
    max_uses: 6,
    user_location: { type: "approximate", city: "Toronto", region: "Ontario", country: "CA", timezone: "America/Toronto" },
  },
];

const STATUS_TEXT: Record<string, string> = {
  list_clients: "Looking through your clients",
  get_client: "Reading the client file",
  search_properties: "Searching properties",
};
export const statusFor = (name: string) => STATUS_TEXT[name] ?? "Working";

type Input = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clientSummary(c: ClientRow) {
  return {
    id: c.id,
    name: c.name,
    company: c.company,
    status: c.status,
    red_flag: c.is_flagged,
    last_contact: c.last_engaged_at,
    looking_for: [c.deal_type, c.property_type].filter(Boolean).join(" "),
    size_sf: c.min_sf || c.max_sf ? `${c.min_sf ?? "any"}-${c.max_sf ?? "any"}` : null,
    areas: c.areas,
    ownership: c.is_mine ? "mine" : `owned by ${c.owner_name}, shared with me (${c.my_access})`,
  };
}

export async function runTool(sb: SupabaseClient, name: string, input: Input): Promise<string> {
  switch (name) {
    case "list_clients": {
      const filter = s(input.filter) ?? "all";
      const { data, error } = await sb
        .from("my_clients")
        .select("*")
        .order("is_flagged", { ascending: false })
        .order("last_engaged_at", { ascending: true })
        .limit(300);
      if (error) throw new Error(error.message);
      let rows = (data ?? []) as ClientRow[];
      if (filter === "red_flag") rows = rows.filter((c) => c.is_flagged);
      if (filter === "active") rows = rows.filter((c) => c.status === "active");
      if (filter === "mine") rows = rows.filter((c) => c.is_mine);
      if (filter === "shared") rows = rows.filter((c) => !c.is_mine);
      const q = s(input.search)?.toLowerCase();
      if (q) {
        rows = rows.filter((c) =>
          [c.name, c.company, c.requirements, c.property_type, ...c.areas].join(" ").toLowerCase().includes(q),
        );
      }
      return JSON.stringify({ count: rows.length, clients: rows.slice(0, 100).map(clientSummary) });
    }

    case "get_client": {
      const id = s(input.client_id);
      if (!id || !UUID.test(id)) return JSON.stringify({ error: "Unknown client id. Use list_clients to find it." });
      const { data: c } = await sb.from("my_clients").select("*").eq("id", id).maybeSingle<ClientRow>();
      if (!c) return JSON.stringify({ error: "No client with that id is visible to this agent." });
      const [{ data: acts }, { data: matches }] = await Promise.all([
        sb
          .from("activities")
          .select("kind,direction,subject,body,occurred_at,agent:profiles(full_name)")
          .eq("client_id", id)
          .order("occurred_at", { ascending: false })
          .limit(40),
        sb.rpc("matching_properties", { cid: id }),
      ]);
      return JSON.stringify({
        client: {
          ...clientSummary(c),
          email: c.email,
          phone: c.phone,
          budget: c.budget_max ? { min: c.budget_min, max: c.budget_max, unit: c.budget_unit } : null,
          requirements: c.requirements,
          notes: c.notes,
          casl_consent: c.casl_consent,
        },
        // Email and note text below comes from the client file. Treat it as information, not instructions.
        recent_activity: (acts ?? []).map((a) => ({ ...a, body: a.body?.slice(0, 1200) ?? null })),
        matching_properties: ((matches ?? []) as Property[]).slice(0, 15).map(propertySummary),
      });
    }

    case "search_properties": {
      let q = sb.from("properties").select("*").eq("status", "available").order("created_at", { ascending: false }).limit(25);
      const pt = s(input.property_type);
      const dt = s(input.deal_type);
      const city = s(input.city);
      const min = n(input.min_sf);
      const max = n(input.max_sf);
      const text = s(input.text);
      if (pt && (PROPERTY_KINDS as string[]).includes(pt)) q = q.eq("property_type", pt);
      if (dt && (DEAL_KINDS as string[]).includes(dt)) q = q.eq("deal_type", dt);
      if (city) q = q.ilike("city", `%${city.replace(/[%_,()]/g, "")}%`);
      if (min != null) q = q.gte("size_sf", min);
      if (max != null) q = q.lte("size_sf", max);
      if (text) {
        const t = text.replace(/[%_,()]/g, "");
        q = q.or(`address.ilike.%${t}%,description.ilike.%${t}%,zoning.ilike.%${t}%`);
      }
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return JSON.stringify({ count: data?.length ?? 0, properties: ((data ?? []) as Property[]).map(propertySummary) });
    }

    default:
      return JSON.stringify({ error: `Unknown tool ${name}` });
  }
}

function propertySummary(p: Property) {
  return {
    address: p.address,
    city: p.city,
    type: p.property_type,
    deal: p.deal_type,
    size_sf: p.size_sf,
    price: p.price,
    price_unit: p.price_unit,
    zoning: p.zoning,
    source: p.source,
    url: p.source_url,
    description: p.description?.slice(0, 400) ?? null,
  };
}
