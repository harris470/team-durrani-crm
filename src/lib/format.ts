export function ago(iso: string, now = Date.now()) {
  const h = Math.floor((now - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return "just now";
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 day ago" : `${d} days ago`;
}

export function money(n: number | null, unit: string | null) {
  if (n == null) return "";
  if (unit === "psf_net") return `$${Number(n).toFixed(2)} psf net`;
  if (unit === "psf_gross") return `$${Number(n).toFixed(2)} psf gross`;
  return n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : `$${Number(n).toLocaleString("en-CA")}`;
}

export const sf = (n: number | null) => (n == null ? "" : `${n.toLocaleString("en-CA")} sf`);

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" });
