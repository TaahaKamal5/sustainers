import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Redirect, useLocation, useParams } from "wouter";
import { Show, useClerk, useUser } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Building2, CalendarRange, Download, HandCoins, ImagePlus, LayoutDashboard, Loader2, LogOut, MapPin, MonitorPlay, Plus, Target, Trash2, Users, Box, Pencil, ChevronLeft, ChevronRight, Search, Crown,
} from "lucide-react";
import {
  getAdminListCampaignsQueryKey, getAdminListDonationsQueryKey, getAdminListMissionsQueryKey, getGetAdminMeQueryKey, getGetAdminSummaryQueryKey,
  getGetOrganizationQueryKey, getGetSceneQueryKey, getListCampaignsQueryKey, getListMembersQueryKey, getListMissionsQueryKey, getListOrganizationsQueryKey,
  getGetImpactSummaryQueryKey,
  useAddMember, useAdminListCampaigns, useAdminListDonations, useAdminListMissions, useClaimOrganization, useCreateCampaign, useCreateHotspot, useCreateMission,
  useDeleteHotspot, useGetAdminMe, useGetAdminSummary, useGetOrganization, useGetScene, useListMembers, useRemoveMember, useUpdateCampaign,
  useUpdateDonationStatus, useUpdateHotspot, useUpdateMission, useUpdateOrganization, useUpdateRoom,
  type AdminListDonationsParams, type Campaign, type CampaignKind, type DonationFrequency, type DonationStatus, type Hotspot, type MemberRole, type Mission, type Room,
} from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Wordmark } from "@/components/site-shell";
import { EmptyState, ErrorState, MissionIcon, ProgressBar, ProvisionalTag, Sk } from "@/components/bits";
import { cn } from "@/lib/utils";
import { assetUrl, BASE, money, usePageMeta } from "@/lib/format";

