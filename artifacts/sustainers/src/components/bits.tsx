import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { motion, useInView, animate } from "framer-motion";
import * as Icons from "lucide-react";
import { AlertTriangle, ArrowUpRight, Info, RotateCw } from "lucide-react";
import type { Mission } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { money, pct, assetUrl } from "@/lib/format";

export function MissionIcon({ name, className }: { name: string; className?: string }) {
  const lib = Icons as unknown as Record<string, Icons.LucideIcon>;
  const pascal = name
    .split(/[-_ ]/)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
  const Ico = lib[name] ?? lib[pascal] ?? Icons.Sparkles;
  return <Ico className={className} strokeWidth={1.6} />;
}

export function CountUp({ value, format = (n) => money(n), className }: { value: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const prev = useRef(0);
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const c = animate(prev.current, value, {
      duration: 1.6,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    prev.current = value;
    return () => c.stop();
  }, [value, inView]);
  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {format(display)}
    </span>
  );
}

export function ProgressBar({ raised, goal, tone = "primary", className, tall }: { raised: number; goal: number; tone?: "primary" | "accent" | "light"; className?: string; tall?: boolean }) {
  const p = pct(raised, goal);
  const fill = tone === "accent" ? "bg-accent" : tone === "light" ? "bg-[hsl(38_70%_72%)]" : "bg-primary";
  return (
    <div className={cn("relative w-full overflow-hidden rounded-full", tall ? "h-3" : "h-1.5", tone === "light" ? "bg-white/15" : "bg-foreground/10", className)}>
      <motion.div
        className={cn("absolute inset-y-0 left-0 overflow-hidden rounded-full bar-sheen", fill)}
        initial={{ width: 0 }}
        whileInView={{ width: `${p}%` }}
        viewport={{ once: true }}
        transition={{ duration: 1.4, ease: [0.2, 0.7, 0.2, 1] }}
      />
    </div>
  );
}

export function PlanningBadge({ disclaimer, className, dark }: { disclaimer?: string; className?: string; dark?: boolean }) {
  return (
    <span
      title={disclaimer}
      data-testid="badge-planning"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 eyebrow !text-[0.62rem]",
        dark ? "border-amber-200/30 text-amber-100/90 bg-white/5" : "border-accent/50 text-[hsl(28_60%_32%)] bg-accent/10",
        className,
      )}
    >
      <Info className="h-3 w-3" /> Planning figures
    </span>
  );
}

export function PlanningNotice({ text, dark }: { text: string; dark?: boolean }) {
  const cleanText = text
    .replace(/^\s*demo figures:\s*/i, "")
    .replace(/\bdemo\b/gi, "planning")
    .replace(/\bsample\b/gi, "planning");
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", dark ? "border-white/10 bg-white/5 text-white/75" : "border-accent/40 bg-accent/10 text-foreground/80")}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
      <p>
        <span className="font-semibold">Planning figures. </span>
        {cleanText}
      </p>
    </div>
  );
}

export function ProvisionalTag({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border border-dashed border-current/40 px-1.5 py-0.5 eyebrow !text-[0.58rem] !tracking-[0.15em] text-[hsl(28_60%_38%)]", className)}>
      Provisional · unconfirmed layout
    </span>
  );
}

