import { DEAL_KINDS, PROPERTY_KINDS, STATUSES, label, type ClientRow } from "@/lib/types";

export default function ClientForm({
  action,
  client,
  submit,
}: {
  action: (f: FormData) => Promise<void>;
  client?: Partial<ClientRow>;
  submit: string;
}) {
  const c = client ?? {};
  return (
    <form action={action} className="grid gap-x-4 sm:grid-cols-2">
      <div>
        <label className="lbl" htmlFor="name">Name *</label>
        <input id="name" name="name" required defaultValue={c.name} className="field" />
      </div>
      <div>
        <label className="lbl" htmlFor="company">Company</label>
        <input id="company" name="company" defaultValue={c.company ?? ""} className="field" />
      </div>
      <div>
        <label className="lbl" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" defaultValue={c.email ?? ""} className="field" />
      </div>
      <div>
        <label className="lbl" htmlFor="phone">Phone</label>
        <input id="phone" name="phone" type="tel" defaultValue={c.phone ?? ""} className="field" />
      </div>
      <div>
        <label className="lbl" htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={c.status ?? "active"} className="field">
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <div>
        <label className="lbl" htmlFor="property_type">Property type</label>
        <select id="property_type" name="property_type" defaultValue={c.property_type ?? ""} className="field">
          <option value="">Any</option>
          {PROPERTY_KINDS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <div>
        <label className="lbl" htmlFor="deal_type">Lease or buy</label>
        <select id="deal_type" name="deal_type" defaultValue={c.deal_type ?? ""} className="field">
          <option value="">Either</option>
          {DEAL_KINDS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <div>
        <label className="lbl" htmlFor="areas">Areas (comma separated)</label>
        <input id="areas" name="areas" defaultValue={c.areas?.join(", ")} placeholder="Vaughan, Concord" className="field" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="lbl" htmlFor="min_sf">Min size (sf)</label>
          <input id="min_sf" name="min_sf" inputMode="numeric" defaultValue={c.min_sf ?? ""} className="field" />
        </div>
        <div>
          <label className="lbl" htmlFor="max_sf">Max size (sf)</label>
          <input id="max_sf" name="max_sf" inputMode="numeric" defaultValue={c.max_sf ?? ""} className="field" />
        </div>
      </div>
      <div className="grid grid-cols-[1fr_1fr_1.2fr] gap-3">
        <div>
          <label className="lbl" htmlFor="budget_min">Budget min</label>
          <input id="budget_min" name="budget_min" inputMode="decimal" defaultValue={c.budget_min ?? ""} className="field" />
        </div>
        <div>
          <label className="lbl" htmlFor="budget_max">Budget max</label>
          <input id="budget_max" name="budget_max" inputMode="decimal" defaultValue={c.budget_max ?? ""} className="field" />
        </div>
        <div>
          <label className="lbl" htmlFor="budget_unit">Unit</label>
          <select id="budget_unit" name="budget_unit" defaultValue={c.budget_unit ?? "total"} className="field">
            <option value="total">Total $</option>
            <option value="psf_net">$ psf net</option>
            <option value="psf_gross">$ psf gross</option>
          </select>
        </div>
      </div>
      <div className="sm:col-span-2">
        <label className="lbl" htmlFor="requirements">Requirements</label>
        <textarea id="requirements" name="requirements" rows={2} defaultValue={c.requirements ?? ""} placeholder="28 ft clear, 4+ docks, outdoor storage" className="field" />
      </div>
      <div className="sm:col-span-2">
        <label className="lbl" htmlFor="notes">Private notes</label>
        <textarea id="notes" name="notes" rows={2} defaultValue={c.notes ?? ""} className="field" />
      </div>
      {!client && (
        <div className="sm:col-span-2 mt-3">
          <label className="flex gap-3 items-center">
            <input type="checkbox" name="casl_consent" className="w-5 h-5" />
            <span>Client agreed to receive emails and texts from us (CASL consent)</span>
          </label>
          <input name="casl_source" placeholder="How consent was given, e.g. verbal on call Dec 9" className="field mt-2" />
        </div>
      )}
      <div className="sm:col-span-2 mt-4">
        <button className="btn btn-pri">{submit}</button>
      </div>
    </form>
  );
}
