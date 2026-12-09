import { Link, useParams } from "wouter";
import { motion } from "framer-motion";
import { ArrowRight, Box, MapPin, Globe } from "lucide-react";
import {
  getGetImpactSummaryQueryKey, getListMissionsQueryKey, getListRecentDonationsQueryKey,
  useGetImpactSummary, useGetOrganization, useListMissions, useListRecentDonations,
} from "@workspace/api-client-react";
import heroImg from "@assets/generated_images/hero_maghrib.jpg";
import { Page } from "@/components/site-shell";
import { CountUp, SampleBadge, SampleNotice, ErrorState, Eyebrow, MissionCard, ProgressBar, Reveal, Sk } from "@/components/bits";
import { DonorFeed } from "@/components/donor-feed";
import { assetUrl, money, usePageMeta } from "@/lib/format";
import NotFound from "@/pages/not-found";

export default function OrgHome() {
  const { orgSlug = "" } = useParams<{ orgSlug: string }>();
  const orgQ = useGetOrganization(orgSlug);
  const org = orgQ.data;
  const impactQ = useGetImpactSummary(orgSlug, { query: { enabled: !!orgSlug, queryKey: getGetImpactSummaryQueryKey(orgSlug) } });
  const missionsQ = useListMissions(orgSlug, undefined, { query: { enabled: !!orgSlug, queryKey: getListMissionsQueryKey(orgSlug) } });
  const recentQ = useListRecentDonations(orgSlug, { limit: 8 }, { query: { enabled: !!orgSlug, queryKey: getListRecentDonationsQueryKey(orgSlug, { limit: 8 }) } });
  usePageMeta(org?.name ?? "Masjid", org?.tagline);

  if (orgQ.isError && (orgQ.error as { status?: number } | null)?.status === 404) return <NotFound />;
  if (orgQ.isError) return <Page><ErrorState onRetry={() => orgQ.refetch()} /></Page>;

  const impact = impactQ.data;
  const operating = (missionsQ.data ?? []).filter((m) => m.kind === "operating" && m.isActive);
  const capital = (missionsQ.data ?? []).filter((m) => m.kind === "capital" && m.isActive);

  return (
    <Page overlay orgSlug={orgSlug} orgName={org?.shortName}>
      <section className="relative min-h-[88dvh] overflow-hidden maghrib text-[hsl(38_40%_94%)]">
        <motion.img src={assetUrl(org?.heroImageUrl) ?? heroImg} alt="" className="absolute inset-0 h-full w-full object-cover" initial={{ scale: 1.08, opacity: 0 }} animate={{ scale: 1, opacity: 0.75 }} transition={{ duration: 2.6 }} />
        <div className="absolute inset-0 bg-gradient-to-t from-[hsl(218_60%_8%/.95)] via-[hsl(218_55%_10%/.35)] to-[hsl(218_60%_8%/.6)]" />
        {!org?.heroImageUrl && <p className="absolute bottom-3 right-4 z-10 font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">Illustrative image, not a photo of IAA</p>}
        <div className="relative mx-auto flex min-h-[88dvh] max-w-7xl flex-col justify-end px-5 pb-16 pt-28 md:px-8">
          {org ? (
            <>
              <div className="rise flex flex-wrap items-center gap-3 text-sm text-white/70">
                {org.logoUrl && <img src={assetUrl(org.logoUrl)} alt="" className="h-10 w-10 rounded-full bg-white/10 object-contain p-1" />}
                <MapPin className="h-4 w-4" /> {org.address || `${org.city}, ${org.state}`}
                {org.isDemoData && <SampleBadge dark />}
              </div>
              <h1 className="rise mt-4 max-w-4xl text-[clamp(2.6rem,7vw,6.5rem)] font-light leading-[0.95]" style={{ animationDelay: ".15s" }}>{org.name}</h1>
              <p className="rise mt-5 max-w-xl text-lg text-white/75" style={{ animationDelay: ".3s" }}>{org.tagline}</p>
              <div className="rise mt-8 flex flex-wrap gap-3" style={{ animationDelay: ".45s" }}>
                <Link href={`/${orgSlug}/explore`} data-testid="link-org-explore" className="group flex items-center gap-2 rounded-full bg-[hsl(38_60%_90%)] px-6 py-3.5 font-semibold text-[hsl(218_50%_12%)]">
                  <Box className="h-4 w-4" /> Walk through {org.shortName} in 3D
                </Link>
                <Link href={`/${orgSlug}/donate`} data-testid="link-org-give" className="rounded-full bg-accent px-6 py-3.5 font-semibold text-accent-foreground">Give now</Link>
              </div>
            </>
          ) : (
            <div className="space-y-4"><Sk className="h-6 w-48 bg-white/10" /><Sk className="h-24 w-full max-w-3xl bg-white/10" /></div>
          )}
        </div>
      </section>

      {/* FUNDS */}
      <section className="mx-auto max-w-7xl px-5 py-20 md:px-8">
        {org?.isDemoData && <div className="mb-10"><SampleNotice text={org.demoDisclaimer} /></div>}
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
          <Reveal>
            <Eyebrow>Operating fund</Eyebrow>
            <h2 className="mt-2 text-3xl md:text-4xl">What it takes to keep the doors open this year</h2>
            {impact ? (
              <div className="mt-8">
                <div className="flex flex-wrap items-baseline gap-x-4">
                  <span className="font-display text-7xl font-light md:text-8xl" data-testid="text-operating-raised"><CountUp value={impact.operating.raisedCents} /></span>
                  <span className="text-xl text-muted-foreground">of {money(impact.operating.goalCents)}</span>
                </div>
                <ProgressBar className="mt-6" tall raised={impact.operating.raisedCents} goal={impact.operating.goalCents} />
                <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm text-muted-foreground">
                  <span><b className="text-foreground">{impact.operating.percent.toFixed(1)}%</b> funded</span>
                  <span><b className="text-foreground">{impact.donorCount}</b> donors</span>
                  <span><b className="text-foreground">{money(impact.monthlyRecurringCents)}</b>/month in pledges</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{money(impact.annualizedRecurringCents)} annualized pledges (not yet received) are not counted in the raised total.</p>
              </div>
            ) : impactQ.isError ? <ErrorState onRetry={() => impactQ.refetch()} /> : <Sk className="mt-8 h-40" />}
          </Reveal>
          <Reveal delay={0.1}>
            <div className="h-full rounded-3xl border border-accent/40 bg-[linear-gradient(160deg,hsl(36_60%_92%),hsl(33_50%_86%))] p-8">
              <Eyebrow className="!text-[hsl(28_50%_35%)]">Capital project · separate fund</Eyebrow>
              {capital[0] ? (
                <>
                  <h3 className="mt-2 text-3xl">{capital[0].title}</h3>
                  <p className="mt-2 text-sm text-foreground/70">{capital[0].summary}</p>
                </>
              ) : <h3 className="mt-2 text-3xl">Capital campaign</h3>}
              {impact && (
                <>
                  <div className="mt-6 font-display text-5xl"><CountUp value={impact.capital.raisedCents} /></div>
                  <ProgressBar className="mt-4" tone="accent" tall raised={impact.capital.raisedCents} goal={impact.capital.goalCents} />
                  <p className="mt-2 text-sm text-foreground/60">of {money(impact.capital.goalCents)} · never combined with the operating fund</p>
                </>
              )}
              {capital[0] && <Link href={`/${orgSlug}/missions/${capital[0].slug}`} className="mt-6 inline-flex items-center gap-2 font-semibold text-[hsl(28_60%_32%)]">See the project <ArrowRight className="h-4 w-4" /></Link>}
            </div>
          </Reveal>
        </div>
      </section>

      {/* STORY */}
      {org && (
        <section className="relative overflow-hidden tile-blue py-24 text-[hsl(38_40%_94%)]">
          <div className="absolute inset-0 girih" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-5 md:grid-cols-[1fr_1.4fr] md:px-8">
            <Reveal><div className="eyebrow text-amber-200/70">Our story</div><h2 className="mt-3 text-5xl font-light">A house built by the people who pray in it.</h2></Reveal>
            <Reveal delay={0.1}>
              <p className="whitespace-pre-line text-lg leading-relaxed text-white/75">{org.description}</p>
              {org.websiteUrl && <a href={org.websiteUrl} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-amber-200"><Globe className="h-4 w-4" /> Visit the {org.shortName} website</a>}
            </Reveal>
          </div>
        </section>
      )}

      {/* MISSIONS */}
      <section className="mx-auto max-w-7xl px-5 py-24 md:px-8">
        <div className="flex items-end justify-between gap-4">
          <div><Eyebrow>Missions</Eyebrow><h2 className="mt-2 text-4xl">Choose what you keep running</h2></div>
          <Link href={`/${orgSlug}/missions`} className="hidden items-center gap-2 text-sm font-semibold text-primary md:flex" data-testid="link-all-missions">All missions <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {missionsQ.isLoading && Array.from({ length: 3 }).map((_, i) => <Sk key={i} className="h-80" />)}
          {operating.slice(0, 5).map((m, i) => (
            <div key={m.id} className={i === 0 ? "md:col-span-2" : ""}><MissionCard m={m} orgSlug={orgSlug} index={i} feature={i === 0} /></div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-[1fr_1.2fr] md:px-8">
        <Reveal>
          <Eyebrow>Recent gifts</Eyebrow>
          <h2 className="mt-2 text-4xl">Your neighbours, this week</h2>
          <p className="mt-3 text-muted-foreground">First names only, or Anonymous. Emails are never shown.</p>
          <Link href={`/${orgSlug}/impact`} className="mt-6 inline-flex items-center gap-2 font-semibold text-primary">Open the impact ledger <ArrowRight className="h-4 w-4" /></Link>
        </Reveal>
        <DonorFeed items={recentQ.data} loading={recentQ.isLoading} />
      </section>
    </Page>
  );
}