export function AnnualSustainingFact({
  goalCents,
  kind,
  compact = false,
}: {
  goalCents: number;
  kind: Mission["kind"];
  compact?: boolean;
}) {
  if (kind !== "operating" || goalCents <= 0) return null;
  const annualGiftCents = 100 * 100 * 12;
  const share = (annualGiftCents / goalCents) * 100;
  const shareLabel = share < 1 ? share.toFixed(2) : share.toFixed(1);

  return (
    <div
      className={cn(
        "rounded-xl border border-primary/10 bg-primary/[0.045]",
        compact ? "px-3 py-2.5" : "p-4",
      )}
      data-testid="annual-sustaining-fact"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground">Estimated annual cost</span>
        <span className="font-semibold tabular-nums">{money(goalCents)} / year</span>
      </div>
      <p className={cn("mt-1 text-muted-foreground", compact ? "text-xs" : "text-sm")}>
        A <span className="font-semibold text-foreground">$100/month</span> gift covers{" "}
        <span className="font-semibold text-primary">{shareLabel}%</span> of this annual cost.
      </p>
    </div>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("eyebrow text-muted-foreground", className)}>{children}</div>;
}

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.8, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function MissionCard({ m, orgSlug, index = 0, feature }: { m: Mission; orgSlug: string; index?: number; feature?: boolean }) {
  const img = assetUrl(m.imageUrl);
  return (
    <Reveal delay={index * 0.06}>
      <Link
        href={`/${orgSlug}/missions/${m.slug}`}
        data-testid={`card-mission-${m.slug}`}
        className={cn(
          "group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_24px_60px_-30px_hsl(216_60%_20%/.45)]",
          feature && "md:flex-row",
        )}
      >
        <div className={cn("relative overflow-hidden tile-blue", feature ? "md:w-2/5 aspect-[4/3] md:aspect-auto" : "aspect-[16/9]")}>
          {img ? (
            <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] group-hover:scale-105" />
          ) : (
            <div className="absolute inset-0 girih opacity-80" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[hsl(218_55%_10%/.7)] to-transparent" />
          <div className="absolute bottom-3 left-4 flex items-center gap-2 text-[hsl(38_60%_88%)]">
            <span className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-white/10 backdrop-blur">
              <MissionIcon name={m.icon} className="h-4 w-4" />
            </span>
            <span className="eyebrow !text-[0.6rem] text-white/70">{m.kind === "capital" ? "Capital project" : "Operating"}</span>
          </div>
          {m.isDemo && <PlanningBadge dark className="absolute right-3 top-3" />}
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-xl font-medium leading-tight">{m.title}</h3>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
          </div>
          <p className="text-sm text-muted-foreground line-clamp-2">{m.summary}</p>
          <AnnualSustainingFact goalCents={m.goalCents} kind={m.kind} compact />
          <div className="mt-auto space-y-2 pt-2">
            <ProgressBar raised={m.raisedCents} goal={m.goalCents} tone={m.kind === "capital" ? "accent" : "primary"} />
            <div className="flex justify-between text-sm">
              <span className="font-semibold tabular-nums" data-testid={`text-raised-${m.slug}`}>{money(m.raisedCents)}</span>
              <span className="text-muted-foreground tabular-nums">of {money(m.goalCents)} {m.kind === "operating" ? "annual cost" : "goal"} · {m.donorCount} donors</span>
            </div>
          </div>
        </div>
      </Link>
    </Reveal>
  );
}

export function ErrorState({ title = "This page could not load", detail, onRetry }: { title?: string; detail?: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-full border border-destructive/30 bg-destructive/10 text-destructive">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h2 className="text-2xl">{title}</h2>
      <p className="text-muted-foreground">{detail ?? "The connection to the masjid's records dropped for a moment. Nothing was lost."}</p>
      {onRetry && (
        <button onClick={onRetry} data-testid="button-retry" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground">
          <RotateCw className="h-4 w-4" /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-dashed bg-card/60 px-6 py-14 text-center">
      <div className="absolute inset-0 girih opacity-50" />
      <div className="relative mx-auto max-w-sm space-y-3">
        <svg viewBox="0 0 60 40" className="mx-auto h-10 w-16 text-primary/50" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M6 38V20a24 18 0 0 1 48 0v18" />
          <path d="M18 38V24a12 10 0 0 1 24 0v14" />
        </svg>
        <h3 className="text-xl">{title}</h3>
        <p className="text-sm text-muted-foreground">{detail}</p>
        {action}
      </div>
    </div>
  );
}

export function Sk({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-foreground/[0.07]", className)} />;
}
