import type { Mission } from "@workspace/api-client-react";
import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { AnnualSustainingFact, MissionIcon, ProgressBar } from "@/components/bits";
import { orderedOperatingMissions } from "@/lib/campaign-display";
import { missionImage } from "@/lib/mission-images";
import { money } from "@/lib/format";

/** Accessible campaign list used when the explorer switches to its 2D view. */
export function MissionPath({ missions, orgSlug }: { missions: Mission[]; orgSlug: string }) {
  const campaigns = orderedOperatingMissions(missions);
  return (
    <ol className="grid gap-5 lg:grid-cols-2" data-testid="mission-path">
      {campaigns.map((mission, index) => (
        <li key={mission.slug} className="overflow-hidden rounded-2xl border bg-card">
          <div className="relative aspect-[16/8] overflow-hidden">
            <img src={missionImage(mission)} alt={`${mission.title} at the masjid`} className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[hsl(218_55%_10%/.85)] via-transparent to-transparent" />
            <div className="absolute bottom-4 left-5 flex items-center gap-3 text-white">
              <span className="grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-white/10 backdrop-blur">
                <MissionIcon name={mission.icon} className="h-5 w-5" />
              </span>
              <span className="eyebrow text-white/75">Campaign {String(index + 1).padStart(2, "0")}</span>
            </div>
          </div>
          <div className="space-y-4 p-5">
            <div>
              <h2 className="font-display text-2xl">{mission.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{mission.summary}</p>
            </div>
            <AnnualSustainingFact goalCents={mission.goalCents} kind={mission.kind} compact />
            <div>
              <ProgressBar raised={mission.raisedCents} goal={mission.goalCents} />
              <div className="mt-2 flex justify-between text-sm">
                <span className="font-semibold tabular-nums">{money(mission.raisedCents)} raised</span>
                <span className="text-muted-foreground">of {money(mission.goalCents)} annual cost</span>
              </div>
            </div>
            <div className="flex gap-2">
              <Link href={`/${orgSlug}/donate?mission=${mission.slug}`} className="flex-1 rounded-full bg-primary px-4 py-2.5 text-center text-sm font-semibold text-primary-foreground">
                Sustain {mission.title}
              </Link>
              <Link href={`/${orgSlug}/missions/${mission.slug}`} aria-label={`Details for ${mission.title}`} className="grid h-10 w-10 place-items-center rounded-full border">
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </li>
      ))}
      {campaigns.length === 0 && <li className="text-sm text-muted-foreground">No operating campaigns are available yet.</li>}
    </ol>
  );
}
