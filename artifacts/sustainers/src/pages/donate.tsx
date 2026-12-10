import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Box, Check, CreditCard, EyeOff, Lock, Repeat, RotateCw, ShieldCheck, XCircle } from "lucide-react";
import {
  getGetDonationQueryKey, getGetImpactSummaryQueryKey, getListMissionsQueryKey, getListRecentDonationsQueryKey,
  useConfirmDonation, useCreateDonation, useGetDonation, useGetOrganization, useListMissions,
  type DonationReceipt,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Page } from "@/components/site-shell";
import { AnnualSustainingFact, PlanningNotice, ErrorState, MissionIcon, ProgressBar, Sk } from "@/components/bits";
import { cn } from "@/lib/utils";
import { money, usePageMeta } from "@/lib/format";

const AMOUNTS = [2500, 5000, 10000, 25000, 50000];
const STEPS = ["Mission", "Amount", "Details", "Review", "Checkout"];

export default function DonatePage() {
  const { orgSlug = "" } = useParams<{ orgSlug: string }>();
  const search = useSearch();
  const preselect = new URLSearchParams(search).get("mission");
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { data: org } = useGetOrganization(orgSlug);
  const missionsQ = useListMissions(orgSlug, undefined, { query: { enabled: !!orgSlug, queryKey: getListMissionsQueryKey(orgSlug) } });
  const missions = useMemo(() => (missionsQ.data ?? []).filter((m) => m.isActive).sort((a, b) => (a.kind === b.kind ? a.sortOrder - b.sortOrder : a.kind === "operating" ? -1 : 1)), [missionsQ.data]);
  usePageMeta(`Give · ${org?.shortName ?? ""}`, "Choose a mission, choose an amount, and see exactly what your gift sustains.");

  const [step, setStep] = useState(0);
  const [missionSlug, setMissionSlug] = useState<string | null>(preselect);
  const [frequency, setFrequency] = useState<"one_time" | "monthly">("one_time");
  const [amount, setAmount] = useState<number>(10000);
  const [custom, setCustom] = useState("");
  const [anon, setAnon] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<DonationReceipt | null>(null);
  const [failed, setFailed] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (preselect && missionsQ.data?.some((m) => m.slug === preselect)) setStep((s) => (s === 0 ? 1 : s));
  }, [preselect, missionsQ.data]);

  const mission = missions.find((m) => m.slug === missionSlug);
  const cents = custom ? Math.round(Number(custom) * 100) : amount;
  const amountOk = Number.isFinite(cents) && cents >= 100 && cents <= 100000000;
  const emailOk = !email || /\S+@\S+\.\S+/.test(email);

  const create = useCreateDonation();
  const confirm = useConfirmDonation();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: getGetImpactSummaryQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getListMissionsQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getListRecentDonationsQueryKey(orgSlug) });
  };

  const toCheckout = () => {
    if (!mission) return;
    setErr(null);
    create.mutate(
      {
        orgSlug,
        data: {
          missionId: mission.id,
          amountCents: cents,
          frequency,
          isAnonymous: anon,
          donorName: anon ? undefined : name.trim() || undefined,
          donorEmail: email.trim() || undefined,
          message: message.trim() || undefined,
        },
      },
      {
        onSuccess: (r) => {
          setPending(r);
          setFailed(false);
          setStep(4);
        },
        onError: () => setErr("We could not start this gift. Please check the details and try again."),
      },
    );
  };

  const pay = (outcome: "succeed" | "fail") => {
    if (!pending) return;
    confirm.mutate(
      { donationId: pending.id, data: { outcome } },
      {
        onSuccess: (r) => {
          if (r.status === "confirmed") {
            invalidate();
            qc.setQueryData(getGetDonationQueryKey(r.id), r);
            navigate(`/${orgSlug}/donate/${r.id}`);
          } else setFailed(true);
        },
        onError: () => setFailed(true),
      },
    );
  };

  const retry = () => {
    setFailed(false);
    setPending(null);
    toCheckout();
  };

  const canNext = [!!mission, amountOk, anon || emailOk, true][step] ?? false;

  return (
    <Page orgSlug={orgSlug} orgName={org?.shortName} footer={false}>
      <div className="relative min-h-[calc(100dvh-4rem)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:px-8 lg:grid-cols-[1fr_360px]">
          <div>
            {/* stepper */}
            <ol className="mb-10 flex items-center gap-2">
              {STEPS.map((s, i) => (
                <li key={s} className="flex flex-1 items-center gap-2">
                  <div className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs transition-colors", i < step ? "border-primary bg-primary text-primary-foreground" : i === step ? "border-accent bg-accent text-accent-foreground" : "text-muted-foreground")}>
                    {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </div>
                  <span className={cn("hidden text-xs sm:block", i === step ? "text-foreground" : "text-muted-foreground")}>{s}</span>
                  {i < STEPS.length - 1 && <div className="h-px flex-1 bg-border" />}
                </li>
              ))}
            </ol>

            {org?.isDemoData && <div className="mb-8"><PlanningNotice text={org.demoDisclaimer} /></div>}

            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}>
                {step === 0 && (
                  <div>
                    <h1 className="text-4xl md:text-5xl">What would you like to sustain?</h1>
                    {missionsQ.isError ? <ErrorState onRetry={() => missionsQ.refetch()} /> : (
                      <div className="mt-8 space-y-6">
                        {(["operating", "capital"] as const).map((kind) => {
                          const list = missions.filter((m) => m.kind === kind);
                          if (!list.length && !missionsQ.isLoading) return null;
                          return (
                            <div key={kind}>
                              <div className="eyebrow mb-3 text-muted-foreground">{kind === "operating" ? "Operating fund" : "Capital project · separate fund"}</div>
                              <div className="grid gap-3 sm:grid-cols-2">
                                {missionsQ.isLoading && <><Sk className="h-24" /><Sk className="h-24" /></>}
                                {list.map((m) => (
                                  <button key={m.id} onClick={() => { setMissionSlug(m.slug); setStep(1); }} data-testid={`button-pick-mission-${m.slug}`} className={cn("flex items-start gap-3 rounded-2xl border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-primary", missionSlug === m.slug && "border-primary ring-2 ring-primary/20")}>
                                    <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", kind === "capital" ? "bg-accent/15 text-[hsl(28_60%_35%)]" : "bg-primary/10 text-primary")}><MissionIcon name={m.icon} className="h-5 w-5" /></span>
                                    <div className="min-w-0">
                                      <div className="font-display text-lg leading-tight">{m.title}</div>
                                      <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{m.summary}</div>
                                      <div className="mt-3">
                                        <AnnualSustainingFact goalCents={m.goalCents} kind={m.kind} compact />
                                      </div>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {step === 1 && (
                  <div>
                    <h1 className="text-4xl md:text-5xl">How would you like to give?</h1>
                    <div className="mt-8 inline-grid grid-cols-2 rounded-full border bg-card p-1">
                      {(["one_time", "monthly"] as const).map((f) => (
                        <button key={f} onClick={() => setFrequency(f)} data-testid={`button-frequency-${f}`} className={cn("relative rounded-full px-6 py-2.5 text-sm font-medium", frequency === f ? "text-primary-foreground" : "text-muted-foreground")}>
                          {frequency === f && <motion.span layoutId="freq" className="absolute inset-0 rounded-full bg-primary" />}
                          <span className="relative flex items-center gap-2">{f === "monthly" && <Repeat className="h-3.5 w-3.5" />}{f === "one_time" ? "One time" : "Monthly"}</span>
                        </button>
                      ))}
                    </div>
                    <div className="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-5">
                      {AMOUNTS.map((a) => (
                        <motion.button whileTap={{ scale: 0.95 }} key={a} onClick={() => { setAmount(a); setCustom(""); }} data-testid={`button-amount-${a}`} className={cn("rounded-2xl border bg-card py-5 font-display text-2xl transition", !custom && amount === a ? "border-primary bg-primary text-primary-foreground shadow-lg" : "hover:border-primary")}>
                          {money(a)}
                        </motion.button>
                      ))}
                    </div>
                    <label className="mt-4 flex items-center gap-3 rounded-2xl border bg-card px-5 py-4 focus-within:border-primary">
                      <span className="font-display text-2xl text-muted-foreground">$</span>
                      <input inputMode="decimal" placeholder="Other amount" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9.]/g, ""))} data-testid="input-custom-amount" className="w-full bg-transparent font-display text-2xl outline-none" />
                    </label>
                    {!amountOk && custom && <p className="mt-2 text-sm text-destructive">Please enter between $1 and $1,000,000.</p>}
                    {frequency === "monthly" && amountOk && (
                      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 rounded-xl bg-muted px-4 py-3 text-sm" data-testid="text-annualized">
                        {money(cents)}/month = <b>{money(cents * 12)}/year commitment</b>. Only received payments are counted as raised.
                      </motion.p>
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div>
                    <h1 className="text-4xl md:text-5xl">A little about you</h1>
                    <label className="mt-8 flex cursor-pointer items-center justify-between rounded-2xl border bg-card p-5">
                      <span className="flex items-center gap-3"><EyeOff className="h-5 w-5 text-primary" /><span><span className="block font-medium">Give anonymously</span><span className="text-sm text-muted-foreground">You will appear as "Anonymous" everywhere.</span></span></span>
                      <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} data-testid="toggle-anonymous" className="h-5 w-5 accent-[hsl(214_64%_27%)]" />
                    </label>
                    <div className="mt-6 grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-sm text-muted-foreground">Name {anon ? "(optional)" : ""}</span>
                        <input disabled={anon} value={anon ? "" : name} onChange={(e) => setName(e.target.value)} data-testid="input-name" className="mt-1 w-full rounded-xl border bg-card px-4 py-3 outline-none focus:border-primary disabled:opacity-50" placeholder="Your name" />
                      </label>
                      <label className="block">
                        <span className="text-sm text-muted-foreground">Email for receipt (optional)</span>
                        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="input-email" className="mt-1 w-full rounded-xl border bg-card px-4 py-3 outline-none focus:border-primary" placeholder="you@example.com" />
                        {!emailOk && <span className="text-xs text-destructive">That email looks incomplete.</span>}
                      </label>
                    </div>
                    <label className="mt-4 block">
                      <span className="text-sm text-muted-foreground">A message to the community (optional)</span>
                      <textarea maxLength={280} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} data-testid="input-message" className="mt-1 w-full rounded-xl border bg-card px-4 py-3 outline-none focus:border-primary" placeholder="For my father, who swept these floors." />
                      <span className="text-xs text-muted-foreground">{message.length}/280 · emails are never shown publicly</span>
                    </label>
                  </div>
                )}

                {step === 3 && mission && (
                  <div>
                    <h1 className="text-4xl md:text-5xl">Review your gift</h1>
                    <dl className="mt-8 divide-y rounded-2xl border bg-card">
                      {[
                        ["Mission", mission.title],
                        ["Fund", mission.kind === "capital" ? "Capital project (separate)" : "Operating fund"],
                        ["Amount", `${money(cents)}${frequency === "monthly" ? " per month" : " once"}`],
                        ...(frequency === "monthly" ? [["Commitment", `${money(cents * 12)}/year (pledged, not yet received)`]] : []),
                        ["Shown as", anon ? "Anonymous" : name.trim().split(" ")[0] || "Anonymous"],
                        ...(message ? [["Message", `"${message}"`]] : []),
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-6 px-5 py-4 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
                      ))}
                    </dl>
                    {err && <p className="mt-4 text-sm text-destructive">{err}</p>}
                  </div>
                )}

                {step === 4 && pending && (
                  <div>
                    <h1 className="text-4xl md:text-5xl">Sample checkout</h1>
                    <div className="mt-8 overflow-hidden rounded-3xl border bg-card">
                      <div className="tile-blue relative p-6 text-white">
                        <div className="absolute inset-0 girih opacity-60" />
                        <div className="relative flex items-center gap-3"><ShieldCheck className="h-6 w-6 text-amber-300" /><div><div className="font-display text-xl">This is a simulated payment</div><div className="text-sm text-white/70">No card is charged and no card details are collected.</div></div></div>
                      </div>
                      <div className="space-y-5 p-6">
                        <div className="flex items-baseline justify-between"><span className="text-muted-foreground">Total today</span><span className="font-display text-4xl">{money(pending.amountCents)}</span></div>
                        <AnimatePresence mode="wait">
                          {failed ? (
                            <motion.div key="fail" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5" data-testid="status-payment-failed">
                              <div className="flex items-center gap-2 font-medium text-destructive"><XCircle className="h-5 w-5" /> The payment was declined</div>
                              <p className="mt-1 text-sm text-muted-foreground">This was a simulated decline. Nothing was recorded as raised.</p>
                              <button onClick={retry} disabled={create.isPending} data-testid="button-retry-payment" className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"><RotateCw className="h-4 w-4" /> Try again</button>
                            </motion.div>
                          ) : (
                            <motion.div key="pay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                              <button onClick={() => pay("succeed")} disabled={confirm.isPending} data-testid="button-complete-payment" className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-4 font-semibold text-primary-foreground disabled:opacity-70">
                                {confirm.isPending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Lock className="h-4 w-4" />}
                                Complete sample payment
                              </button>
                              <button onClick={() => pay("fail")} disabled={confirm.isPending} data-testid="button-simulate-decline" className="mt-3 w-full text-center text-xs text-muted-foreground underline-offset-4 hover:underline">
                                Simulate a declined payment
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground"><CreditCard className="h-3.5 w-3.5" /> Real card processing will replace this step when the masjid connects a provider.</div>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {step < 4 && (
              <div className="mt-10 flex items-center justify-between">
                <button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} data-testid="button-back" className="inline-flex items-center gap-2 text-sm text-muted-foreground disabled:opacity-0"><ArrowLeft className="h-4 w-4" /> Back</button>
                {step < 3 ? (
                  <button onClick={() => setStep(step + 1)} disabled={!canNext} data-testid="button-next" className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 font-semibold text-primary-foreground disabled:opacity-40">Continue <ArrowRight className="h-4 w-4" /></button>
                ) : (
                  <button onClick={toCheckout} disabled={create.isPending} data-testid="button-to-checkout" className="inline-flex items-center gap-2 rounded-full bg-accent px-7 py-3.5 font-semibold text-accent-foreground disabled:opacity-60">{create.isPending ? "Preparing" : "Continue to checkout"} <ArrowRight className="h-4 w-4" /></button>
                )}
              </div>
            )}
          </div>

          {/* summary */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="overflow-hidden rounded-3xl border bg-card">
              <div className="relative tile-blue p-6 text-white">
                <div className="absolute inset-0 girih opacity-60" />
                <div className="relative eyebrow text-amber-200/70">Your gift sustains</div>
                <div className="relative mt-2 font-display text-2xl">{mission?.title ?? "Choose a mission"}</div>
              </div>
              <div className="space-y-4 p-6">
                {mission && (
                  <>
                    <ProgressBar raised={mission.raisedCents} goal={mission.goalCents} tone={mission.kind === "capital" ? "accent" : "primary"} />
                    <div className="flex justify-between text-sm"><span>{money(mission.raisedCents)} raised</span><span className="text-muted-foreground">goal {money(mission.goalCents)}</span></div>
                    {mission.impactStatements[0] && <p className="border-l-2 border-accent pl-3 text-sm italic text-muted-foreground">{mission.impactStatements[0]}</p>}
                  </>
                )}
                <div className="flex items-baseline justify-between border-t pt-4"><span className="text-sm text-muted-foreground">{frequency === "monthly" ? "Monthly" : "One time"}</span><span className="font-display text-3xl">{amountOk ? money(cents) : "--"}</span></div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </Page>
  );
}

export function DonationReceiptPage() {
  const { orgSlug = "", donationId = "" } = useParams<{ orgSlug: string; donationId: string }>();
  const { data: org } = useGetOrganization(orgSlug);
  const q = useGetDonation(donationId, { query: { enabled: !!donationId, queryKey: getGetDonationQueryKey(donationId) } });
  const missionsQ = useListMissions(orgSlug, undefined, { query: { enabled: !!orgSlug, queryKey: getListMissionsQueryKey(orgSlug) } });
  const d = q.data;
  const mission = missionsQ.data?.find((m) => m.slug === d?.missionSlug);
  const firstRoom = mission?.roomKeys[0];
  usePageMeta("Thank you", "Your gift receipt.");
  return (
    <Page orgSlug={orgSlug} orgName={org?.shortName} footer={false}>
      <div className="relative min-h-[calc(100dvh-4rem)] overflow-hidden maghrib text-[hsl(38_40%_94%)]">
        <div className="absolute inset-0 girih opacity-40" />
        {q.isError ? (
          <ErrorState title="Receipt not found" onRetry={() => q.refetch()} />
        ) : !d ? (
          <div className="mx-auto max-w-xl px-5 py-24"><Sk className="h-96 bg-white/10" /></div>
        ) : (
          <div className="relative mx-auto max-w-2xl px-5 py-16 text-center">
            <Burst />
            <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 140, damping: 14, delay: 0.2 }} className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[hsl(38_60%_90%)] text-[hsl(214_64%_27%)]">
              {d.status === "confirmed" ? <Check className="h-9 w-9" strokeWidth={2.4} /> : <RotateCw className="h-8 w-8" />}
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.9 }}>
              <div className="eyebrow mt-8 text-amber-200/80">{d.status === "confirmed" ? "Gift confirmed" : `Status: ${d.status}`}</div>
              <h1 className="mt-3 text-5xl font-light md:text-6xl">{d.status === "confirmed" ? <>JazakAllahu khayran{d.donorName && !d.isAnonymous ? <>, <em>{d.donorName.split(" ")[0]}</em></> : ""}.</> : "This gift is not confirmed yet."}</h1>
              <p className="mx-auto mt-4 max-w-md text-lg text-white/75">
                {money(d.amountCents)}{d.frequency === "monthly" ? " each month" : ""} now sustains <b className="text-white">{d.missionTitle}</b>.
              </p>
              {d.frequency === "monthly" && <p className="mt-2 text-sm text-white/60">{money(d.amountCents)}/month = {money(d.annualizedCents)}/year commitment</p>}
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mx-auto mt-10 max-w-md rounded-3xl border border-white/10 bg-white/5 p-6 text-left text-sm backdrop-blur" data-testid="card-receipt">
              {[
                ["Receipt", d.id.slice(0, 12).toUpperCase()],
                ["Date", new Date(d.confirmedAt ?? d.createdAt).toLocaleString()],
                ["Shown as", d.isAnonymous ? "Anonymous" : d.donorName ?? "Anonymous"],
                ["Payment", d.isDemo ? "Sample payment; no card charged" : d.provider],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-white/10 py-2.5 last:border-0"><span className="text-white/50">{k}</span><span>{v}</span></div>
              ))}
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="mt-10 flex flex-wrap justify-center gap-3">
              <Link href={`/${orgSlug}/explore${firstRoom ? `?room=${firstRoom}` : ""}`} data-testid="link-return-explorer" className="inline-flex items-center gap-2 rounded-full bg-[hsl(38_60%_90%)] px-6 py-3.5 font-semibold text-[hsl(218_50%_12%)]"><Box className="h-4 w-4" /> Return to explorer</Link>
              <Link href={`/${orgSlug}/impact`} className="rounded-full border border-white/20 px-6 py-3.5" data-testid="link-receipt-impact">See the impact</Link>
            </motion.div>
          </div>
        )}
      </div>
    </Page>
  );
}

function Burst() {
  const rays = Array.from({ length: 16 });
  return (
    <div className="pointer-events-none absolute left-1/2 top-[6.5rem] -translate-x-1/2">
      {rays.map((_, i) => (
        <motion.span
          key={i}
          className="absolute h-1.5 w-1.5 rounded-full bg-amber-300"
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: Math.cos((i / 16) * Math.PI * 2) * 160, y: Math.sin((i / 16) * Math.PI * 2) * 160, opacity: 0, scale: 0.4 }}
          transition={{ duration: 1.6, delay: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
        />
      ))}
      <motion.span className="absolute -left-24 -top-24 h-48 w-48 rounded-full border border-amber-200/40" initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 2.2, opacity: 0 }} transition={{ duration: 1.8, delay: 0.3 }} />
    </div>
  );
}
