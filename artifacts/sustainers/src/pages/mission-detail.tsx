import { Link, useParams } from "wouter";
import { ArrowLeft, Box, Check } from "lucide-react";
import { getGetMissionQueryKey, useGetMission, useGetOrganization } from "@workspace/api-client-react";
import { Page } from "@/components/site-shell";
import { AnnualSustainingFact, CountUp, PlanningBadge, PlanningNotice, ErrorState, Eyebrow, MissionIcon, ProgressBar, ProvisionalTag, Reveal, Sk } from "@/components/bits";
import { DonorFeed } from "@/components/donor-feed";
import { assetUrl, money, pct, usePageMeta } from "@/lib/format";

export default function MissionDetailPage() {
  const { orgSlug = "", missionSlug = "" } = useParams<{ orgSlug: string; missionSlug: string }>();
  const { data: org } = useGetOrganization(orgSlug);
  const q = useGetMission(orgSlug, missionSlug, { query: { enabled: !!missionSlug, queryKey: getGetMissionQueryKey(orgSlug, missionSlug) } });
  const m = q.data;
  usePageMeta(m?.title ?? "Mission", m?.summary);
  return (
    <Page orgSlug={orgSlug} orgName={org?.shortName}>
      {q.isError ? (
        <ErrorState title="Mission not found" detail="It may have been renamed or retired." onRetry={() => q.refetch()} />
      ) : !m ? (
        <div className="mx-auto max-w-7xl space-y-6 px-5 py-16 md:px-8"><Sk className="h-10 w-60" /><Sk className="h-[380px]" /></div>
      ) : (
        <>
          <section className="relative overflow-hidden tile-blue text-[hsl(38_40%_94%)]">
            {m.imageUrl ? <img src={assetUrl(m.imageUrl)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" /> : <div className="absolute inset-0 girih" />}
            <div className="absolute inset-0 bg-gradient-to-t from-[hsl(218_60%_8%/.9)] to-transparent" />
            <div className="relative mx-auto max-w-7xl px-5 pb-14 pt-12 md:px-8">
              <Link href={`/${orgSlug}/missions`} className="inline-flex items-center gap-2 text-sm text-white/70 hover:text-white" data-testid="link-back-missions"><ArrowLeft className="h-4 w-4" /> All missions</Link>
              <div className="mt-10 flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-white/10"><MissionIcon name={m.icon} className="h-5 w-5" /></span>
                <span className="eyebrow text-amber-200/80">{m.kind === "capital" ? "Capital project · separate fund" : `Operating · ${m.campaignName}`}</span>
                {m.isDemo && <PlanningBadge dark />}
              </div>
              <h1 className="rise mt-4 max-w-4xl text-5xl font-light md:text-7xl">{m.title}</h1>
              <p className="rise mt-4 max-w-2xl text-lg text-white/75" style={{ animationDelay: ".15s" }}>{m.summary}</p>
            </div>
          </section>
          <section className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:px-8 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-12">
              {m.isDemo && org && <PlanningNotice text={org.demoDisclaimer} />}
              <Reveal><p className="whitespace-pre-line text-lg leading-relaxed text-foreground/80">{m.description}</p></Reveal>
              {m.impactStatements.length > 0 && (
                <Reveal>
                  <Eyebrow>What your gift does</Eyebrow>
                  <ul className="mt-4 divide-y border-y">
                    {m.impactStatements.map((s) => (
                      <li key={s} className="flex gap-4 py-4"><Check className="mt-1 h-4 w-4 shrink-0 text-accent" /> <span className="font-display text-xl">{s}</span></li>
                    ))}
                  </ul>
                </Reveal>
              )}
              {m.rooms.length > 0 && (
                <Reveal>
                  <Eyebrow>Where it lives in the masjid</Eyebrow>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {m.rooms.map((r) => (
                      <Link key={r.key} href={`/${orgSlug}/explore?room=${r.key}`} data-testid={`link-room-${r.key}`} className="group flex items-start gap-3 rounded-2xl border bg-card p-4 transition hover:border-primary">
                        <span className="mt-1 h-4 w-4 shrink-0 rounded" style={{ background: r.color }} />
                        <div className="flex-1">
                          <div className="font-display text-lg">{r.label}</div>
                          {r.isProvisional && <ProvisionalTag className="mt-1" />}
                          <div className="mt-2 flex items-center gap-1 text-xs text-primary"><Box className="h-3 w-3" /> View in 3D</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </Reveal>
              )}
              <div>
                <Eyebrow>Recent supporters</Eyebrow>
                <div className="mt-4"><DonorFeed items={m.recentDonations} /></div>
              </div>
            </div>
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-3xl border bg-card p-7 shadow-[0_30px_80px_-40px_hsl(216_60%_20%/.5)]">
                <div className="font-display text-6xl font-light" data-testid="text-mission-raised"><CountUp value={m.raisedCents} /></div>
                <div className="mt-1 text-muted-foreground">raised of {money(m.goalCents)} {m.kind === "operating" ? "annual cost" : "goal"}</div>
                <div className="mt-5"><AnnualSustainingFact goalCents={m.goalCents} kind={m.kind} /></div>
                <ProgressBar className="mt-5" tall raised={m.raisedCents} goal={m.goalCents} tone={m.kind === "capital" ? "accent" : "primary"} />
                <div className="mt-5 grid grid-cols-3 gap-3 border-t pt-5 text-center">
                  <div><div className="font-display text-2xl">{pct(m.raisedCents, m.goalCents).toFixed(1)}%</div><div className="text-xs text-muted-foreground">funded</div></div>
                  <div><div className="font-display text-2xl">{m.donorCount}</div><div className="text-xs text-muted-foreground">donors</div></div>
                  <div><div className="font-display text-2xl">{m.monthlyDonorCount}</div><div className="text-xs text-muted-foreground">monthly</div></div>
                </div>
                <Link href={`/${orgSlug}/donate?mission=${m.slug}`} data-testid="link-mission-give" className="mt-6 block rounded-full bg-primary py-4 text-center font-semibold text-primary-foreground transition hover:-translate-y-0.5">
                  Sustain {m.title}
                </Link>
                <p className="mt-3 text-center text-xs text-muted-foreground">Raised totals count confirmed gifts only.</p>
              </div>
            </aside>
          </section>
        </>
      )}
    </Page>
  );
}
