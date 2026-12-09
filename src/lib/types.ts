export type ClientStatus = "active" | "nurture" | "closed" | "lost";
export type PropertyKind = "industrial" | "office" | "retail" | "medical" | "investment" | "land" | "mixed_use" | "other";
export type DealKind = "lease" | "buy" | "sell" | "sublease";
export type ActivityKind = "call" | "email" | "text" | "meeting" | "note" | "property_sent" | "showing";
export type PriceUnit = "total" | "psf_net" | "psf_gross";

export interface ClientRow {
  id: string;
  owner_id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  status: ClientStatus;
  property_type: PropertyKind | null;
  deal_type: DealKind | null;
  min_sf: number | null;
  max_sf: number | null;
  budget_min: number | null;
  budget_max: number | null;
  budget_unit: PriceUnit | null;
  areas: string[];
  requirements: string | null;
  notes: string | null;
  casl_consent: boolean;
  last_engaged_at: string;
  is_flagged: boolean;
  is_mine: boolean;
  owner_name: string;
  my_access: "view" | "collaborate" | null;
  share_count: number;
}

export interface Property {
  id: string;
  source: "mls" | "website" | "off_market" | "manual";
  source_url: string | null;
  address: string;
  city: string | null;
  property_type: PropertyKind | null;
  deal_type: DealKind | null;
  size_sf: number | null;
  price: number | null;
  price_unit: PriceUnit | null;
  zoning: string | null;
  description: string | null;
  status: string;
}

export interface Activity {
  id: string;
  kind: ActivityKind;
  direction: "inbound" | "outbound" | null;
  subject: string | null;
  body: string | null;
  occurred_at: string;
  agent: { full_name: string } | null;
}

export const PROPERTY_KINDS: PropertyKind[] = ["industrial", "office", "retail", "medical", "investment", "land", "mixed_use", "other"];
export const DEAL_KINDS: DealKind[] = ["lease", "buy", "sell", "sublease"];
export const STATUSES: ClientStatus[] = ["active", "nurture", "closed", "lost"];
export const ACTIVITY_KINDS: ActivityKind[] = ["call", "email", "text", "meeting", "showing", "note"];

export const label = (s: string | null | undefined) =>
  s ? s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "—";
