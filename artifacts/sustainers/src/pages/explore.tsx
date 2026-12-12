import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearch } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, Box, Building2, ChevronLeft, ChevronRight, Expand, Layers, Map as MapIcon, Route as RouteIcon, Shrink, X, Info, Home, Radio,
} from "lucide-react";
import {
  getGetImpactSummaryQueryKey, getGetSceneQueryKey, getListMissionsQueryKey, useGetImpactSummary, useGetOrganization, useGetScene, useListMissions,
  type Hotspot,
} from "@workspace/api-client-react";
import { QRCodeSVG } from "qrcode.react";
import MosqueScene, { defaultGoal, roomGoal, type CameraGoal, type ViewMode } from "@/components/three/mosque-scene";
import { iaaInteriorLayout, iaaRoomKey } from "@/components/three/iaa-interior-layout";
import { entranceView, tourView } from "@/components/three/mosque-footprint";
import { roomFitout } from "@/components/three/room-fitout";
import { MissionPath } from "@/components/mission-path";
import { AnnualSustainingFact, ErrorState, MissionIcon, ProgressBar, ProvisionalTag } from "@/components/bits";
import { cn } from "@/lib/utils";
import { hasWebGL, money, prefersReducedMotion, usePageMeta, BASE } from "@/lib/format";
import { buildCampaignTour } from "@/lib/campaign-display";

const roomGroupLabels = { classroom: "Classroom", office: "Office" };
const roomGroupRepresentatives = { classroom: "upper-classrooms", office: "north-office-l1" };

function sidebarRoomGroup(key: string) {
  const kind = roomFitout(key)?.kind;
  return kind === "classroom" || kind === "office" ? kind : undefined;
}

