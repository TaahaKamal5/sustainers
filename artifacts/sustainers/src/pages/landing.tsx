import { Link } from "wouter";
import { motion } from "framer-motion";
import { ArrowRight, Droplets, Lightbulb, BookOpen, Car, MonitorPlay, MapPin } from "lucide-react";
import { getGetImpactSummaryQueryKey, useGetImpactSummary, useListOrganizations } from "@workspace/api-client-react";
import heroImg from "@assets/generated_images/hero_maghrib.jpg";
import wuduImg from "@assets/generated_images/wudu.jpg";
import hallImg from "@assets/generated_images/prayer_hall.jpg";
import { Page } from "@/components/site-shell";
import { CountUp, SampleBadge, ErrorState, Eyebrow, ProgressBar, Reveal, Sk } from "@/components/bits";
import { assetUrl, usePageMeta } from "@/lib/format";

const KEEPS = [
  { icon: Droplets, t: "The water for wudu", d: "Every tap that greets a worshipper before prayer, five times a day." },
  { icon: Lightbulb, t: "The lights in the prayer hall", d: "Fajr in winter dark, taraweeh until midnight, every night of Ramadan." },
  { icon: BookOpen, t: "The classrooms", d: "Weekend school, Quran circles, the youth halaqa on Friday nights." },
  { icon: Car, t: "The parking lot", d: "Striping, lighting, and the patience of volunteers at Jumuah." },
];

