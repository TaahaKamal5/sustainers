import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { Show } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Expand, Eye, Gauge, Heart, Map as MapIcon, MessageSquare, MonitorPlay, QrCode, Rows3, Shrink, Sparkles, ExternalLink } from "lucide-react";
import {
  getGetImpactSummaryQueryKey, getGetLiveStateQueryKey, getGetSceneQueryKey, getListMissionsQueryKey, getListRecentDonationsQueryKey,
  useGetAdminMe, useGetImpactSummary, useGetLiveState, useGetOrganization, useGetScene, useListMissions, useListRecentDonations, useUpdateLiveState,
  type LiveMode, type LiveStateUpdate,
} from "@workspace/api-client-react";
import { LiveStage } from "@/components/live-stage";
import { buildCampaignTour, orderedOperatingMissions } from "@/lib/campaign-display";
import { ErrorState, Sk } from "@/components/bits";
import { Wordmark } from "@/components/site-shell";
import { cn } from "@/lib/utils";
import { usePageMeta } from "@/lib/format";
import { SignedOutPrompt } from "@/pages/admin";

function useLiveData(orgSlug: string) {
  const live = useGetLiveState(orgSlug, { query: { enabled: !!orgSlug, queryKey: getGetLiveStateQueryKey(orgSlug), refetchInterval: 3000 } });
  const { data: org } = useGetOrganization(orgSlug);
  const impact = useGetImpactSummary(orgSlug, { query: { enabled: !!orgSlug, queryKey: getGetImpactSummaryQueryKey(orgSlug), refetchInterval: 5000 } });
  const recent = useListRecentDonations(orgSlug, { limit: 12 }, { query: { enabled: !!orgSlug, queryKey: getListRecentDonationsQueryKey(orgSlug, { limit: 12 }), refetchInterval: 5000 } });
  const missions = useListMissions(orgSlug, undefined, { query: { enabled: !!orgSlug, queryKey: getListMissionsQueryKey(orgSlug), refetchInterval: 5000 } });
  const scene = useGetScene(orgSlug, { query: { enabled: !!orgSlug, queryKey: getGetSceneQueryKey(orgSlug) } });
  return { live, org, impact: impact.data, recent: recent.data, missions: missions.data, scene: scene.data };
}

export default function LivePage() {
  const { orgSlug = "" } = useParams<{ orgSlug: string }>();
  const d = useLiveData(orgSlug);
  usePageMeta(`Live · ${d.org?.shortName ?? ""}`, "Live fundraiser display.");
  const [fs, setFs] = useState(false);
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    let t = setTimeout(() => setIdle(true), 2500);
    const move = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 2500);
    };
    window.addEventListener("mousemove", move);
    return () => {
      document.removeEventListener("fullscreenchange", on);
      window.removeEventListener("mousemove", move);
      clearTimeout(t);
    };
  }, []);
  if (d.live.isError) return <div className="h-[100dvh] maghrib text-white"><ErrorState title="The live display lost its connection" onRetry={() => d.live.refetch()} /></div>;
  if (!d.live.data) return <div className="grid h-[100dvh] place-items-center maghrib"><Wordmark light className="lamp" /></div>;
  return (
    <div className={cn("relative h-[100dvh] w-full", idle && "cursor-none")}>
      <LiveStage state={d.live.data} org={d.org} impact={d.impact} recent={d.recent} missions={d.missions} scene={d.scene} />
      <button
        onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}
        data-testid="button-live-fullscreen"
        className={cn("absolute bottom-4 right-1/2 z-50 flex translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2 text-xs text-white/80 backdrop-blur transition-opacity", idle ? "opacity-0" : "opacity-100")}
      >
        {fs ? <Shrink className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />} {fs ? "Exit fullscreen" : "Fullscreen"}
      </button>
    </div>
  );
}

const MODES: { mode: LiveMode; label: string; icon: typeof Gauge }[] = [
  { mode: "overview", label: "Overview", icon: Rows3 },
  { mode: "mission", label: "Mission", icon: Sparkles },
  { mode: "goal", label: "Goal", icon: Gauge },
  { mode: "thank_you", label: "Thank you", icon: Heart },
  { mode: "tour", label: "Tour", icon: MapIcon },
  { mode: "message", label: "Message", icon: MessageSquare },
];

export function LiveControlPage() {
  const { orgSlug = "" } = useParams<{ orgSlug: string }>();
  usePageMeta("Presenter controls", "Control the live fundraiser display.");
  return (
    <>
      <Show when="signed-out"><SignedOutPrompt /></Show>
      <Show when="signed-in"><LiveControlInner orgSlug={orgSlug} /></Show>
    </>
  );
}