/* ---------- shared bits ---------- */
const inputCls = "w-full rounded-xl border bg-card px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";
function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}
function Btn({ children, variant = "primary", className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "accent" }) {
  return (
    <button
      {...rest}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-50",
        variant === "primary" && "bg-primary text-primary-foreground hover:brightness-110",
        variant === "accent" && "bg-accent text-accent-foreground",
        variant === "ghost" && "border bg-card hover:bg-muted",
        variant === "danger" && "bg-destructive text-destructive-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}
function Toggle({ checked, onChange, testId }: { checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} data-testid={testId} className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-foreground/15")}>
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-transform", checked ? "translate-x-5" : "translate-x-0.5")} />
    </button>
  );
}
function SectionHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-4xl font-light">{title}</h1>
        {sub && <p className="mt-1 text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
function errMsg(e: unknown): string {
  const x = e as { data?: { error?: string }; message?: string } | null;
  return x?.data?.error ?? x?.message ?? "Something went wrong.";
}

export function ImageField({ value, onChange, label, testId }: { value: string | null | undefined; onChange: (v: string | null) => void; label: string; testId: string }) {
  const { toast } = useToast();
  const { uploadFile, isUploading } = useUpload({
    onSuccess: (r) => onChange(`/api/storage${r.objectPath}`),
    onError: (e) => toast({ title: "Upload failed", description: e.message, variant: "destructive" }),
  });
  return (
    <Field label={label}>
      <div className="flex items-center gap-4">
        <div className="relative grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-xl border bg-muted">
          {value ? <img src={assetUrl(value)} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5 text-muted-foreground" />}
          {isUploading && <div className="absolute inset-0 grid place-items-center bg-background/70"><Loader2 className="h-5 w-5 animate-spin" /></div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="cursor-pointer rounded-full border bg-card px-4 py-2 text-sm hover:bg-muted">
            {value ? "Replace" : "Upload image"}
            <input type="file" accept="image/*" className="hidden" data-testid={testId} disabled={isUploading} onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0])} />
          </label>
          {value && <button type="button" onClick={() => onChange(null)} className="text-sm text-muted-foreground hover:text-destructive">Remove</button>}
        </div>
      </div>
    </Field>
  );
}

/* ---------- auth gates ---------- */
export function SignedOutPrompt() {
  usePageMeta("Steward sign in", "Sign in to manage your masjid on Sustainers.");
  return (
    <div className="relative grid min-h-[100dvh] place-items-center overflow-hidden maghrib px-5 text-[hsl(38_40%_94%)]">
      <div className="absolute inset-0 girih opacity-40" />
      <div className="relative max-w-md text-center">
        <Wordmark light className="justify-center" />
        <h1 className="mt-10 text-5xl font-light">For the stewards.</h1>
        <p className="mt-4 text-white/70">The admin portal is for masjid board members, treasurers and volunteers. Sign in to manage missions, the 3D model, donations and the live display.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/sign-in" data-testid="link-sign-in" className="rounded-full bg-[hsl(38_60%_90%)] px-6 py-3 font-semibold text-[hsl(218_50%_12%)]">Sign in</Link>
          <Link href="/sign-up" data-testid="link-sign-up" className="rounded-full border border-white/25 px-6 py-3">Create account</Link>
        </div>
        <Link href="/" className="mt-8 inline-block text-sm text-white/50 hover:text-white">Back to Sustainers</Link>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <>
      <Show when="signed-out"><SignedOutPrompt /></Show>
      <Show when="signed-in"><AdminGate /></Show>
    </>
  );
}

function AdminGate() {
  const params = useParams<{ orgSlug?: string; section?: string }>();
  const me = useGetAdminMe();
  const claim = useClaimOrganization();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { signOut } = useClerk();
  usePageMeta("Admin", "Manage your masjid on Sustainers.");

  if (me.isLoading) return <div className="mx-auto max-w-5xl space-y-4 p-10"><Sk className="h-10 w-60" /><Sk className="h-64" /></div>;
  if (me.isError) return <div className="min-h-[100dvh]"><ErrorState onRetry={() => me.refetch()} /></div>;
  const data = me.data!;
  const mships = data.memberships;

  if (!mships.length) {
    return (
      <div className="relative grid min-h-[100dvh] place-items-center bg-background px-5">
        <div className="absolute inset-0 girih opacity-40" />
        <div className="relative w-full max-w-lg rounded-3xl border bg-card p-8 shadow-xl">
          <Wordmark />
          {data.claimableOrganizations.length ? (
            <>
              <h1 className="mt-8 text-3xl">Claim your masjid</h1>
              <p className="mt-2 text-sm text-muted-foreground">These organizations have no stewards yet. The first person to claim one becomes its owner and can invite others.</p>
              <div className="mt-6 space-y-3">
                {data.claimableOrganizations.map((o) => (
                  <div key={o.id} className="flex items-center justify-between gap-4 rounded-2xl border p-4">
                    <div><div className="font-display text-lg">{o.name}</div><div className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{o.city}, {o.state}</div></div>
                    <Btn
                      data-testid={`button-claim-${o.slug}`}
                      disabled={claim.isPending}
                      onClick={() =>
                        claim.mutate({ orgSlug: o.slug }, {
                          onSuccess: () => { qc.invalidateQueries({ queryKey: getGetAdminMeQueryKey() }); toast({ title: `You are now the owner of ${o.shortName}` }); },
                          onError: (e) => toast({ title: "Could not claim", description: errMsg(e), variant: "destructive" }),
                        })
                      }
                    >
                      <Crown className="h-4 w-4" /> Claim as owner
                    </Btn>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <h1 className="mt-8 text-3xl">You need an invitation</h1>
              <p className="mt-2 text-muted-foreground">You are signed in as <b>{data.email ?? "this account"}</b>, but you are not a steward of any masjid yet. Ask an existing admin to add this email from their Members page.</p>
            </>
          )}
          <div className="mt-8 flex justify-between text-sm">
            <Link href="/" className="text-muted-foreground hover:text-foreground">Back to site</Link>
            <button onClick={() => signOut({ redirectUrl: BASE || "/" })} className="text-muted-foreground hover:text-foreground" data-testid="button-sign-out">Sign out</button>
          </div>
        </div>
      </div>
    );
  }

  const current = mships.find((m) => m.organizationSlug === params.orgSlug);
  if (!params.orgSlug || !current) return <Redirect to={`/admin/${mships[0].organizationSlug}/overview`} />;
  return <AdminShell orgSlug={current.organizationSlug} orgName={current.organizationName} role={current.role} section={params.section ?? "overview"} others={mships.map((m) => ({ slug: m.organizationSlug, name: m.organizationName }))} />;
}

const NAV = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "organization", label: "Organization", icon: Building2 },
  { key: "campaigns", label: "Campaigns", icon: CalendarRange },
  { key: "missions", label: "Missions", icon: Target },
  { key: "scene", label: "3D scene", icon: Box },
  { key: "donations", label: "Donations", icon: HandCoins },
  { key: "members", label: "Members", icon: Users },
];

function AdminShell({ orgSlug, orgName, role, section, others }: { orgSlug: string; orgName: string; role: MemberRole; section: string; others: { slug: string; name: string }[] }) {
  const { user } = useUser();
  const { signOut } = useClerk();
  const [, navigate] = useLocation();
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background md:flex-row">
      <aside className="relative flex shrink-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-[100dvh] md:w-64">
        <div className="absolute inset-0 girih opacity-40" />
        <div className="relative p-5"><Link href="/"><Wordmark light /></Link></div>
        <div className="relative px-4">
          {others.length > 1 ? (
            <select value={orgSlug} onChange={(e) => navigate(`/admin/${e.target.value}/${section}`)} className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm" data-testid="select-admin-org">
              {others.map((o) => <option key={o.slug} value={o.slug} className="text-black">{o.name}</option>)}
            </select>
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">{orgName}</div>
          )}
          <div className="mt-1 px-1 text-[11px] uppercase tracking-widest text-white/40">{role}</div>
        </div>
        <nav className="relative mt-4 flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
          {NAV.map((n) => (
            <Link key={n.key} href={`/admin/${orgSlug}/${n.key}`} data-testid={`link-admin-${n.key}`} className={cn("flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition", section === n.key ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-white/70 hover:bg-white/5 hover:text-white")}>
              <n.icon className="h-4 w-4" /> {n.label}
            </Link>
          ))}
          <Link href={`/${orgSlug}/live/control`} data-testid="link-admin-presenter" className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-amber-200 hover:bg-white/5">
            <MonitorPlay className="h-4 w-4" /> Presenter controls
          </Link>
        </nav>
        <div className="relative mt-auto hidden border-t border-white/10 p-4 md:block">
          <div className="truncate text-sm">{user?.fullName ?? user?.primaryEmailAddress?.emailAddress}</div>
          <div className="mt-2 flex items-center justify-between text-xs text-white/50">
            <Link href={`/${orgSlug}`} className="hover:text-white">View public site</Link>
            <button onClick={() => signOut({ redirectUrl: BASE || "/" })} className="flex items-center gap-1 hover:text-white" data-testid="button-admin-sign-out"><LogOut className="h-3 w-3" /> Sign out</button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-8 md:px-10 md:py-12">
        <div key={section} className="rise mx-auto max-w-6xl">
          {section === "overview" && <Overview orgSlug={orgSlug} />}
          {section === "organization" && <OrgSettings orgSlug={orgSlug} />}
          {section === "campaigns" && <Campaigns orgSlug={orgSlug} />}
          {section === "missions" && <Missions orgSlug={orgSlug} />}
          {section === "scene" && <SceneEditor orgSlug={orgSlug} />}
          {section === "donations" && <Donations orgSlug={orgSlug} />}
          {section === "members" && <Members orgSlug={orgSlug} />}
          {!NAV.some((n) => n.key === section) && <EmptyState title="Nothing here" detail="That admin page does not exist." />}
        </div>
      </main>
    </div>
  );
}

/* ---------- overview ---------- */
function Overview({ orgSlug }: { orgSlug: string }) {
  const q = useGetAdminSummary(orgSlug, { query: { queryKey: getGetAdminSummaryQueryKey(orgSlug) } });
  const s = q.data;
  return (
    <>
      <SectionHead title="Overview" sub="Confirmed money only. Pledges stay pledges." action={<Link href={`/${orgSlug}/live/control`} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground">Presenter controls</Link>} />
      {q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !s ? <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Sk key={i} className="h-28" />)}</div> : (
        <div className="space-y-8">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="rounded-2xl tile-blue p-5 text-white md:col-span-2"><div className="eyebrow text-amber-200/70">Confirmed</div><div className="mt-2 font-display text-5xl">{money(s.confirmedCents)}</div><div className="mt-1 text-sm text-white/60">{s.confirmedCount} gifts · {money(s.last7DaysCents)} in the last 7 days</div></div>
            <Stat k="Monthly pledges" v={`${money(s.monthlyRecurringCents)}/mo`} sub={`${money(s.annualizedRecurringCents)} annualized pledges (not yet received)`} />
            <Stat k="Needs attention" v={`${s.pendingCount} pending`} sub={`${s.failedCount} failed · ${s.refundedCount} refunded (${money(s.refundedCents)})`} />
          </div>
          <div className="rounded-2xl border bg-card p-6">
            <div className="mb-4 font-display text-xl">Top missions</div>
            <div className="space-y-4">
              {s.topMissions.map((m) => (
                <div key={m.missionId}>
                  <div className="flex items-center gap-2 text-sm"><MissionIcon name={m.icon} className="h-4 w-4 text-primary" /><span className="flex-1">{m.title}</span><span className="tabular-nums">{money(m.raisedCents)} / {money(m.goalCents)}</span></div>
                  <ProgressBar className="mt-2" raised={m.raisedCents} goal={m.goalCents} tone={m.kind === "capital" ? "accent" : "primary"} />
                </div>
              ))}
              {s.topMissions.length === 0 && <p className="text-sm text-muted-foreground">No gifts yet.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return <div className="rounded-2xl border bg-card p-5"><div className="text-xs text-muted-foreground">{k}</div><div className="mt-2 font-display text-2xl">{v}</div>{sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}</div>;
}

/* ---------- organization ---------- */
function OrgSettings({ orgSlug }: { orgSlug: string }) {
  const q = useGetOrganization(orgSlug);
  const update = useUpdateOrganization();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [f, setF] = useState<Record<string, string | boolean | null>>({});
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  useEffect(() => {
    if (q.data && loadedFor !== orgSlug) {
      const o = q.data;
      setLoadedFor(orgSlug);
      setF({ name: o.name, shortName: o.shortName, tagline: o.tagline, description: o.description, address: o.address, websiteUrl: o.websiteUrl ?? "", heroImageUrl: o.heroImageUrl ?? null, logoUrl: o.logoUrl ?? null, sceneDisclaimer: o.sceneDisclaimer, demoDisclaimer: o.demoDisclaimer.replace(/\bdemo\b/gi, "planning").replace(/\bsample\b/gi, "planning"), isDemoData: o.isDemoData });
    }
  }, [q.data, orgSlug, loadedFor]);
  if (!q.data) return <Sk className="h-96" />;
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    update.mutate(
      { orgSlug, data: { name: f.name as string, shortName: f.shortName as string, tagline: f.tagline as string, description: f.description as string, address: f.address as string, websiteUrl: (f.websiteUrl as string) || null, heroImageUrl: f.heroImageUrl as string | null, logoUrl: f.logoUrl as string | null, sceneDisclaimer: f.sceneDisclaimer as string, demoDisclaimer: f.demoDisclaimer as string, isDemoData: !!f.isDemoData } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetOrganizationQueryKey(orgSlug) });
          qc.invalidateQueries({ queryKey: getListOrganizationsQueryKey() });
          toast({ title: "Organization saved" });
        },
        onError: (e) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }),
      },
    );
  return (
    <>
      <SectionHead title="Organization" sub="How your masjid appears to the community." action={<Btn onClick={save} disabled={update.isPending} data-testid="button-save-org">{update.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save changes</Btn>} />
      <div className="grid gap-6 rounded-3xl border bg-card p-6 md:grid-cols-2">
        <Field label="Name"><input className={inputCls} value={(f.name as string) ?? ""} onChange={set("name")} data-testid="input-org-name" /></Field>
        <Field label="Short name"><input className={inputCls} value={(f.shortName as string) ?? ""} onChange={set("shortName")} data-testid="input-org-short" /></Field>
        <Field label="Tagline"><input className={inputCls} value={(f.tagline as string) ?? ""} onChange={set("tagline")} data-testid="input-org-tagline" /></Field>
        <Field label="Website"><input className={inputCls} value={(f.websiteUrl as string) ?? ""} onChange={set("websiteUrl")} data-testid="input-org-website" /></Field>
        <div className="md:col-span-2"><Field label="Address"><input className={inputCls} value={(f.address as string) ?? ""} onChange={set("address")} data-testid="input-org-address" /></Field></div>
        <div className="md:col-span-2"><Field label="Story"><textarea rows={5} className={inputCls} value={(f.description as string) ?? ""} onChange={set("description")} data-testid="input-org-description" /></Field></div>
        <ImageField label="Hero image" value={f.heroImageUrl as string | null} onChange={(v) => setF({ ...f, heroImageUrl: v })} testId="upload-hero" />
        <ImageField label="Logo" value={f.logoUrl as string | null} onChange={(v) => setF({ ...f, logoUrl: v })} testId="upload-logo" />
        <div className="md:col-span-2"><Field label="3D model disclaimer"><textarea rows={2} className={inputCls} value={(f.sceneDisclaimer as string) ?? ""} onChange={set("sceneDisclaimer")} /></Field></div>
        <div className="md:col-span-2"><Field label="Planning data notice"><textarea rows={2} className={inputCls} value={(f.demoDisclaimer as string) ?? ""} onChange={set("demoDisclaimer")} /></Field></div>
        <div className="flex items-center justify-between rounded-2xl border p-4 md:col-span-2">
          <div><div className="font-medium">Planning figures</div><div className="text-sm text-muted-foreground">Mark planning totals clearly. Turn this off only when the figures are verified.</div></div>
          <Toggle checked={!!f.isDemoData} onChange={(v) => setF({ ...f, isDemoData: v })} testId="toggle-org-demo" />
        </div>
      </div>
    </>
  );
}

/* ---------- campaigns ---------- */
function Campaigns({ orgSlug }: { orgSlug: string }) {
  const q = useAdminListCampaigns(orgSlug, { query: { queryKey: getAdminListCampaignsQueryKey(orgSlug) } });
  const create = useCreateCampaign();
  const update = useUpdateCampaign();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [edit, setEdit] = useState<Partial<Campaign> & { isNew?: boolean } | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: getAdminListCampaignsQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getListCampaignsQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getGetImpactSummaryQueryKey(orgSlug) });
  };
  const save = () => {
    if (!edit) return;
    const opts = { onSuccess: () => { refresh(); setEdit(null); toast({ title: "Campaign saved" }); }, onError: (e: unknown) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }) };
    const dates = { startsAt: edit.startsAt || null, endsAt: edit.endsAt || null };
    if (edit.isNew) create.mutate({ orgSlug, data: { slug: edit.slug ?? "", name: edit.name ?? "", kind: (edit.kind ?? "operating") as CampaignKind, description: edit.description ?? "", isActive: edit.isActive ?? true, ...dates } }, opts);
    else update.mutate({ orgSlug, campaignId: edit.id!, data: { name: edit.name, description: edit.description, isActive: edit.isActive, ...dates } }, opts);
  };
  return (
    <>
      <SectionHead title="Campaigns" sub="Operating and capital funds are always kept separate." action={<Btn onClick={() => setEdit({ isNew: true, kind: "operating", isActive: true })} data-testid="button-new-campaign"><Plus className="h-4 w-4" /> New campaign</Btn>} />
      {q.isLoading ? <Sk className="h-60" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.length ? <EmptyState title="No campaigns" detail="Create an operating fund to begin." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {q.data.map((c) => (
            <div key={c.id} className="rounded-2xl border bg-card p-5" data-testid={`card-campaign-${c.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className={cn("eyebrow", c.kind === "capital" ? "text-[hsl(28_60%_38%)]" : "text-primary")}>{c.kind}</div>
                  <div className="mt-1 font-display text-xl">{c.name}</div>
                </div>
                <span className={cn("rounded-full px-2 py-0.5 text-xs", c.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{c.isActive ? "Active" : "Inactive"}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>
              <ProgressBar className="mt-4" raised={c.raisedCents} goal={c.goalCents} tone={c.kind === "capital" ? "accent" : "primary"} />
              <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{money(c.raisedCents)} of {money(c.goalCents)}</span><span>{c.missionCount} missions · {c.donorCount} donors</span></div>
              <div className="mt-4 flex gap-2">
                <Btn variant="ghost" onClick={() => setEdit({ ...c })} data-testid={`button-edit-campaign-${c.id}`}><Pencil className="h-3.5 w-3.5" /> Edit</Btn>
                <Btn variant="ghost" onClick={() => update.mutate({ orgSlug, campaignId: c.id, data: { isActive: !c.isActive } }, { onSuccess: refresh })} data-testid={`button-toggle-campaign-${c.id}`}>{c.isActive ? "Deactivate" : "Activate"}</Btn>
              </div>
            </div>
          ))}
        </div>
      )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.isNew ? "New campaign" : "Edit campaign"}</DialogTitle><DialogDescription>Campaign goals are the sum of their missions' goals.</DialogDescription></DialogHeader>
          {edit && (
            <div className="space-y-4">
              <Field label="Name"><input className={inputCls} value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value, ...(edit.isNew ? { slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") } : {}) })} data-testid="input-campaign-name" /></Field>
              {edit.isNew && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Slug"><input className={inputCls} value={edit.slug ?? ""} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} data-testid="input-campaign-slug" /></Field>
                  <Field label="Kind"><select className={inputCls} value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as CampaignKind })} data-testid="select-campaign-kind"><option value="operating">Operating</option><option value="capital">Capital</option></select></Field>
                </div>
              )}
              <Field label="Description"><textarea rows={3} className={inputCls} value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Starts"><input type="date" className={inputCls} value={edit.startsAt?.slice(0, 10) ?? ""} onChange={(e) => setEdit({ ...edit, startsAt: e.target.value || null })} /></Field>
                <Field label="Ends"><input type="date" className={inputCls} value={edit.endsAt?.slice(0, 10) ?? ""} onChange={(e) => setEdit({ ...edit, endsAt: e.target.value || null })} /></Field>
              </div>
              <div className="flex items-center justify-between"><span className="text-sm">Active</span><Toggle checked={edit.isActive ?? true} onChange={(v) => setEdit({ ...edit, isActive: v })} /></div>
            </div>
          )}
          <DialogFooter><Btn variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn><Btn onClick={save} disabled={create.isPending || update.isPending || !edit?.name} data-testid="button-save-campaign">Save</Btn></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------- missions ---------- */
type MissionDraft = Partial<Mission> & { isNew?: boolean; goalDollars?: string; impactText?: string };
function Missions({ orgSlug }: { orgSlug: string }) {
  const q = useAdminListMissions(orgSlug, { query: { queryKey: getAdminListMissionsQueryKey(orgSlug) } });
  const camps = useAdminListCampaigns(orgSlug, { query: { queryKey: getAdminListCampaignsQueryKey(orgSlug) } });
  const create = useCreateMission();
  const update = useUpdateMission();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [edit, setEdit] = useState<MissionDraft | null>(null);
  const goalLabel = camps.data?.find((campaign) => campaign.id === edit?.campaignId)?.kind === "capital"
    ? "Capital project goal (USD)"
    : "Annual sustaining cost (USD)";
  const refresh = () => {
    qc.invalidateQueries({ queryKey: getAdminListMissionsQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getListMissionsQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getGetImpactSummaryQueryKey(orgSlug) });
  };
  const open = (m?: Mission) =>
    setEdit(m ? { ...m, goalDollars: String(m.goalCents / 100), impactText: m.impactStatements.join("\n") } : { isNew: true, campaignId: camps.data?.[0]?.id, icon: "sparkles", isActive: true, isDemo: false, sortOrder: (q.data?.length ?? 0) + 1, goalDollars: "", impactText: "" });
  const save = () => {
    if (!edit) return;
    const goalCents = Math.round(Number(edit.goalDollars || 0) * 100);
    const impactStatements = (edit.impactText ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
    const common = { campaignId: edit.campaignId!, title: edit.title ?? "", summary: edit.summary ?? "", description: edit.description ?? "", icon: edit.icon ?? "sparkles", imageUrl: edit.imageUrl ?? null, goalCents, sortOrder: Number(edit.sortOrder ?? 0), isActive: edit.isActive ?? true, isDemo: edit.isDemo ?? false, impactStatements };
    const opts = { onSuccess: () => { refresh(); setEdit(null); toast({ title: "Mission saved" }); }, onError: (e: unknown) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }) };
    if (edit.isNew) create.mutate({ orgSlug, data: { ...common, slug: edit.slug ?? "" } }, opts);
    else update.mutate({ orgSlug, missionId: edit.id!, data: common }, opts);
  };
  return (
    <>
      <SectionHead title="Missions" sub="Operating fundraiser amounts represent one year of sustaining each service. Capital projects have separate goals." action={<Btn onClick={() => open()} disabled={!camps.data?.length} data-testid="button-new-mission"><Plus className="h-4 w-4" /> New mission</Btn>} />
      {q.isLoading ? <Sk className="h-72" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.length ? <EmptyState title="No missions yet" detail="Add the first thing your community can keep running." /> : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          {q.data.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-4 border-b p-4 last:border-0" data-testid={`row-admin-mission-${m.id}`}>
              <div className="grid h-12 w-16 shrink-0 place-items-center overflow-hidden rounded-lg tile-blue text-white">{m.imageUrl ? <img src={assetUrl(m.imageUrl)} alt="" className="h-full w-full object-cover" /> : <MissionIcon name={m.icon} className="h-5 w-5" />}</div>
              <div className="min-w-[200px] flex-1">
                <div className="flex items-center gap-2"><span className="font-medium">{m.title}</span>{m.isDemo && <span className="rounded bg-accent/15 px-1.5 text-[10px] uppercase text-[hsl(28_60%_35%)]">planning</span>}</div>
                <div className="text-xs text-muted-foreground">{m.campaignName} · {money(m.raisedCents)} of {money(m.goalCents)} · {m.roomKeys.length} rooms</div>
              </div>
              <div className="flex items-center gap-2 text-xs"><span className="text-muted-foreground">{m.isActive ? "Active" : "Hidden"}</span><Toggle checked={m.isActive} onChange={(v) => update.mutate({ orgSlug, missionId: m.id, data: { isActive: v } }, { onSuccess: refresh })} testId={`toggle-mission-active-${m.id}`} /></div>
              <Btn variant="ghost" onClick={() => open(m)} data-testid={`button-edit-mission-${m.id}`}><Pencil className="h-3.5 w-3.5" /> Edit</Btn>
            </div>
          ))}
        </div>
      )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{edit?.isNew ? "New mission" : "Edit mission"}</DialogTitle><DialogDescription>Operating amounts are annual sustaining costs; capital project amounts are separate. Raised totals come only from confirmed gifts.</DialogDescription></DialogHeader>
          {edit && (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Title"><input className={inputCls} value={edit.title ?? ""} onChange={(e) => setEdit({ ...edit, title: e.target.value, ...(edit.isNew ? { slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") } : {}) })} data-testid="input-mission-title" /></Field>
              {edit.isNew ? <Field label="Slug"><input className={inputCls} value={edit.slug ?? ""} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} data-testid="input-mission-slug" /></Field> : <Field label="Slug"><input className={inputCls} value={edit.slug} disabled /></Field>}
              <Field label="Campaign"><select className={inputCls} value={edit.campaignId} onChange={(e) => setEdit({ ...edit, campaignId: Number(e.target.value) })} data-testid="select-mission-campaign">{camps.data?.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.kind})</option>)}</select></Field>
              <Field label={goalLabel}><input inputMode="decimal" className={inputCls} value={edit.goalDollars} onChange={(e) => setEdit({ ...edit, goalDollars: e.target.value.replace(/[^0-9.]/g, "") })} data-testid="input-mission-goal" /></Field>
              <Field label="Icon (lucide name)" hint="e.g. droplets, lightbulb, book-open, car"><div className="flex items-center gap-2"><input className={inputCls} value={edit.icon ?? ""} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} data-testid="input-mission-icon" /><MissionIcon name={edit.icon ?? ""} className="h-5 w-5 shrink-0 text-primary" /></div></Field>
              <Field label="Sort order"><input type="number" className={inputCls} value={edit.sortOrder ?? 0} onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) })} /></Field>
              <div className="md:col-span-2"><Field label="Summary"><input className={inputCls} value={edit.summary ?? ""} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} data-testid="input-mission-summary" /></Field></div>
              <div className="md:col-span-2"><Field label="Description"><textarea rows={4} className={inputCls} value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field></div>
              <div className="md:col-span-2"><Field label="Impact statements" hint="One per line"><textarea rows={3} className={inputCls} value={edit.impactText} onChange={(e) => setEdit({ ...edit, impactText: e.target.value })} /></Field></div>
              <div className="md:col-span-2"><ImageField label="Image" value={edit.imageUrl} onChange={(v) => setEdit({ ...edit, imageUrl: v })} testId="upload-mission-image" /></div>
              <div className="flex items-center justify-between rounded-xl border p-3"><span className="text-sm">Active</span><Toggle checked={edit.isActive ?? true} onChange={(v) => setEdit({ ...edit, isActive: v })} /></div>
              <div className="flex items-center justify-between rounded-xl border p-3"><span className="text-sm">Planning figures</span><Toggle checked={edit.isDemo ?? false} onChange={(v) => setEdit({ ...edit, isDemo: v })} /></div>
            </div>
          )}
          <DialogFooter><Btn variant="ghost" onClick={() => setEdit(null)}>Cancel</Btn><Btn onClick={save} disabled={create.isPending || update.isPending || !edit?.title || !edit?.campaignId} data-testid="button-save-mission">Save mission</Btn></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------- scene ---------- */
function SceneEditor({ orgSlug }: { orgSlug: string }) {
  const q = useGetScene(orgSlug, { query: { queryKey: getGetSceneQueryKey(orgSlug) } });
  const missions = useAdminListMissions(orgSlug, { query: { queryKey: getAdminListMissionsQueryKey(orgSlug) } });
  const updateRoom = useUpdateRoom();
  const createH = useCreateHotspot();
  const updateH = useUpdateHotspot();
  const deleteH = useDeleteHotspot();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [room, setRoom] = useState<Room | null>(null);
  const [hot, setHot] = useState<(Partial<Hotspot> & { isNew?: boolean; pos?: string }) | null>(null);
  const [del, setDel] = useState<Hotspot | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: getGetSceneQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getListMissionsQueryKey(orgSlug) });
    qc.invalidateQueries({ queryKey: getAdminListMissionsQueryKey(orgSlug) });
  };
  const fail = (e: unknown) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" });
  const floors = useMemo(() => [...(q.data?.floors ?? [])].sort((a, b) => a.level - b.level), [q.data]);
  if (q.isLoading) return <Sk className="h-96" />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const scene = q.data;
  const saveRoom = () => room && updateRoom.mutate({ orgSlug, roomId: room.id, data: { label: room.label, description: room.description, isProvisional: room.isProvisional, missionId: room.missionId, color: room.color } }, { onSuccess: () => { refresh(); setRoom(null); toast({ title: "Room updated" }); }, onError: fail });
  const saveHot = () => {
    if (!hot) return;
    const position = (hot.pos ?? "0,0,0").split(",").map((n) => Number(n.trim()) || 0).slice(0, 3);
    while (position.length < 3) position.push(0);
    const data = { label: hot.label ?? "", description: hot.description ?? "", position, roomKey: hot.roomKey || null, missionId: hot.missionId ?? null, sortOrder: Number(hot.sortOrder ?? 0) };
    const opts = { onSuccess: () => { refresh(); setHot(null); toast({ title: "Hotspot saved" }); }, onError: fail };
    if (hot.isNew) createH.mutate({ orgSlug, data }, opts);
    else updateH.mutate({ orgSlug, hotspotId: hot.id!, data }, opts);
  };
  return (
    <>
      <SectionHead title="3D scene" sub={scene.disclaimer} action={<Link href={`/${orgSlug}/explore`} className="rounded-full border bg-card px-4 py-2 text-sm">Open explorer</Link>} />
      <div className="space-y-8">
        {floors.map((f) => (
          <div key={f.key}>
            <div className="mb-3 font-display text-xl">{f.label}</div>
            <div className="grid gap-3 md:grid-cols-2">
              {scene.rooms.filter((r) => r.floorKey === f.key).map((r) => (
                <button key={r.id} onClick={() => setRoom({ ...r })} data-testid={`button-edit-room-${r.key}`} className="flex items-start gap-3 rounded-2xl border bg-card p-4 text-left transition hover:border-primary">
                  <span className="mt-1 h-4 w-4 shrink-0 rounded" style={{ background: r.color }} />
                  <div className="flex-1">
                    <div className="font-medium">{r.label}</div>
                    <div className="text-xs text-muted-foreground">{r.missionSlug ? `Linked: ${missions.data?.find((m) => m.id === r.missionId)?.title ?? r.missionSlug}` : "No mission linked"}{r.openToBelow ? " · open to below" : ""}</div>
                    {r.isProvisional && <ProvisionalTag className="mt-2" />}
                  </div>
                  <Pencil className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        ))}
        <div>
          <div className="mb-3 flex items-center justify-between"><div className="font-display text-xl">Hotspots</div><Btn variant="ghost" onClick={() => setHot({ isNew: true, pos: "0, 2, 0", sortOrder: scene.hotspots.length + 1 })} data-testid="button-new-hotspot"><Plus className="h-4 w-4" /> Add hotspot</Btn></div>
          {scene.hotspots.length === 0 ? <EmptyState title="No hotspots" detail="Hotspots are clickable markers in the 3D model." /> : (
            <div className="overflow-hidden rounded-2xl border bg-card">
              {scene.hotspots.map((h) => (
                <div key={h.id} className="flex items-center gap-4 border-b p-4 last:border-0" data-testid={`row-hotspot-${h.id}`}>
                  <span className="h-3 w-3 rounded-full bg-accent" />
                  <div className="flex-1"><div className="font-medium">{h.label}</div><div className="text-xs text-muted-foreground">[{h.position.map((n) => n.toFixed(1)).join(", ")}] {h.roomKey ? `· ${h.roomKey}` : ""} {h.missionSlug ? `· ${h.missionSlug}` : ""}</div></div>
                  <Btn variant="ghost" onClick={() => setHot({ ...h, pos: h.position.join(", ") })} data-testid={`button-edit-hotspot-${h.id}`}><Pencil className="h-3.5 w-3.5" /></Btn>
                  <Btn variant="ghost" onClick={() => setDel(h)} data-testid={`button-delete-hotspot-${h.id}`}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Btn>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!room} onOpenChange={(o) => !o && setRoom(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit room</DialogTitle><DialogDescription>Mark rooms as provisional until IAA confirms their use.</DialogDescription></DialogHeader>
          {room && (
            <div className="space-y-4">
              <Field label="Label"><input className={inputCls} value={room.label} onChange={(e) => setRoom({ ...room, label: e.target.value })} data-testid="input-room-label" /></Field>
              <Field label="Description"><textarea rows={3} className={inputCls} value={room.description} onChange={(e) => setRoom({ ...room, description: e.target.value })} /></Field>
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <Field label="Linked mission"><select className={inputCls} value={room.missionId ?? ""} onChange={(e) => setRoom({ ...room, missionId: e.target.value ? Number(e.target.value) : null })} data-testid="select-room-mission"><option value="">None</option>{missions.data?.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></Field>
                <Field label="Color"><input type="color" className="h-[42px] w-14 rounded-xl border bg-card p-1" value={room.color} onChange={(e) => setRoom({ ...room, color: e.target.value })} /></Field>
              </div>
              <div className="flex items-center justify-between rounded-xl border p-3"><div><div className="text-sm font-medium">Provisional</div><div className="text-xs text-muted-foreground">Shows "Unconfirmed layout" everywhere</div></div><Toggle checked={room.isProvisional} onChange={(v) => setRoom({ ...room, isProvisional: v })} testId="toggle-room-provisional" /></div>
            </div>
          )}
          <DialogFooter><Btn variant="ghost" onClick={() => setRoom(null)}>Cancel</Btn><Btn onClick={saveRoom} disabled={updateRoom.isPending} data-testid="button-save-room">Save room</Btn></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!hot} onOpenChange={(o) => !o && setHot(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{hot?.isNew ? "New hotspot" : "Edit hotspot"}</DialogTitle><DialogDescription>Position is x, y, z in meters from the building's ground center. +z points to the main entrance.</DialogDescription></DialogHeader>
          {hot && (
            <div className="space-y-4">
              <Field label="Label"><input className={inputCls} value={hot.label ?? ""} onChange={(e) => setHot({ ...hot, label: e.target.value })} data-testid="input-hotspot-label" /></Field>
              <Field label="Description"><textarea rows={2} className={inputCls} value={hot.description ?? ""} onChange={(e) => setHot({ ...hot, description: e.target.value })} /></Field>
              <Field label="Position (x, y, z)"><input className={inputCls} value={hot.pos ?? ""} onChange={(e) => setHot({ ...hot, pos: e.target.value })} data-testid="input-hotspot-position" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Room"><select className={inputCls} value={hot.roomKey ?? ""} onChange={(e) => setHot({ ...hot, roomKey: e.target.value || null })}><option value="">None</option>{scene.rooms.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></Field>
                <Field label="Mission"><select className={inputCls} value={hot.missionId ?? ""} onChange={(e) => setHot({ ...hot, missionId: e.target.value ? Number(e.target.value) : null })}><option value="">None</option>{missions.data?.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></Field>
              </div>
            </div>
          )}
          <DialogFooter><Btn variant="ghost" onClick={() => setHot(null)}>Cancel</Btn><Btn onClick={saveHot} disabled={createH.isPending || updateH.isPending || !hot?.label} data-testid="button-save-hotspot">Save</Btn></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete "{del?.label}"?</AlertDialogTitle><AlertDialogDescription>The marker will disappear from the explorer.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-delete-hotspot" onClick={() => del && deleteH.mutate({ orgSlug, hotspotId: del.id }, { onSuccess: () => { refresh(); toast({ title: "Hotspot deleted" }); }, onError: fail })}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ---------- donations ---------- */
const STATUS_TONE: Record<DonationStatus, string> = { confirmed: "bg-primary/10 text-primary", pending: "bg-accent/15 text-[hsl(28_60%_35%)]", failed: "bg-destructive/10 text-destructive", refunded: "bg-muted text-muted-foreground" };
function Donations({ orgSlug }: { orgSlug: string }) {
  const [status, setStatus] = useState<DonationStatus | "">("");
  const [missionId, setMissionId] = useState<string>("");
  const [frequency, setFrequency] = useState<DonationFrequency | "">("");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchText); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [searchText]);
  const params: AdminListDonationsParams = { page, pageSize: 25, ...(status ? { status } : {}), ...(missionId ? { missionId: Number(missionId) } : {}), ...(frequency ? { frequency } : {}), ...(search ? { search } : {}) };
  const q = useAdminListDonations(orgSlug, params, { query: { queryKey: getAdminListDonationsQueryKey(orgSlug, params) } });
  const missions = useAdminListMissions(orgSlug, { query: { queryKey: getAdminListMissionsQueryKey(orgSlug) } });
  const upd = useUpdateDonationStatus();
  const qc = useQueryClient();
  const { toast } = useToast();
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  const setStat = (id: string, s: DonationStatus) =>
    upd.mutate({ orgSlug, donationId: id, data: { status: s } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getAdminListDonationsQueryKey(orgSlug) });
        qc.invalidateQueries({ queryKey: getGetAdminSummaryQueryKey(orgSlug) });
        qc.invalidateQueries({ queryKey: getGetImpactSummaryQueryKey(orgSlug) });
        qc.invalidateQueries({ queryKey: getListMissionsQueryKey(orgSlug) });
        toast({ title: `Marked ${s}` });
      },
      onError: (e) => toast({ title: "Could not update", description: errMsg(e), variant: "destructive" }),
    });
  return (
    <>
      <SectionHead title="Donations" sub="Donor emails are visible only here." action={<a href={`${import.meta.env.BASE_URL}api/admin/orgs/${orgSlug}/donations/export.csv`} className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm" data-testid="link-export-csv"><Download className="h-4 w-4" /> Export CSV</a>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className={cn(inputCls, "pl-9")} placeholder="Search name, email, message" value={searchText} onChange={(e) => setSearchText(e.target.value)} data-testid="input-donation-search" /></label>
        <select className={cn(inputCls, "w-auto")} value={status} onChange={(e) => { setStatus(e.target.value as DonationStatus | ""); setPage(1); }} data-testid="select-donation-status"><option value="">All statuses</option>{(["confirmed", "pending", "failed", "refunded"] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select className={cn(inputCls, "w-auto")} value={missionId} onChange={(e) => { setMissionId(e.target.value); setPage(1); }} data-testid="select-donation-mission"><option value="">All missions</option>{missions.data?.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select>
        <select className={cn(inputCls, "w-auto")} value={frequency} onChange={(e) => { setFrequency(e.target.value as DonationFrequency | ""); setPage(1); }} data-testid="select-donation-frequency"><option value="">Any frequency</option><option value="one_time">One time</option><option value="monthly">Monthly</option></select>
      </div>
      {q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground"><tr>{["Date", "Donor", "Mission", "Amount", "Status", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {q.isLoading && Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={6} className="px-4 py-2"><Sk className="h-8" /></td></tr>)}
              {q.data?.items.map((d) => (
                <tr key={d.id} className="border-b last:border-0 hover:bg-muted/40" data-testid={`row-donation-${d.id}`}>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(d.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3"><div className="font-medium">{d.isAnonymous ? <span className="italic">Anonymous</span> : d.donorName ?? "--"}</div><div className="text-xs text-muted-foreground">{d.donorEmail ?? "no email"}{d.isSeed ? " · seed" : ""}</div></td>
                  <td className="px-4 py-3">{d.missionTitle}</td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">{money(d.amountCents)}{d.frequency === "monthly" && <span className="text-xs text-muted-foreground">/mo</span>}</td>
                  <td className="px-4 py-3"><span className={cn("rounded-full px-2 py-0.5 text-xs", STATUS_TONE[d.status])}>{d.status}</span></td>
                  <td className="px-4 py-3 text-right">
                    <select value="" onChange={(e) => e.target.value && setStat(d.id, e.target.value as DonationStatus)} className="rounded-lg border bg-card px-2 py-1 text-xs" data-testid={`select-status-${d.id}`} aria-label="Change status">
                      <option value="">Change</option>
                      {(["confirmed", "pending", "failed", "refunded"] as const).filter((s) => s !== d.status).map((s) => <option key={s} value={s}>Mark {s}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {q.data && q.data.items.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">No donations match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {q.data && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>{q.data.total} donations</span>
          <div className="flex items-center gap-2">
            <Btn variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="button-page-prev"><ChevronLeft className="h-4 w-4" /></Btn>
            <span>Page {page} of {pages}</span>
            <Btn variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)} data-testid="button-page-next"><ChevronRight className="h-4 w-4" /></Btn>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- members ---------- */
function Members({ orgSlug }: { orgSlug: string }) {
  const q = useListMembers(orgSlug, { query: { queryKey: getListMembersQueryKey(orgSlug) } });
  const add = useAddMember();
  const remove = useRemoveMember();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("editor");
  const [del, setDel] = useState<{ id: number; email: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: getListMembersQueryKey(orgSlug) });
  return (
    <>
      <SectionHead title="Members" sub="Owners and admins manage everything. Editors manage content. Presenters run the live display." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate({ orgSlug, data: { email: email.trim(), role } }, { onSuccess: () => { refresh(); setEmail(""); toast({ title: "Invitation added", description: "They will gain access when they sign in with this email." }); }, onError: (er) => toast({ title: "Could not add", description: errMsg(er), variant: "destructive" }) });
        }}
        className="mb-6 flex flex-wrap gap-2 rounded-2xl border bg-card p-4"
      >
        <input type="email" required className={cn(inputCls, "min-w-[220px] flex-1")} placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="input-member-email" />
        <select className={cn(inputCls, "w-auto")} value={role} onChange={(e) => setRole(e.target.value as MemberRole)} data-testid="select-member-role">{(["owner", "admin", "editor", "presenter"] as const).map((r) => <option key={r} value={r}>{r}</option>)}</select>
        <Btn type="submit" disabled={add.isPending} data-testid="button-add-member"><Plus className="h-4 w-4" /> Invite</Btn>
      </form>
      {q.isLoading ? <Sk className="h-48" /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          {q.data?.map((m) => (
            <div key={m.id} className="flex items-center gap-4 border-b p-4 last:border-0" data-testid={`row-member-${m.id}`}>
              <div className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 font-display text-primary">{m.email.charAt(0).toUpperCase()}</div>
              <div className="flex-1"><div className="font-medium">{m.email}</div><div className="text-xs text-muted-foreground">{m.role} · {m.status === "invited" ? "invited, not yet signed in" : "active"}</div></div>
              <Btn variant="ghost" onClick={() => setDel({ id: m.id, email: m.email })} data-testid={`button-remove-member-${m.id}`}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Btn>
            </div>
          ))}
        </div>
      )}
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove {del?.email}?</AlertDialogTitle><AlertDialogDescription>They will lose access to this organization's admin portal.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-remove-member" onClick={() => del && remove.mutate({ orgSlug, memberId: del.id }, { onSuccess: () => { refresh(); toast({ title: "Member removed" }); }, onError: (e) => toast({ title: "Could not remove", description: errMsg(e), variant: "destructive" }) })}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
