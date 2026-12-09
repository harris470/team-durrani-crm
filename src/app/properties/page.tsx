import Shell from "@/components/Shell";
import { createProperty } from "@/app/actions";
import { requireUser } from "@/lib/supabase/server";
import { money, sf } from "@/lib/format";
import { DEAL_KINDS, PROPERTY_KINDS, label, type Property } from "@/lib/types";

const SOURCES = [
  ["manual", "Manual / pocket listing"],
  ["mls", "MLS (REALM)"],
  ["website", "teamdurrani.com"],
  ["off_market", "Off-market"],
] as const;

export default async function Properties() {
  const { sb, user } = await requireUser();
  const [{ data: me }, { data }] = await Promise.all([
    sb.from("profiles").select("full_name").eq("id", user.id).single(),
    sb.from("properties").select("*").order("created_at", { ascending: false }).limit(200),
  ]);
  const props = (data ?? []) as Property[];
  return (
    <Shell name={me?.full_name ?? ""} active="/properties">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start">
        <section className="grid gap-3 sm:grid-cols-2">
          {props.length === 0 && <p className="text-mute">No properties yet. Add one with the form.</p>}
          {props.map((p) => (
            <article key={p.id} className="panel">
              <span className="tag">{SOURCES.find((s) => s[0] === p.source)?.[1]}</span>
              <span className="tag">{label(p.property_type)}</span>
              <h3 className="text-lg mt-2">{p.address}</h3>
              <p className="text-sm text-mute">
                {[p.city, label(p.deal_type), sf(p.size_sf), money(p.price, p.price_unit), p.zoning && `Zoning ${p.zoning}`]
                  .filter((s) => s && s !== "—")
                  .join(" · ")}
              </p>
              {p.description && <p className="text-sm mt-2">{p.description}</p>}
              {p.source_url && <a className="text-sm underline" href={p.source_url} target="_blank" rel="noreferrer">Source</a>}
            </article>
          ))}
        </section>
        <section className="panel">
          <h2 className="text-lg">Add a property</h2>
          <form action={createProperty}>
            <label className="lbl" htmlFor="address">Address *</label>
            <input id="address" name="address" required className="field" />
            <label className="lbl" htmlFor="city">City</label>
            <input id="city" name="city" placeholder="Vaughan" className="field" />
            <label className="lbl" htmlFor="source">Source</label>
            <select id="source" name="source" className="field">
              {SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="lbl" htmlFor="property_type">Type</label>
                <select id="property_type" name="property_type" className="field">
                  {PROPERTY_KINDS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
                </select>
              </div>
              <div>
                <label className="lbl" htmlFor="deal_type">Deal</label>
                <select id="deal_type" name="deal_type" className="field">
                  {DEAL_KINDS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="lbl" htmlFor="size_sf">Size (sf)</label>
                <input id="size_sf" name="size_sf" inputMode="numeric" className="field" />
              </div>
              <div>
                <label className="lbl" htmlFor="price">Price</label>
                <input id="price" name="price" inputMode="decimal" className="field" />
              </div>
              <div>
                <label className="lbl" htmlFor="price_unit">Unit</label>
                <select id="price_unit" name="price_unit" className="field">
                  <option value="total">Total $</option>
                  <option value="psf_net">psf net</option>
                  <option value="psf_gross">psf gross</option>
                </select>
              </div>
            </div>
            <label className="lbl" htmlFor="zoning">Zoning</label>
            <input id="zoning" name="zoning" placeholder="E 1.0" className="field" />
            <label className="lbl" htmlFor="source_url">Link</label>
            <input id="source_url" name="source_url" type="url" className="field" />
            <label className="lbl" htmlFor="description">Description</label>
            <textarea id="description" name="description" rows={3} className="field" />
            <button className="btn btn-pri mt-4">Add property</button>
          </form>
        </section>
      </div>
    </Shell>
  );
}