export default function ExplorePage() {
  const { orgSlug = "" } = useParams<{ orgSlug: string }>();
  const search = useSearch();
  const requestedRoom = new URLSearchParams(search).get("room");
  const { data: org } = useGetOrganization(orgSlug);
  const sceneQ = useGetScene(orgSlug, { query: { enabled: !!orgSlug, queryKey: getGetSceneQueryKey(orgSlug) } });
  const { data: missions = [] } = useListMissions(orgSlug, undefined, { query: { enabled: !!orgSlug, queryKey: getListMissionsQueryKey(orgSlug) } });
  const [liveView, setLiveView] = useState(false);
  const impactQ = useGetImpactSummary(orgSlug, {
    query: { enabled: liveView && !!orgSlug, queryKey: getGetImpactSummaryQueryKey(orgSlug), refetchInterval: liveView ? 3000 : false },
  });
  const scene = useMemo(() => sceneQ.data && iaaInteriorLayout(sceneQ.data), [sceneQ.data]);
  const deepRoom = requestedRoom && (scene?.organizationSlug === "iaa" && !scene.rooms.some(({ key }) => key === requestedRoom)
    ? iaaRoomKey(requestedRoom) : requestedRoom);
  usePageMeta(`Walk ${org?.shortName ?? "the masjid"}`, "An interactive 3D walk through the masjid showing which room, utility and upkeep each gift keeps running.");

  const webgl = useMemo(() => hasWebGL(), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [flat, setFlat] = useState(!webgl);
  const [mode, setMode] = useState<ViewMode>("exterior");
  const [roofOff, setRoofOff] = useState(false);
  const [level, setLevel] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [hotspot, setHotspot] = useState<Hotspot | null>(null);
  const [hoveredHotspot, setHoveredHotspot] = useState<Hotspot | null>(null);
  const [goal, setGoal] = useState<CameraGoal | null>(null);
  const [tourIdx, setTourIdx] = useState<number | null>(null);
  const [fs, setFs] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const floors = useMemo(() => (scene ? [...scene.floors].sort((a, b) => a.level - b.level) : []), [scene]);
  const tour = useMemo(() => scene ? buildCampaignTour(scene, missions) : [], [scene, missions]);
  const missionBySlug = useMemo(() => Object.fromEntries(missions.map((m) => [m.slug, m])), [missions]);
  const room = scene?.rooms.find((r) => r.key === selected) ?? null;
  const roomMissionSlugs = room?.key === "hall-gallery"
    ? ["heating-cooling", "cooling-main-hall"]
    : room?.missionSlug ? [room.missionSlug] : [];
  const roomMissions = roomMissionSlugs.map((slug) => missionBySlug[slug]).filter(Boolean);
  const tourStopMissions = tourIdx == null
    ? []
    : (tour[tourIdx]?.missionSlugs ?? [])
        .map((slug) => missionBySlug[slug])
        .filter((mission) => mission != null);
  const tourStopRaisedCents = tourStopMissions.reduce((total, mission) => total + mission.raisedCents, 0);
  const tourStopGoalCents = tourStopMissions.reduce((total, mission) => total + mission.goalCents, 0);
  const sidebarRooms = useMemo(() => {
    const visible = (scene?.rooms ?? []).filter((r) =>
      mode !== "interior" || level == null || floors.find((f) => f.key === r.floorKey)?.level === level,
    );
    const representatives = new Map<NonNullable<ReturnType<typeof sidebarRoomGroup>>, string>();
    for (const r of visible) {
      const group = sidebarRoomGroup(r.key);
      if (group && (!representatives.has(group) || r.key === roomGroupRepresentatives[group])) {
        representatives.set(group, r.key);
      }
    }
    return visible.flatMap((r) => {
      const group = sidebarRoomGroup(r.key);
      if (group && representatives.get(group) !== r.key) return [];
      return [{ room: r, group, label: group ? roomGroupLabels[group] : r.label }];
    });
  }, [scene, floors, level, mode]);
  const selectedRoomGroup = selected ? sidebarRoomGroup(selected) : undefined;

  const focusRoom = useCallback(
    (key: string, instant = false) => {
      if (!scene) return;
      const r = scene.rooms.find((x) => x.key === key);
      if (!r) return;
      const lv = floors.find((f) => f.key === r.floorKey)?.level ?? null;
      setMode("interior");
      setLevel(lv);
      setSelected(key);
      setHotspot(null);
      setTourIdx(null);
      setGoal({ ...roomGoal(r, scene), ...(instant ? { instant: true } : {}) });
    },
    [scene, floors],
  );

  const focusWomensEntrance = useCallback((instant = false) => {
    if (!scene) return;
    const entranceHotspot = scene.hotspots.find((h) => h.roomKey === "womens-entrance-l1") ?? null;
    setMode("exterior");
    setRoofOff(false);
    setLevel(null);
    setSelected(null);
    setTourIdx(null);
    setHotspot(entranceHotspot);
    setGoal({
      key: `womens-entrance-${Date.now()}`,
      ...entranceView(scene, "north"),
      lift: 0,
      instant,
    });
  }, [scene]);

  const focusHotspot = useCallback(
    (h: Hotspot) => {
      setHoveredHotspot(null);
      if (h.roomKey === "womens-entrance-l1") {
        focusWomensEntrance();
        return;
      }
      setHotspot(h);
      if (h.roomKey) {
        focusRoom(h.roomKey);
        return;
      }
      setMode("exterior");
      setRoofOff(false);
      setLevel(null);
      setSelected(null);
      setGoal({
        key: `hotspot-${h.id}-${Date.now()}`,
        position: [h.position[0] + 12, h.position[1] + 8, h.position[2] + 12],
        target: h.position as [number, number, number],
      });
    },
    [focusRoom, focusWomensEntrance],
  );

  // initial camera + deep link
  const initRef = useRef(false);
  useEffect(() => {
    if (!scene || initRef.current) return;
    initRef.current = true;
    if (deepRoom && scene.rooms.some((r) => r.key === deepRoom)) {
      if (deepRoom === "womens-entrance-l1") focusWomensEntrance(true);
      else focusRoom(deepRoom, true);
    } else setGoal(defaultGoal(scene, "exterior"));
  }, [scene, deepRoom, focusRoom, focusWomensEntrance]);

  const applyStop = useCallback(
    (i: number) => {
      const s = tour[i];
      if (!s || !scene) return;
      setTourIdx(i);
      setMode(s.mode);
      setRoofOff(s.mode === "interior");
      setLevel(s.floorKey ? floors.find((f) => f.key === s.floorKey)?.level ?? null : null);
      setSelected(s.roomKey);
      setHotspot(null);
      setGoal({ key: `tour-${s.id}-${Date.now()}`, ...tourView(scene, s) });
    },
    [tour, scene, floors],
  );

  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current?.requestFullscreen?.();
  };

  const switchMode = (m: ViewMode) => {
    if (!scene) return;
    setMode(m);
    setSelected(null);
    setTourIdx(null);
    if (m === "interior") {
      setRoofOff(true);
      const lv = level ?? floors[0]?.level ?? 1;
      setLevel(lv);
      setGoal(defaultGoal(scene, "interior", lv));
    } else {
      setRoofOff(false);
      setLevel(null);
      setGoal(defaultGoal(scene, "exterior"));
    }
  };
  const pickLevel = (lv: number) => {
    if (!scene) return;
    setLevel(lv);
    setMode("interior");
    setRoofOff(true);
    setSelected(null);
    setGoal(defaultGoal(scene, "interior", lv));
  };

  if (sceneQ.isError) {
    return (
      <div className="min-h-[100dvh] maghrib text-white">
        <ErrorState title="The masjid model could not load" onRetry={() => sceneQ.refetch()} />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative h-[100dvh] w-full overflow-hidden bg-[hsl(218_50%_11%)] text-[hsl(38_40%_94%)]">
      {/* stage */}
      {!scene ? (
        <div className="absolute inset-0 maghrib grid place-items-center">
          <div className="text-center">
            <svg viewBox="0 0 80 60" className="mx-auto h-16 w-20 lamp" fill="none" stroke="hsl(36 74% 65%)" strokeWidth="1.4">
              <path d="M8 58V30a32 26 0 0 1 64 0v28" />
              <path d="M24 58V36a16 14 0 0 1 32 0v22" />
              <path d="M40 4v8" />
            </svg>
            <p className="mt-4 eyebrow text-white/60">Raising the walls</p>
          </div>
        </div>
      ) : flat ? (
        <div className="absolute inset-0 overflow-y-auto bg-background pb-20 pt-24 text-foreground">
          <div className="mx-auto max-w-6xl px-5">
            {!webgl && <p className="mb-6 rounded-xl border bg-card p-4 text-sm">Your device does not support 3D graphics, so here is the masjid as a mission path.</p>}
            <h1 className="mb-6 text-4xl">Operating campaigns</h1>
            <MissionPath missions={missions} orgSlug={orgSlug} />
          </div>
        </div>
      ) : (
        <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.4 }}>
          <MosqueScene
            scene={scene}
            mode={mode}
            roofOff={roofOff}
            floorLevel={mode === "interior" ? level : null}
            selectedRoom={selected}
            hoveredRoom={hovered}
            onHoverRoom={setHovered}
            onSelectRoom={focusRoom}
            onHotspot={focusHotspot}
            onHoverHotspot={setHoveredHotspot}
            goal={goal}
            reducedMotion={reduced}
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,hsl(218_55%_6%/.55))]" />
        </motion.div>
      )}

      {!flat && (hoveredHotspot || hovered) && (() => {
        const hoveredRoomData = scene?.rooms.find((r) => r.key === hovered);
        const label = hoveredRoomData?.label ?? hoveredHotspot?.label;
        const provisional = hoveredRoomData?.isProvisional;
        if (!label) return null;
        return (
          <div
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 top-24 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-[hsl(218_50%_9%/.88)] px-4 py-2 text-sm text-white shadow-lg backdrop-blur"
          >
            <span>{label}</span>
            {provisional && <span className="text-[0.6rem] uppercase tracking-widest text-amber-300">Provisional</span>}
          </div>
        );
      })()}

      {/* top bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 p-4 md:p-6">
        <div className="pointer-events-auto flex items-center gap-3">
          <Link href={`/${orgSlug}`} data-testid="link-back" className={cn("grid h-10 w-10 place-items-center rounded-full border backdrop-blur", flat ? "border-border bg-card text-foreground" : "border-white/15 bg-white/5")}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className={flat ? "text-foreground" : ""}>
            <div className="eyebrow opacity-60">Explorer</div>
            <div className="font-display text-xl leading-tight">{scene?.name ?? org?.name ?? "Masjid"}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {webgl && (
            <button onClick={() => setFlat(!flat)} data-testid="button-toggle-path" className={cn("flex items-center gap-2 rounded-full border px-4 py-2 text-sm backdrop-blur", flat ? "border-border bg-card text-foreground" : "border-white/15 bg-white/5")}>
              {flat ? <Box className="h-4 w-4" /> : <MapIcon className="h-4 w-4" />}
              <span className="hidden sm:inline">{flat ? "3D view" : "Mission path"}</span>
            </button>
          )}
          <button onClick={() => setLiveView(true)} data-testid="button-live-view" className={cn("flex items-center gap-2 rounded-full border px-4 py-2 text-sm backdrop-blur", flat ? "border-border bg-card text-foreground" : "border-white/15 bg-white/5")}>
            <Radio className="h-4 w-4" /> <span className="hidden sm:inline">Live view</span>
          </button>
          <button onClick={toggleFs} data-testid="button-fullscreen" aria-label="Fullscreen" className={cn("grid h-10 w-10 place-items-center rounded-full border backdrop-blur", flat ? "border-border bg-card text-foreground" : "border-white/15 bg-white/5")}>
            {fs ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
          </button>
          <Link href={`/${orgSlug}/donate`} data-testid="link-explore-give" className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-foreground">
            Give
          </Link>
        </div>
      </div>

      {scene && !flat && (
        <>
          {/* control rail */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.6, duration: 0.8 }}
            className="absolute left-4 top-24 z-20 w-[min(260px,calc(100vw-2rem))] space-y-3 md:left-6"
          >
            <div className="rounded-2xl border border-white/10 bg-[hsl(218_50%_9%/.7)] p-1.5 backdrop-blur-xl">
              <div className="grid grid-cols-2 gap-1">
                {(["exterior", "interior"] as ViewMode[]).map((m) => (
                  <button key={m} onClick={() => switchMode(m)} data-testid={`button-mode-${m}`} className={cn("relative flex items-center justify-center gap-2 rounded-xl py-2 text-sm capitalize transition", mode === m ? "text-[hsl(218_50%_10%)]" : "text-white/70 hover:text-white")}>
                    {mode === m && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-xl bg-[hsl(38_60%_88%)]" />}
                    <span className="relative flex items-center gap-2">{m === "exterior" ? <Building2 className="h-4 w-4" /> : <Home className="h-4 w-4" />}{m}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1 rounded-2xl border border-white/10 bg-[hsl(218_50%_9%/.7)] p-3 backdrop-blur-xl">
              <label className="flex cursor-pointer items-center justify-between py-1 text-sm">
                <span className="flex items-center gap-2 text-white/80"><Layers className="h-4 w-4" /> Lift the roof</span>
                <input type="checkbox" checked={roofOff || mode === "interior"} disabled={mode === "interior"} onChange={(e) => setRoofOff(e.target.checked)} data-testid="toggle-roof" className="h-4 w-4 accent-[hsl(33_78%_56%)]" />
              </label>
              <div className="eyebrow pt-2 text-white/45">Floor</div>
              <div className="flex gap-1">
                {floors.map((f) => (
                  <button key={f.key} onClick={() => pickLevel(f.level)} data-testid={`button-level-${f.level}`} className={cn("flex-1 rounded-lg border py-1.5 text-xs transition", mode === "interior" && level === f.level ? "border-amber-300/70 bg-amber-300/15 text-amber-100" : "border-white/10 text-white/70 hover:bg-white/5")}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-[38vh] overflow-y-auto rounded-2xl border border-white/10 bg-[hsl(218_50%_9%/.7)] p-2 backdrop-blur-xl">
              <div className="eyebrow px-2 py-1 text-white/45">Rooms</div>
              {sidebarRooms.map(({ room: r, group, label }) => (
                  <button
                    key={r.key}
                    onClick={() => focusRoom(r.key)}
                    onMouseEnter={() => setHovered(r.key)}
                    onMouseLeave={() => setHovered(null)}
                    data-testid={`button-room-${r.key}`}
                    className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition", selected === r.key || (group && group === selectedRoomGroup) ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5")}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: r.color }} />
                    <span className="truncate">{label}</span>
                    {r.isProvisional && <span className="ml-auto text-[0.55rem] uppercase tracking-widest text-amber-300/80">prov.</span>}
                  </button>
                ))}
              {scene.hotspots.length > 0 && (
                <>
                  <div className="eyebrow px-2 pb-1 pt-3 text-white/45">Hotspots</div>
                  {scene.hotspots.map((h) => (
                    <button
                      key={h.id}
                      onClick={() => focusHotspot(h)}
                      onMouseEnter={() => setHoveredHotspot(h)}
                      onMouseLeave={() => setHoveredHotspot(null)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-white/70 transition hover:bg-white/5 hover:text-white"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-300" />
                      <span className="truncate">{h.label}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
            {tour.length > 0 && tourIdx == null && (
              <button onClick={() => applyStop(0)} data-testid="button-start-tour" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-3 text-sm font-semibold text-accent-foreground shadow-[0_12px_30px_-12px_hsl(33_78%_50%)]">
                <RouteIcon className="h-4 w-4" /> Take the guided tour
              </button>
            )}
          </motion.div>

          {/* room panel */}
          <AnimatePresence>
            {room && (
              <motion.aside
                key={room.key}
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 40 }}
                transition={{ duration: 0.5, ease: [0.2, 0.7, 0.2, 1] }}
                className="absolute bottom-4 right-4 top-24 z-20 flex w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[hsl(38_40%_95%)] text-foreground shadow-2xl md:right-6"
                data-testid="panel-room"
              >
                <div className="relative tile-blue p-6 text-[hsl(38_40%_94%)]">
                  <div className="absolute inset-0 girih opacity-70" />
                  <button onClick={() => setSelected(null)} className="absolute right-4 top-4 rounded-full bg-white/10 p-1.5" data-testid="button-close-room" aria-label="Close">
                    <X className="h-4 w-4" />
                  </button>
                  <div className="relative">
                    <div className="eyebrow text-white/55">{floors.find((f) => f.key === room.floorKey)?.label}</div>
                    <h2 className="mt-1 text-3xl">{room.label}</h2>
                    {room.isProvisional && <ProvisionalTag className="mt-3 !text-amber-200" />}
                  </div>
                </div>
                <div className="flex-1 space-y-5 overflow-y-auto p-6">
                  <p className="text-sm leading-relaxed text-foreground/80">{room.description}</p>
                  {room.openToBelow && <p className="text-xs text-muted-foreground">This is a double-height space, open to the floor below.</p>}
                  {roomMissions.length > 0 ? (
                    <div className="space-y-3">
                      {roomMissions.map((roomMission, index) => (
                        <div key={roomMission.slug} className="space-y-3 rounded-2xl border bg-card p-4">
                          <div className="flex items-center gap-2">
                            <MissionIcon name={roomMission.icon} className="h-5 w-5 text-primary" />
                            <div className="font-display text-lg leading-tight">{roomMission.title}</div>
                          </div>
                          <p className="text-sm text-muted-foreground">{roomMission.summary}</p>
                          <AnnualSustainingFact goalCents={roomMission.goalCents} kind={roomMission.kind} compact />
                          <ProgressBar raised={roomMission.raisedCents} goal={roomMission.goalCents} tall tone={roomMission.kind === "capital" ? "accent" : "primary"} />
                          <div className="flex justify-between text-sm">
                            <span className="font-semibold">{money(roomMission.raisedCents)} raised</span>
                            <span className="text-muted-foreground">{roomMission.kind === "operating" ? "annual cost" : "goal"} {money(roomMission.goalCents)}</span>
                          </div>
                          <div className="flex gap-2 pt-1">
                            <Link href={`/${orgSlug}/donate?mission=${roomMission.slug}`} data-testid={index === 0 ? "link-room-give" : `link-room-give-${roomMission.slug}`} className="flex-1 rounded-full bg-primary py-2.5 text-center text-sm font-semibold text-primary-foreground">
                              Sustain this room
                            </Link>
                            <Link href={`/${orgSlug}/missions/${roomMission.slug}`} className="rounded-full border px-4 py-2.5 text-sm" data-testid={index === 0 ? "link-room-mission" : `link-room-mission-${roomMission.slug}`}>
                              Details
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
                      No mission is linked to this room yet. Gifts to the operating fund keep every room open.
                      <Link href={`/${orgSlug}/donate`} className="mt-3 block font-semibold text-primary">Give to the operating fund</Link>
                    </div>
                  )}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* hotspot card */}
          <AnimatePresence>
            {hotspot && !room && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="absolute bottom-28 right-4 z-20 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-[hsl(218_50%_9%/.85)] p-5 backdrop-blur-xl md:right-6">
                <button onClick={() => setHotspot(null)} className="absolute right-3 top-3 text-white/60" aria-label="Close"><X className="h-4 w-4" /></button>
                <div className="font-display text-xl">{hotspot.label}</div>
                <p className="mt-2 text-sm text-white/70">{hotspot.description}</p>
                {hotspot.missionSlug && (
                  <Link href={`/${orgSlug}/donate?mission=${hotspot.missionSlug}`} className="mt-4 inline-block rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground" data-testid="link-hotspot-give">
                    Give to {missionBySlug[hotspot.missionSlug]?.title ?? "this mission"}
                  </Link>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* tour narration */}
          <AnimatePresence>
            {tourIdx != null && tour[tourIdx] && (
              <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} className="absolute bottom-4 left-1/2 z-30 w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 rounded-3xl border border-white/10 bg-[hsl(218_50%_9%/.82)] p-5 backdrop-blur-xl md:bottom-6">
                <div className="flex items-center justify-between">
                  <div className="eyebrow text-amber-200/70">Stop {tourIdx + 1} of {tour.length}</div>
                  <button onClick={() => setTourIdx(null)} className="text-white/60" data-testid="button-end-tour" aria-label="End tour"><X className="h-4 w-4" /></button>
                </div>
                <AnimatePresence mode="wait">
                  <motion.div key={tourIdx} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4 }}>
                    <h3 className="mt-1 text-2xl">{tour[tourIdx].title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/75">{tour[tourIdx].narration}</p>
                  </motion.div>
                </AnimatePresence>
                {tourStopGoalCents > 0 && (
                  <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3" data-testid="tour-stop-mission-goal">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-white/65">{tourStopMissions.length > 1 ? "Combined annual cost" : "Annual cost"}</span>
                      <span className="font-semibold">{money(tourStopGoalCents)}</span>
                    </div>
                    <ProgressBar className="mt-2" raised={tourStopRaisedCents} goal={tourStopGoalCents} tall />
                    <div className="mt-1.5 text-xs text-white/70">{money(tourStopRaisedCents)} raised toward this annual goal</div>
                  </div>
                )}
                <div className="mt-4 flex items-center gap-2">
                  <button disabled={tourIdx === 0} onClick={() => applyStop(tourIdx - 1)} data-testid="button-tour-prev" className="grid h-9 w-9 place-items-center rounded-full border border-white/15 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
                  <button disabled={tourIdx >= tour.length - 1} onClick={() => applyStop(tourIdx + 1)} data-testid="button-tour-next" className="grid h-9 w-9 place-items-center rounded-full border border-white/15 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
                  <div className="ml-3 flex flex-1 gap-1">
                    {tour.map((s, i) => (
                      <button key={s.id} onClick={() => applyStop(i)} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15" aria-label={`Stop ${i + 1}`}>
                        <span className={cn("block h-full rounded-full bg-amber-300 transition-all duration-700", i <= tourIdx ? "w-full" : "w-0")} />
                      </button>
                    ))}
                  </div>
                  <div className="ml-2 flex gap-1">
                    {tour[tourIdx].missionSlugs.map((slug) => {
                      const mission = missionBySlug[slug];
                      return mission ? (
                        <Link key={slug} href={`/${orgSlug}/donate?mission=${slug}`} className="rounded-full bg-accent px-3 py-2 text-[10px] font-semibold text-accent-foreground md:text-xs">
                          Give: {mission.title}
                        </Link>
                      ) : null;
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      {/* disclaimer */}
      {scene && (
        <div className={cn("absolute bottom-4 left-4 z-10 flex max-w-md items-start gap-2 text-[11px] md:left-6", flat ? "text-muted-foreground" : "text-white/50", tourIdx != null && !flat && "hidden md:flex")} data-testid="text-disclaimer">
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          <span>{scene.disclaimer}</span>
        </div>
      )}

      <AnimatePresence>
        {liveView && (
          <motion.div
            className="absolute inset-0 z-50 grid place-items-center bg-[hsl(218_55%_7%/.82)] p-4 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) setLiveView(false); }}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="live-view-title"
              className="relative w-full max-w-2xl rounded-3xl border bg-card p-6 text-foreground shadow-2xl md:p-9"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
            >
              <button onClick={() => setLiveView(false)} aria-label="Close live view" data-testid="button-close-live-view" className="absolute right-5 top-5 rounded-full border p-2">
                <X className="h-4 w-4" />
              </button>
              <div className="eyebrow text-primary">Live operating fund</div>
              <h2 id="live-view-title" className="mt-2 font-display text-4xl md:text-5xl">Current giving</h2>
              <div className="mt-7 grid items-center gap-8 sm:grid-cols-[1fr_auto]">
                <div>
                  {impactQ.data ? (
                    <>
                      <div className="font-display text-5xl font-light tabular-nums" data-testid="text-live-operating-total">{money(impactQ.data.operating.raisedCents)}</div>
                      <p className="mt-2 text-muted-foreground">raised for masjid operating costs</p>
                      <p className="mt-4 text-sm text-muted-foreground">
                        {impactQ.data.operating.percent.toFixed(1)}% of {money(impactQ.data.operating.goalCents)} · {impactQ.data.donorCount} supporters
                      </p>
                    </>
                  ) : impactQ.isError ? (
                    <ErrorState title="The live total could not load" onRetry={() => impactQ.refetch()} />
                  ) : (
                    <p className="text-muted-foreground">Loading the current total…</p>
                  )}
                </div>
                <div className="mx-auto rounded-2xl border bg-white p-4">
                  <QRCodeSVG value={`${window.location.origin}${BASE}/${orgSlug}/donate?mission=general-operations`} size={176} level="M" />
                  <p className="mt-2 text-center text-xs font-medium text-slate-700">Scan to give</p>
                </div>
              </div>
              <p className="mt-6 text-xs text-muted-foreground">The total refreshes automatically as confirmed gifts arrive.</p>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
