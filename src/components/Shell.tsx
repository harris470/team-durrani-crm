import Link from "next/link";
import { signOut } from "@/app/actions";

const tabs = [
  { href: "/", label: "Clients" },
  { href: "/properties", label: "Properties" },
  { href: "/assistant", label: "AI assistant" },
  { href: "/settings", label: "Settings" },
];

export default function Shell({
  name,
  active,
  figures,
  children,
}: {
  name: string;
  active: string;
  figures?: { value: number; label: string; alert?: boolean }[];
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="bg-sky text-[#0b1f33] px-[max(4vw,16px)] pt-5">
        <div className="max-w-[1240px] mx-auto flex flex-wrap gap-3 items-center justify-between">
          <Link href="/" className="text-2xl sm:text-3xl font-[family-name:var(--font-display)] font-semibold">
            Team Durrani CRM
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span>Signed in as <b>{name}</b></span>
            <form action={signOut}>
              <button className="btn !bg-white/80 !border-0 text-[#10223a]">Sign out</button>
            </form>
          </div>
        </div>
        {figures && (
          <div className="max-w-[1240px] mx-auto flex flex-wrap gap-7 mt-4">
            {figures.map((f) => (
              <div key={f.label}>
                <b className={`block text-3xl font-[family-name:var(--font-display)] ${f.alert && f.value ? "text-red" : ""}`}>
                  {f.value}
                </b>
                <span className="text-sm">{f.label}</span>
              </div>
            ))}
          </div>
        )}
        <nav className="max-w-[1240px] mx-auto flex gap-1 mt-4 overflow-x-auto">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={`px-4 py-2.5 rounded-t-xl font-semibold ${active === t.href ? "bg-bg text-ink" : ""}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="max-w-[1240px] mx-auto px-[max(4vw,16px)] py-5 pb-12">{children}</main>
    </>
  );
}