export default function Landing() {
  usePageMeta("Sustain the spaces that sustain us", "Sustainers lets a community walk through its own masjid in 3D and see exactly which room, utility and upkeep each gift keeps running.");
  const orgsQ = useListOrganizations();
  const featured = orgsQ.data?.find((o) => o.isFeatured) ?? orgsQ.data?.[0];
  const slug = featured?.slug ?? "";
  const impactQ = useGetImpactSummary(slug, { query: { enabled: !!slug, queryKey: getGetImpactSummaryQueryKey(slug) } });
  const impact = impactQ.data;

  return (
    <Page overlay orgSlug={undefined}>
      {/* HERO */}
      <section className="relative min-h-[100dvh] overflow-hidden maghrib text-[hsl(38_40%_94%)]">
        <motion.img
          src={heroImg}
          alt="Illustration of a beige stone masjid with a blue-tiled entrance at dusk"
          className="absolute inset-0 h-full w-full object-cover"
          initial={{ scale: 1.12, opacity: 0 }}
          animate={{ scale: 1, opacity: 0.8 }}
          transition={{ duration: 3.2, ease: [0.2, 0.7, 0.2, 1] }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(218_60%_8%/.75)] via-[hsl(218_55%_10%/.25)] to-[hsl(218_55%_8%/.92)]" />
        <p className="absolute bottom-3 right-4 z-10 font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">Illustrative image, not a photo of IAA</p>
        <div className="relative mx-auto flex min-h-[100dvh] max-w-7xl flex-col justify-end px-5 pb-20 pt-32 md:px-8">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6, duration: 1 }} className="eyebrow mb-6 text-amber-200/80">
            A fundraising platform for masjids
          </motion.div>
          <h1 className="max-w-5xl text-[clamp(3rem,9vw,8.5rem)] font-light leading-[0.92]">
            {["Sustain the spaces", "that sustain us."].map((line, i) => (
              <motion.span key={line} className="block" initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 + i * 0.25, duration: 1.2, ease: [0.2, 0.7, 0.2, 1] }}>
                {i === 1 ? <em className="text-[hsl(36_74%_68%)]">{line}</em> : line}
              </motion.span>
            ))}
          </h1>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6, duration: 1 }} className="mt-10 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <p className="max-w-md text-lg text-white/75">See where you give. Experience what you sustain. Walk through your masjid, room by room, and choose what your gift keeps running.</p>
            {featured && (
              <div className="flex flex-wrap gap-3">
                <Link href={`/${slug}/explore`} data-testid="link-hero-explore" className="group flex items-center gap-2 rounded-full bg-[hsl(38_60%_90%)] px-6 py-3.5 font-semibold text-[hsl(218_50%_12%)]">
                  Walk the masjid <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link href={`/${slug}`} data-testid="link-hero-org" className="rounded-full border border-white/25 px-6 py-3.5 text-white/90 backdrop-blur hover:bg-white/10">
                  Visit {featured.shortName}
                </Link>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* FEATURED */}
      <section className="mx-auto max-w-7xl px-5 py-24 md:px-8">
        <Reveal>
          <Eyebrow>Now sustaining</Eyebrow>
        </Reveal>
        {orgsQ.isLoading ? (
          <Sk className="mt-6 h-[420px]" />
        ) : orgsQ.isError ? (
          <ErrorState onRetry={() => orgsQ.refetch()} />
        ) : featured ? (
          <div className="mt-6 grid gap-10 lg:grid-cols-[1.2fr_1fr]">
            <Reveal>
              <Link href={`/${slug}`} className="group relative block aspect-[4/3] overflow-hidden rounded-3xl" data-testid="card-featured-org">
                <img src={assetUrl(featured.heroImageUrl) ?? heroImg} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.6s] group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-[hsl(218_60%_8%/.85)] to-transparent" />
                <div className="absolute bottom-0 p-8 text-white">
                  <div className="flex items-center gap-2 text-sm text-white/70"><MapPin className="h-4 w-4" /> {featured.city}, {featured.state}</div>
                  <h2 className="mt-2 text-4xl md:text-5xl">{featured.name}</h2>
                  <p className="mt-2 max-w-md text-white/75">{featured.tagline}</p>
                </div>
              </Link>
            </Reveal>
            <div className="flex flex-col justify-center gap-8">
              {featured.isDemoData && <SampleBadge className="self-start" />}
              {impact ? (
                <>
                  <Reveal>
                    <Eyebrow>Operating fund · this year</Eyebrow>
                    <div className="mt-2 font-display text-6xl"><CountUp value={impact.operating.raisedCents} /></div>
                    <ProgressBar className="mt-4" tall raised={impact.operating.raisedCents} goal={impact.operating.goalCents} />
                    <p className="mt-2 text-sm text-muted-foreground">{impact.operating.percent.toFixed(1)}% of the yearly goal · {impact.operating.missionCount} missions</p>
                  </Reveal>
                  <Reveal delay={0.1}>
                    <div className="rounded-2xl border border-accent/40 bg-accent/5 p-5">
                      <Eyebrow>Separate capital project</Eyebrow>
                      <div className="mt-1 flex items-baseline justify-between">
                        <div className="font-display text-3xl"><CountUp value={impact.capital.raisedCents} /></div>
                        <div className="text-sm text-muted-foreground">of goal</div>
                      </div>
                      <ProgressBar className="mt-3" tone="accent" raised={impact.capital.raisedCents} goal={impact.capital.goalCents} />
                    </div>
                  </Reveal>
                  <p className="text-sm text-muted-foreground">{impact.donorCount} donors · {impact.monthlyDonorCount} giving monthly</p>
                </>
              ) : (
                <Sk className="h-60" />
              )}
            </div>
          </div>
        ) : (
          <p className="mt-6 text-muted-foreground">No masjids are configured yet.</p>
        )}
      </section>

      {/* WHAT A GIFT KEEPS RUNNING */}
      <section className="relative overflow-hidden tile-blue py-28 text-[hsl(38_40%_94%)]">
        <div className="absolute inset-0 girih" />
        <div className="relative mx-auto grid max-w-7xl gap-16 px-5 md:px-8 lg:grid-cols-2">
          <div>
            <Reveal><div className="eyebrow text-amber-200/70">What a gift keeps running</div></Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-4 text-5xl font-light leading-tight md:text-6xl">Not a general fund. <em className="text-[hsl(36_74%_68%)]">A specific room.</em></h2>
            </Reveal>
            <div className="mt-12 space-y-0 divide-y divide-white/10 border-y border-white/10">
              {KEEPS.map((k, i) => (
                <Reveal key={k.t} delay={i * 0.08}>
                  <div className="flex gap-5 py-6">
                    <k.icon className="mt-1 h-6 w-6 shrink-0 text-amber-300" strokeWidth={1.4} />
                    <div>
                      <div className="font-display text-2xl">{k.t}</div>
                      <p className="mt-1 text-white/60">{k.d}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
          <div className="relative hidden min-h-[560px] lg:block">
            <Reveal className="absolute right-0 top-0 w-[72%]">
              <img src={hallImg} alt="Prayer hall at evening" className="aspect-[3/4] w-full rounded-[2rem] object-cover shadow-2xl" />
            </Reveal>
            <Reveal delay={0.2} className="absolute bottom-0 left-0 w-[52%]">
              <img src={wuduImg} alt="Water for wudu" className="aspect-square w-full rounded-[2rem] border-4 border-[hsl(214_64%_22%)] object-cover shadow-2xl" />
            </Reveal>
          </div>
        </div>
      </section>

      {/* HOW */}
      <section className="mx-auto max-w-5xl px-5 py-28 md:px-8">
        <Reveal><Eyebrow>How it works</Eyebrow></Reveal>
        <div className="mt-10 space-y-16">
          {[
            ["Walk in.", "A faithful 3D model of the masjid opens in your browser. Lift the roof, step between floors, and tap a room."],
            ["Choose what you sustain.", "Each room is tied to a mission with a real goal. Give once, or keep it running monthly."],
            ["Watch it count.", "Totals come only from confirmed gifts. Monthly pledges are shown as pledges, never as money already received."],
          ].map(([t, d], i) => (
            <Reveal key={t} delay={0.05}>
              <div className={`flex flex-col gap-4 md:flex-row md:items-baseline md:gap-12 ${i % 2 ? "md:pl-24" : ""}`}>
                <div className="font-display text-7xl italic text-accent/80">{String(i + 1).padStart(2, "0")}</div>
                <div>
                  <h3 className="text-4xl">{t}</h3>
                  <p className="mt-2 max-w-lg text-lg text-muted-foreground">{d}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* LIVE */}
      {featured && (
        <section className="mx-auto max-w-7xl px-5 md:px-8">
          <Reveal>
            <div className="relative overflow-hidden rounded-[2rem] maghrib p-10 text-white md:p-16">
              <div className="absolute inset-0 girih opacity-50" />
              <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
                <div>
                  <MonitorPlay className="h-8 w-8 text-amber-300" strokeWidth={1.4} />
                  <h2 className="mt-4 text-4xl md:text-5xl">Built for the Friday fundraiser.</h2>
                  <p className="mt-3 max-w-xl text-white/70">Put the live display on the projector. Gifts appear as they are confirmed, the presenter steers the room from a phone, and a QR code brings everyone to the same page.</p>
                </div>
                <Link href={`/${slug}/live`} data-testid="link-live" className="rounded-full bg-[hsl(38_60%_90%)] px-6 py-3.5 font-semibold text-[hsl(218_50%_12%)]">
                  Open live display
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      )}
    </Page>
  );
}
