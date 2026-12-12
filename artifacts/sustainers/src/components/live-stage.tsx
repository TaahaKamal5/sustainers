import { lazy, Suspense, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import type { ImpactSummary, LiveState, Mission, Organization, PublicDonation, Scene } from "@workspace/api-client-react";
import { CountUp, MissionIcon } from "@/components/bits";
import { cn } from "@/lib/utils";
import { BASE, money, pct, timeAgo } from "@/lib/format";
import type { CameraGoal } from "@/components/three/mosque-scene";
import { tourView } from "@/components/three/mosque-footprint";
import { iaaInteriorLayout } from "@/components/three/iaa-interior-layout";
import { buildCampaignTour, orderedOperatingMissions } from "@/lib/campaign-display";

const MosqueScene = lazy(() => import("@/components/three/mosque-scene"));

export type LiveData = {
  state: LiveState;
  org?: Organization;
  impact?: ImpactSummary;
  recent?: PublicDonation[];
  missions?: Mission[];
  scene?: Scene;
};

export function LiveStage({ state, org, impact, recent = [], missions = [], scene: sourceScene, preview }: LiveData & { preview?: boolean }) {
  const scene = useMemo(() => sourceScene && iaaInteriorLayout(sourceScene), [sourceScene]);
  const operatingMissions = useMemo(() => orderedOperatingMissions(missions), [missions]);
  const mission = operatingMissions.find((m) => m.slug === state.missionSlug) ?? operatingMissions[0];
  const operatingSlugs = useMemo(() => new Set(operatingMissions.map((m) => m.slug)), [operatingMissions]);
  const operatingRecent = recent.filter((donation) => operatingSlugs.has(donation.missionSlug));
  const donationMissionSlug = operatingSlugs.has(state.missionSlug ?? "") ? state.missionSlug : "general-operations";
  const donateUrl = `${window.location.origin}${BASE}/${state.organizationSlug}/donate?mission=${donationMissionSlug}`;
  const tour = useMemo(() => scene ? buildCampaignTour(scene, operatingMissions) : [], [scene, operatingMissions]);
  const stop = state.tourStopIndex != null ? tour[state.tourStopIndex % Math.max(1, tour.length)] : undefined;
  const stopMissions = stop?.missionSlugs
    .map((slug) => operatingMissions.find((candidate) => candidate.slug === slug))
    .filter((candidate): candidate is Mission => !!candidate) ?? [];
  const stopRaisedCents = stopMissions.reduce((total, candidate) => total + candidate.raisedCents, 0);
  const stopGoalCents = stopMissions.reduce((total, candidate) => total + candidate.goalCents, 0);
  const goal: CameraGoal | null = scene && stop ? { key: `live-${stop.id}`, ...tourView(scene, stop) } : null;
  const levelOf = (k: string | null | undefined) => scene?.floors.find((f) => f.key === k)?.level ?? null;


  return (
    <div className="relative h-full w-full overflow-hidden maghrib text-[hsl(38_40%_94%)]" style={{ containerType: "size" }}>
      <div className="absolute inset-0 girih opacity-30" />
      {state.mode === "tour" && scene && !preview && (
        <Suspense fallback={null}>
          <div className="absolute inset-0">
            <MosqueScene
              scene={scene}
              mode={stop?.mode ?? "exterior"}
              roofOff={stop?.mode === "interior"}
              floorLevel={stop?.mode === "interior" ? levelOf(stop?.floorKey) : null}
              selectedRoom={stop?.roomKey ?? null}
              hoveredRoom={null}
              goal={goal}
              autoRotate={!stop}
              interactive={false}
              showHotspots={false}
            />
          </div>
        </Suspense>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${state.version}-${state.mode}`}
          initial={{ opacity: 0, y: 30, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -20, filter: "blur(6px)" }}
          transition={{ duration: 1, ease: [0.2, 0.7, 0.2, 1] }}
          className={cn("absolute inset-0 flex flex-col justify-center", preview ? "px-[5%]" : "px-[7cqw]", state.mode === "tour" && "pointer-events-none justify-end pb-[8cqh]")}
        >
          {state.mode === "overview" && impact && (
            <div className="max-w-[85cqw]">
                <div className={cn("eyebrow text-amber-200/70", preview && "!text-[8px]")}>{state.headline ?? `${org?.shortName ?? ""} operating fund`}</div>
                <div className={"mt-[1cqh] font-display text-[9cqw] font-light leading-none"}><CountUp value={impact.operating.raisedCents} /></div>
                <div className="mt-[3cqh] h-[1.4cqh] overflow-hidden rounded-full bg-white/10"><motion.div className="h-full rounded-full bg-[hsl(38_70%_72%)]" initial={{ width: 0 }} animate={{ width: `${impact.operating.percent}%` }} transition={{ duration: 2 }} /></div>
                <div className={"mt-[2cqh] text-[1.6cqw] text-white/70"}>{impact.operating.percent.toFixed(1)}% of {money(impact.operating.goalCents)} operating costs</div>
            </div>
          )}

          {state.mode === "mission" && mission && (
            <div className="max-w-[70cqw]">
              <div className="flex items-center gap-[1cqw] text-amber-200/80">
                <MissionIcon name={mission.icon} className={preview ? "h-4 w-4" : "h-[3cqw] w-[3cqw]"} />
                <span className={cn("eyebrow", preview && "!text-[8px]")}>Operating campaign</span>
              </div>
              <h1 className={"mt-[2cqh] text-[6cqw] font-light leading-[0.95]"}>{state.headline ?? mission.title}</h1>
              <p className={"mt-[2cqh] max-w-[55cqw] text-[1.6cqw] text-white/70"}>{state.message ?? mission.summary}</p>
              <div className="mt-[4cqh] flex items-baseline gap-[2cqw]">
                <span className={"font-display text-[5cqw]"}><CountUp value={mission.raisedCents} /></span>
                <span className={"text-[2.2cqw] text-white/85"}>of annual goal {money(mission.goalCents)}</span>
              </div>
              <div className="mt-[2cqh] h-[1.2cqh] max-w-[55cqw] overflow-hidden rounded-full bg-white/10"><motion.div className="h-full rounded-full bg-[hsl(38_70%_72%)]" initial={{ width: 0 }} animate={{ width: `${pct(mission.raisedCents, mission.goalCents)}%` }} transition={{ duration: 2 }} /></div>
            </div>
          )}

          {state.mode === "goal" && impact && (
            <div className="flex items-center gap-[6cqw]">
              <div className="relative h-[70cqh] w-[7cqw] max-w-[110px] overflow-hidden rounded-full border-2 border-amber-200/30 bg-white/5">
                <motion.div className="absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-[hsl(33_78%_50%)] to-[hsl(40_85%_75%)]" initial={{ height: 0 }} animate={{ height: `${impact.operating.percent}%` }} transition={{ duration: 3, ease: [0.2, 0.7, 0.2, 1] }} />
                {[25, 50, 75].map((t) => <div key={t} className="absolute inset-x-0 h-px bg-white/20" style={{ bottom: `${t}%` }} />)}
              </div>
              <div>
                <div className={cn("eyebrow text-amber-200/70", preview && "!text-[8px]")}>{state.headline ?? "The operating goal"}</div>
                <div className={"mt-[1cqh] font-display text-[11cqw] font-light leading-none"}>{impact.operating.percent.toFixed(1)}%</div>
                <div className={"mt-[2cqh] text-[2cqw] text-white/75"}><CountUp value={impact.operating.raisedCents} /> of {money(impact.operating.goalCents)}</div>
                <div className={"mt-[1cqh] text-[1.4cqw] text-amber-200/80"}>{money(Math.max(0, impact.operating.goalCents - impact.operating.raisedCents))} to go</div>
              </div>
            </div>
          )}

          {state.mode === "thank_you" && (
            <div className="text-center">
              <div className={cn("eyebrow text-amber-200/70", preview && "!text-[8px]")}>{org?.name}</div>
              <h1 className={"mt-[2cqh] text-[8cqw] font-light leading-none"}>{state.headline ?? <>JazakAllahu <em className="text-[hsl(36_74%_68%)]">khayran</em></>}</h1>
              <p className={"mx-auto mt-[3cqh] max-w-[60cqw] text-[1.8cqw] text-white/75"}>{state.message ?? "To every family who gave tonight. The lights stay on because of you."}</p>
            </div>
          )}

          {state.mode === "message" && (
            <div className="max-w-[75cqw]">
              <h1 className={"text-[6.5cqw] font-light leading-[1]"}>{state.headline ?? "Sustain the spaces that sustain us."}</h1>
              {state.message && <p className={"mt-[3cqh] text-[2cqw] leading-relaxed text-white/75"}>{state.message}</p>}
            </div>
          )}

          {state.mode === "tour" && (
            <div className="max-w-[50cqw] rounded-[1.5cqw] bg-[hsl(218_50%_9%/.7)] p-[2cqw] backdrop-blur-xl">
              <div className={cn("eyebrow text-amber-200/70", preview && "!text-[7px]")}>{stop ? `Tour stop ${(state.tourStopIndex ?? 0) + 1} of ${tour.length}` : "The masjid"}</div>
              <h2 className={"mt-[1cqh] text-[3.4cqw] leading-none"}>{stop?.title ?? state.headline ?? scene?.name ?? "Our masjid"}</h2>
              {stop && <p className={"mt-[1.5cqh] text-[1.3cqw] text-white/70"}>{stop.narration}</p>}
              {stopGoalCents > 0 && (
                <>
                  <div className="mt-[1.5cqh] flex items-baseline justify-between gap-3 text-[1.25cqw] text-white/85">
                    <span>{money(stopRaisedCents)} raised</span>
                    <span>Annual goal {money(stopGoalCents)}</span>
                  </div>
                  <div className="mt-[0.8cqh] h-[0.8cqh] overflow-hidden rounded-full bg-white/10">
                    <motion.div className="h-full rounded-full bg-[hsl(38_70%_72%)]" initial={{ width: 0 }} animate={{ width: `${pct(stopRaisedCents, stopGoalCents)}%` }} transition={{ duration: 1.5 }} />
                  </div>
                </>
              )}
              {preview && <p className="mt-1 text-[8px] text-white/50">3D scene renders on the display</p>}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* overlays */}
      <div className={cn("absolute right-[3cqw] top-[4cqh] flex items-center gap-2", preview && "right-2 top-2")}>
        <span className="relative flex h-2.5 w-2.5"><span className="absolute inset-0 animate-ping rounded-full bg-red-400/70" /><span className="relative h-2.5 w-2.5 rounded-full bg-red-400" /></span>
        <span className={cn("eyebrow text-white/70", preview && "!text-[7px]")}>Live</span>
      </div>
      <AnimatePresence>
        {state.showDonorFeed && state.mode !== "thank_you" && operatingRecent.length > 0 && (
          <motion.div initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className={cn("absolute bottom-[4cqh] right-[3cqw] w-[26cqw] space-y-[1cqh]", preview && "bottom-2 right-2")}>
            <AnimatePresence initial={false}>
              {operatingRecent.slice(0, 4).map((d) => (
                <motion.div layout key={d.id} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn("rounded-[1cqw] border border-white/10 bg-[hsl(218_50%_9%/.7)] px-[1.2cqw] py-[1cqh] backdrop-blur", preview && "py-0.5")}>
                  <div className={"flex justify-between text-[1.1cqw]"}><b>{d.displayName}</b><span className="tabular-nums text-amber-200">{money(d.amountCents)}{d.frequency === "monthly" ? "/mo" : ""}</span></div>
                  <div className={"truncate text-[0.85cqw] text-white/55"}>{d.missionTitle} · {timeAgo(d.createdAt)}</div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {state.showQrCode && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className={cn(
            "absolute flex items-center gap-[1.5cqw] rounded-[1.4cqw] bg-[hsl(38_45%_94%)] p-[1.2cqw] text-[hsl(218_50%_12%)]",
            state.mode === "tour"
              ? preview ? "left-2 top-2 p-1" : "left-[3cqw] top-[4cqh]"
              : preview ? "bottom-2 left-2 p-1" : "bottom-[4cqh] left-[3cqw]",
          )} data-testid="qr-donate">
            <QRCodeSVG value={donateUrl} size={preview ? 40 : 180} bgColor="transparent" fgColor="#13284a" level="M" style={{ width: preview ? 40 : "11cqw", height: preview ? 40 : "11cqw" }} />
            {!preview && (
              <div className="eyebrow text-[1cqw] text-[hsl(218_30%_40%)]">Scan to give</div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
