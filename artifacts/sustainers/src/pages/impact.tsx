import { useParams } from "wouter";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, parseISO } from "date-fns";
import {
  getGetImpactSummaryQueryKey, getListRecentDonationsQueryKey,
  useGetImpactSummary, useGetOrganization, useListRecentDonations,
} from "@workspace/api-client-react";
import { Page } from "@/components/site-shell";
import { CountUp, PlanningNotice, ErrorState, Eyebrow, MissionIcon, ProgressBar, Reveal, Sk } from "@/components/bits";
import { DonorFeed } from "@/components/donor-feed";
import { compactMoney, money, timeAgo, usePageMeta } from "@/lib/format";

export default function ImpactPage() {
  const { orgSlug = "" } = useParams<{ orgSlug: string }>();
  const { data: org } = useGetOrganization(orgSlug);
  const q = useGetImpactSummary(orgSlug, { query: { enabled: !!orgSlug, queryKey: getGetImpactSummaryQueryKey(orgSlug) } });
  const recentQ = useListRecentDonations(orgSlug, { limit: 12 }, { query: { enabled: !!orgSlug, queryKey: getListRecentDonationsQueryKey(orgSlug, { limit: 12 }) } });
  usePageMeta(`Impact · ${org?.shortName ?? ""}`, "Confirmed totals, monthly pledges and the last 30 days of giving.");
  const s = q.data;
  return (
    <Page orgSlug={orgSlug} orgName={org?.shortName}>
      <section className="mx-auto max-w-7xl px-5 pb-6 pt-16 md:px-8">
        <Reveal>
          <Eyebrow>Impact ledger</Eyebrow>
          <h1 className="mt-3 text-5xl font-light md:text-7xl">Counted honestly.</h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground">Raised totals include confirmed gifts only. Pledges are listed separately. The operating fund and the capital project are never added together.</p>
        </Reveal>
        {(s?.isDemoData || org?.isDemoData) && org && <div className="mt-8"><PlanningNotice text={org.demoDisclaimer} /></div>}
      </section>
      {q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !s ? (
        <div className="mx-auto grid max-w-7xl gap-6 px-5 md:grid-cols-2 md:px-8"><Sk className="h-56" /><Sk className="h-56" /><Sk className="h-80 md:col-span-2" /></div>
      ) : (
        <>
          <section className="mx-auto grid max-w-7xl gap-6 px-5 py-8 md:grid-cols-[1.3fr_1fr] md:px-8">
            <div className="relative overflow-hidden rounded-3xl tile-blue p-8 text-white">
              <div className="absolute inset-0 girih opacity-60" />
              <div className="relative">
                <div className="eyebrow text-amber-200/70">Operating fund · raised</div>
                <div className="mt-3 font-display text-6xl font-light md:text-7xl" data-testid="text-impact-operating"><CountUp value={s.operating.raisedCents} /></div>
                <ProgressBar className="mt-6" tall tone="light" raised={s.operating.raisedCents} goal={s.operating.goalCents} />
                <div className="mt-3 flex justify-between text-sm text-white/70"><span>{s.operating.percent.toFixed(1)}% of {money(s.operating.goalCents)}</span><span>{s.operating.missionCount} missions</span></div>
              </div>
            </div>
            <div className="rounded-3xl border border-accent/40 bg-[linear-gradient(160deg,hsl(36_60%_93%),hsl(33_45%_87%))] p-8">
              <div className="eyebrow text-[hsl(28_50%_35%)]">Capital project · raised (separate)</div>
              <div className="mt-3 font-display text-5xl" data-testid="text-impact-capital"><CountUp value={s.capital.raisedCents} /></div>
              <ProgressBar className="mt-6" tall tone="accent" raised={s.capital.raisedCents} goal={s.capital.goalCents} />
              <div className="mt-3 text-sm text-foreground/60">{s.capital.percent.toFixed(1)}% of {money(s.capital.goalCents)}</div>
            </div>
          </section>
          <section className="mx-auto grid max-w-7xl grid-cols-2 gap-px overflow-hidden rounded-3xl border bg-border px-0 md:grid-cols-4" style={{ marginInline: "max(1.25rem, calc((100vw - 80rem) / 2 + 2rem))" }}>
            {[
              ["Donors", String(s.donorCount)],
              ["Gifts", String(s.donationCount)],
              ["Monthly donors", String(s.monthlyDonorCount)],
              ["Monthly pledges", `${money(s.monthlyRecurringCents)}/mo`],
            ].map(([k, v]) => (
              <div key={k} className="bg-card p-6"><div className="text-sm text-muted-foreground">{k}</div><div className="mt-1 font-display text-3xl">{v}</div></div>
            ))}
          </section>
          <p className="mx-auto mt-3 max-w-7xl px-5 text-sm text-muted-foreground md:px-8" data-testid="text-annualized-pledges">
            {money(s.annualizedRecurringCents)} in annualized pledges (not yet received). Shown for planning only; not included in any raised figure.
          </p>

          <section className="mx-auto max-w-7xl px-5 py-14 md:px-8">
            <div className="flex items-end justify-between"><div><Eyebrow>Last 30 days</Eyebrow><h2 className="mt-2 text-3xl">Confirmed gifts by day</h2></div>{s.lastDonationAt && <span className="text-sm text-muted-foreground">Last gift {timeAgo(s.lastDonationAt)}</span>}</div>
            <div className="mt-6 h-72 rounded-3xl border bg-card p-4">
              {s.daily.length === 0 ? <div className="grid h-full place-items-center text-muted-foreground">No gifts in the last 30 days yet.</div> : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={s.daily} margin={{ left: 0, right: 8, top: 10 }}>
                    <defs>
                      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(214 64% 30%)" stopOpacity={0.45} /><stop offset="100%" stopColor="hsl(214 64% 30%)" stopOpacity={0} /></linearGradient>
                    </defs>
                    <CartesianGrid stroke="hsl(34 24% 85%)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d: string) => format(parseISO(d), "MMM d")} tick={{ fontSize: 11, fill: "hsl(218 16% 40%)" }} axisLine={false} tickLine={false} minTickGap={24} />
                    <YAxis tickFormatter={(v: number) => compactMoney(v)} tick={{ fontSize: 11, fill: "hsl(218 16% 40%)" }} axisLine={false} tickLine={false} width={60} />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: "1px solid hsl(34 24% 82%)", background: "hsl(40 45% 97%)" }}
                      labelFormatter={(d: string) => format(parseISO(d), "EEEE, MMM d")}
                      formatter={(v: number, _n, item) => [`${money(v)} · ${(item.payload as { count: number }).count} gifts`, "Confirmed"]}
                    />
                    <Area type="monotone" dataKey="amountCents" stroke="hsl(214 64% 30%)" strokeWidth={2} fill="url(#g)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          <section className="mx-auto grid max-w-7xl gap-12 px-5 md:grid-cols-[1.3fr_1fr] md:px-8">
            <div>
              <Eyebrow>By mission</Eyebrow>
              <div className="mt-4 space-y-8">
                {(["operating", "capital"] as const).map((kind) => (
                  <div key={kind}>
                    <div className="mb-2 text-sm font-semibold">{kind === "operating" ? "Operating fund" : "Capital project (separate)"}</div>
                    <ul className="divide-y rounded-2xl border bg-card">
                      {s.missions.filter((m) => m.kind === kind).map((m) => (
                        <li key={m.missionId} className="p-4" data-testid={`row-mission-${m.slug}`}>
                          <div className="flex items-center gap-3">
                            <MissionIcon name={m.icon} className="h-4 w-4 text-primary" />
                            <span className="flex-1 font-medium">{m.title}</span>
                            <span className="text-sm tabular-nums">{money(m.raisedCents)} <span className="text-muted-foreground">/ {money(m.goalCents)}</span></span>
                          </div>
                          <ProgressBar className="mt-3" raised={m.raisedCents} goal={m.goalCents} tone={kind === "capital" ? "accent" : "primary"} />
                          <div className="mt-1.5 text-xs text-muted-foreground">{m.percent.toFixed(1)}% · {m.donorCount} donors</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <Eyebrow>Recent gifts</Eyebrow>
              <div className="mt-4"><DonorFeed items={recentQ.data} loading={recentQ.isLoading} limit={12} /></div>
            </div>
          </section>
        </>
      )}
    </Page>
  );
}