function LiveControlInner({ orgSlug }: { orgSlug: string }) {
  const me = useGetAdminMe();
  const d = useLiveData(orgSlug);
  const qc = useQueryClient();
  const update = useUpdateLiveState();
  const state = d.live.data;
  const [headline, setHeadline] = useState("");
  const [message, setMessage] = useState("");
  const [initFor, setInitFor] = useState<number | null>(null);
  useEffect(() => {
    if (state && initFor === null) {
      setInitFor(state.version);
      setHeadline(state.headline ?? "");
      setMessage(state.message ?? "");
    }
  }, [state, initFor]);

  const send = (data: LiveStateUpdate) =>
    update.mutate({ orgSlug, data }, { onSuccess: (s) => qc.setQueryData(getGetLiveStateQueryKey(orgSlug), s) });

  const member = me.data?.memberships.some((m) => m.organizationSlug === orgSlug);
  if (me.isLoading || !state) return <div className="mx-auto max-w-6xl p-8"><Sk className="h-[70vh]" /></div>;
  if (!member) return <div className="min-h-[100dvh] bg-background"><ErrorState title="Presenter access required" detail="Only members of this organization can steer the live display. Ask an admin to invite you." /></div>;
  const operatingMissions = orderedOperatingMissions(d.missions ?? []);
  const tourStops = d.scene ? buildCampaignTour(d.scene, operatingMissions) : [];
  const tourLen = tourStops.length;
  const currentTourIndex = state.tourStopIndex == null || !tourLen ? null : state.tourStopIndex % tourLen;

  return (
    <div className="min-h-[100dvh] bg-[hsl(218_48%_9%)] text-[hsl(38_38%_92%)]">
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link href="/admin" className="flex items-center gap-3"><Wordmark light /><span className="eyebrow text-white/40">Presenter</span></Link>
        <a href={`${import.meta.env.BASE_URL}${orgSlug}/live`} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground" data-testid="link-open-display"><MonitorPlay className="h-4 w-4" /> Open display <ExternalLink className="h-3 w-3" /></a>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 p-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm text-white/60"><span className="flex items-center gap-2"><Eye className="h-4 w-4" /> On screen now</span><span className="eyebrow">v{state.version}</span></div>
          <div className="aspect-video overflow-hidden rounded-2xl border border-white/10 shadow-2xl" data-testid="preview-live">
            <LiveStage preview state={state} org={d.org} impact={d.impact} recent={d.recent} missions={d.missions} scene={d.scene} />
          </div>
          {update.isError && <p className="text-sm text-red-300">That change did not reach the display. Try again.</p>}
        </div>
        <div className="space-y-5">
          <section>
            <div className="eyebrow mb-2 text-white/45">Scene</div>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map((m) => (
                <button key={m.mode} onClick={() => send({ mode: m.mode })} data-testid={`button-live-mode-${m.mode}`} className={cn("flex flex-col items-center gap-1.5 rounded-xl border py-3 text-xs transition", state.mode === m.mode ? "border-amber-300/70 bg-amber-300/15 text-amber-100" : "border-white/10 hover:bg-white/5")}>
                  <m.icon className="h-5 w-5" /> {m.label}
                </button>
              ))}
            </div>
          </section>
          <section>
            <div className="eyebrow mb-2 text-white/45">Spotlight mission</div>
            <select value={state.missionSlug ?? ""} onChange={(e) => send({ missionSlug: e.target.value || null, mode: "mission" })} data-testid="select-live-mission" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm">
              <option value="">Choose a mission</option>
              {operatingMissions.map((m) => <option key={m.slug} value={m.slug} className="text-black">{m.title}</option>)}
            </select>
          </section>
          <section className="space-y-2">
            <div className="eyebrow text-white/45">Headline and message</div>
            <input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Headline (optional)" data-testid="input-live-headline" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm" />
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="Message (optional)" data-testid="input-live-message" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm" />
            <div className="flex gap-2">
              <button onClick={() => send({ headline: headline || null, message: message || null })} data-testid="button-live-push-text" className="flex-1 rounded-xl bg-[hsl(38_60%_88%)] py-2.5 text-sm font-semibold text-[hsl(218_50%_12%)]">Push text</button>
              <button onClick={() => { setHeadline(""); setMessage(""); send({ headline: null, message: null }); }} className="rounded-xl border border-white/15 px-4 text-sm" data-testid="button-live-clear-text">Clear</button>
            </div>
          </section>
          <section className="grid grid-cols-2 gap-2">
            <button onClick={() => send({ showDonorFeed: !state.showDonorFeed })} data-testid="toggle-live-feed" className={cn("flex items-center justify-center gap-2 rounded-xl border py-3 text-sm", state.showDonorFeed ? "border-amber-300/70 bg-amber-300/15" : "border-white/10")}><Rows3 className="h-4 w-4" /> Donor feed {state.showDonorFeed ? "on" : "off"}</button>
            <button onClick={() => send({ showQrCode: !state.showQrCode })} data-testid="toggle-live-qr" className={cn("flex items-center justify-center gap-2 rounded-xl border py-3 text-sm", state.showQrCode ? "border-amber-300/70 bg-amber-300/15" : "border-white/10")}><QrCode className="h-4 w-4" /> QR code {state.showQrCode ? "on" : "off"}</button>
          </section>
          <section>
            <div className="eyebrow mb-2 text-white/45">Tour</div>
            <div className="flex items-center gap-2">
              <button disabled={!tourLen} onClick={() => send({ mode: "tour", tourStopIndex: Math.max(0, (currentTourIndex ?? 0) - 1) })} data-testid="button-live-tour-prev" className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
              <div className="flex-1 text-center text-sm">{currentTourIndex != null ? `Stop ${currentTourIndex + 1} of ${tourLen}: ${tourStops[currentTourIndex]?.title ?? ""}` : "Free orbit"}</div>
              <button disabled={!tourLen} onClick={() => send({ mode: "tour", tourStopIndex: currentTourIndex == null ? 0 : Math.min(tourLen - 1, currentTourIndex + 1) })} data-testid="button-live-tour-next" className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <button onClick={() => send({ mode: "tour", tourStopIndex: null })} className="mt-2 w-full text-xs text-white/50 hover:text-white" data-testid="button-live-tour-orbit">Switch to free orbit</button>
          </section>
        </div>
      </div>
    </div>
  );
}
