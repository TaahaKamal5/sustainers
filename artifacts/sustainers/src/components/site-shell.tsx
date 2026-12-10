import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { Show } from "@clerk/react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Wordmark({ light, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 64 64" className="h-8 w-8">
        <rect width="64" height="64" rx="16" fill={light ? "hsl(38 40% 92%)" : "hsl(214 64% 27%)"} />
        <path d="M32 9l6.5 15.5L54 31l-15.5 6.5L32 53l-6.5-15.5L10 31l15.5-6.5z" fill="none" stroke="#e3a94f" strokeWidth="2.5" />
        <path d="M22 44V31a10 10 0 0 1 20 0v13" fill="none" stroke={light ? "hsl(214 64% 27%)" : "#f3e9d8"} strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className={cn("font-display text-xl tracking-tight", light ? "text-[hsl(38_40%_94%)]" : "text-foreground")}>Sustainers</span>
    </span>
  );
}

export function SiteHeader({ orgSlug, orgName, overlay }: { orgSlug?: string; orgName?: string; overlay?: boolean }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [loc]);
  const light = overlay && !scrolled;
  const links = orgSlug
    ? [
        { href: `/${orgSlug}`, label: orgName ?? "Home" },
        { href: `/${orgSlug}/explore`, label: "Explore" },
        { href: `/${orgSlug}/missions`, label: "Missions" },
        { href: `/${orgSlug}/impact`, label: "Impact" },
      ]
    : [];
  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-all duration-500",
        scrolled ? "border-b bg-background/85 backdrop-blur-xl" : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 md:px-8">
        <Link href="/" data-testid="link-home" className="shrink-0">
          <Wordmark light={light} />
        </Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex">
          {links.map((l) => {
            const active = loc === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                data-testid={`link-nav-${l.label.toLowerCase()}`}
                className={cn(
                  "relative rounded-full px-3.5 py-1.5 text-sm transition-colors",
                  light ? "text-white/75 hover:text-white" : "text-foreground/70 hover:text-foreground",
                  active && (light ? "text-white" : "text-foreground"),
                )}
              >
                {l.label}
                {active && <motion.span layoutId="nav-dot" className="absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent" />}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto hidden items-center gap-3 md:flex">
          <Show when="signed-in">
            <Link href="/admin" data-testid="link-admin" className={cn("text-sm", light ? "text-white/75 hover:text-white" : "text-foreground/70 hover:text-foreground")}>
              Admin
            </Link>
          </Show>
          {orgSlug && (
            <Link
              href={`/${orgSlug}/donate`}
              data-testid="link-give"
              className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-foreground shadow-[0_8px_24px_-10px_hsl(33_78%_45%/.8)] transition-transform hover:-translate-y-0.5"
            >
              Give
            </Link>
          )}
        </div>
        <button className={cn("ml-auto md:hidden", light && "text-white")} onClick={() => setOpen(!open)} data-testid="button-menu" aria-label="Menu">
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <div className="border-t bg-background px-5 pb-5 md:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="block border-b py-3 text-lg font-display">
              {l.label}
            </Link>
          ))}
          <Show when="signed-in">
            <Link href="/admin" className="block border-b py-3 text-lg font-display">Admin</Link>
          </Show>
          {orgSlug && (
            <Link href={`/${orgSlug}/donate`} className="mt-4 block rounded-full bg-accent py-3 text-center font-semibold text-accent-foreground">
              Give
            </Link>
          )}
        </div>
      )}
    </header>
  );
}

export function SiteFooter({ orgSlug }: { orgSlug?: string }) {
  return (
    <footer className="relative mt-24 overflow-hidden tile-blue text-[hsl(38_40%_88%)]">
      <div className="absolute inset-0 girih opacity-60" />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-[2fr_1fr_1fr] md:px-8">
        <div className="space-y-4">
          <Wordmark light />
          <p className="max-w-sm font-display text-2xl italic text-white/90">Sustain the spaces that sustain us.</p>
          <p className="max-w-sm text-sm text-white/55">Planning figures are labeled. Annual operating costs are estimates, and pledges are shown separately. The 3D model is an approximation, not a survey.</p>
        </div>
        <div className="space-y-2 text-sm">
          <div className="eyebrow text-white/45">Visit</div>
          {orgSlug ? (
            <>
              <Link href={`/${orgSlug}/explore`} className="block text-white/80 hover:text-white">Walk the masjid</Link>
              <Link href={`/${orgSlug}/missions`} className="block text-white/80 hover:text-white">Missions</Link>
              <Link href={`/${orgSlug}/impact`} className="block text-white/80 hover:text-white">Impact ledger</Link>
            </>
          ) : (
            <Link href="/iaa" className="block text-white/80 hover:text-white">Islamic Association of Allen</Link>
          )}
        </div>
        <div className="space-y-2 text-sm">
          <div className="eyebrow text-white/45">Stewards</div>
          <Link href="/admin" data-testid="link-footer-admin" className="block text-white/80 hover:text-white">Admin portal</Link>
          <Link href="/sign-in" className="block text-white/80 hover:text-white">Sign in</Link>
        </div>
      </div>
      <div className="relative border-t border-white/10 py-5 text-center text-xs text-white/40">Sustainers · Built for communities that keep their lights on together</div>
    </footer>
  );
}

export function Page({ children, orgSlug, orgName, overlay, footer = true }: { children: ReactNode; orgSlug?: string; orgName?: string; overlay?: boolean; footer?: boolean }) {
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="min-h-[100dvh]">
      <SiteHeader orgSlug={orgSlug} orgName={orgName} overlay={overlay} />
      <motion.main initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }} className={overlay ? "" : "pt-16"}>
        {children}
      </motion.main>
      {footer && <SiteFooter orgSlug={orgSlug} />}
    </div>
  );
}
