import { useMemo, useState } from "react";
import { Link } from "wouter";
import type { Mission, Scene } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { MissionIcon, ProgressBar, ProvisionalTag } from "@/components/bits";

/** Accessible 2D plan + list of rooms and the missions that sustain them. */
export function MissionPath({ scene, missions, orgSlug, selected, onSelect }: { scene: Scene; missions: Mission[]; orgSlug: string; selected?: string | null; onSelect?: (k: string) => void }) {
  const floors = useMemo(() => [...scene.floors].sort((a, b) => a.level - b.level), [scene.floors]);
  const [floorKey, setFloorKey] = useState(floors[0]?.key);
  const W = scene.footprint?.width || 56;
  const D = scene.footprint?.depth || 48;
  const rooms = scene.rooms.filter((r) => r.floorKey === floorKey);
  const bySlug = useMemo(() => Object.fromEntries(missions.map((m) => [m.slug, m])), [missions]);
  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]" data-testid="mission-path">
      <div>
        <div className="mb-4 flex gap-2" role="tablist" aria-label="Floor">
          {floors.map((f) => (
            <button
              key={f.key}
              role="tab"
              aria-selected={floorKey === f.key}
              onClick={() => setFloorKey(f.key)}
              data-testid={`tab-floor-${f.key}`}
              className={cn("rounded-full border px-4 py-1.5 text-sm transition", floorKey === f.key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative overflow-hidden rounded-2xl border bg-card p-4">
          <div className="absolute inset-0 girih opacity-40" />
          <svg viewBox={`${-W / 2 - 2} ${-D / 2 - 2} ${W + 4} ${D + 4}`} className="relative w-full" role="img" aria-label={`Plan of ${floors.find((f) => f.key === floorKey)?.label}`}>
            <rect x={-W / 2} y={-D / 2} width={W} height={D} rx={0.6} fill="hsl(38 40% 90%)" stroke="hsl(216 45% 25%)" strokeWidth={0.25} />
            {rooms.map((r) => {
              const [x, , z] = r.position;
              const [w, , d] = r.size;
              const on = selected === r.key;
              return (
                <g key={r.key} onClick={() => onSelect?.(r.key)} className="cursor-pointer">
                  <rect
                    x={x - w / 2}
                    y={z - d / 2}
                    width={w}
                    height={d}
                    fill={r.color}
                    fillOpacity={r.openToBelow ? 0.12 : on ? 0.85 : 0.5}
                    stroke={on ? "hsl(33 78% 45%)" : "hsl(216 45% 25%)"}
                    strokeWidth={on ? 0.45 : 0.15}
                    strokeDasharray={r.isProvisional || r.openToBelow ? "0.8 0.5" : undefined}
                  />
                  <text x={x} y={z} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(1.6, w / 7)} fill="hsl(216 45% 15%)" style={{ fontFamily: "Figtree" }}>
                    {r.label}
                  </text>
                </g>
              );
            })}
            <text x={0} y={D / 2 + 1.5} textAnchor="middle" fontSize={1.2} fill="hsl(216 30% 35%)">
              main entrance (south)
            </text>
          </svg>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{scene.disclaimer} Dashed outlines mark provisional or open-to-below spaces.</p>
      </div>
      <ol className="space-y-3">
        {rooms.map((r, i) => {
          const m = r.missionSlug ? bySlug[r.missionSlug] : undefined;
          return (
            <li key={r.key} className={cn("rounded-2xl border bg-card p-4 transition", selected === r.key && "border-accent ring-2 ring-accent/30")}>
              <button className="w-full text-left" onClick={() => onSelect?.(r.key)} data-testid={`button-path-room-${r.key}`}>
                <div className="flex items-center gap-3">
                  <span className="eyebrow text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  <span className="h-3 w-3 rounded-sm" style={{ background: r.color }} />
                  <span className="font-display text-lg">{r.label}</span>
                </div>
                {r.isProvisional && <ProvisionalTag className="mt-2" />}
                {r.openToBelow && <span className="ml-2 text-xs text-muted-foreground">Open to the floor below</span>}
                <p className="mt-2 text-sm text-muted-foreground">{r.description}</p>
              </button>
              {m && (
                <div className="mt-3 rounded-xl bg-muted/60 p-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MissionIcon name={m.icon} className="h-4 w-4 text-primary" /> Sustained by {m.title}
                  </div>
                  <ProgressBar className="mt-2" raised={m.raisedCents} goal={m.goalCents} tone={m.kind === "capital" ? "accent" : "primary"} />
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{money(m.raisedCents)} of {money(m.goalCents)}</span>
                    <Link href={`/${orgSlug}/donate?mission=${m.slug}`} className="rounded-full bg-primary px-3 py-1 text-primary-foreground" data-testid={`link-path-give-${m.slug}`}>
                      Give
                    </Link>
                  </div>
                </div>
              )}
            </li>
          );
        })}
        {rooms.length === 0 && <li className="text-sm text-muted-foreground">No rooms are mapped on this floor yet.</li>}
      </ol>
    </div>
  );
}
