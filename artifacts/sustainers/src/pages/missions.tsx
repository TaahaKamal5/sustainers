import { Link, useParams } from "wouter";
import { getListMissionsQueryKey, useGetOrganization, useListMissions } from "@workspace/api-client-react";
import { Page } from "@/components/site-shell";
import { PlanningNotice, EmptyState, ErrorState, Eyebrow, MissionCard, Reveal, Sk } from "@/components/bits";
import { usePageMeta } from "@/lib/format";

export default function MissionsPage() {
  const { orgSlug = "" } = useParams<{ orgSlug: string }>();
  const { data: org } = useGetOrganization(orgSlug);
  const q = useListMissions(orgSlug, undefined, { query: { enabled: !!orgSlug, queryKey: getListMissionsQueryKey(orgSlug) } });
  usePageMeta(`Missions · ${org?.shortName ?? ""}`, "Every mission is tied to a real room, utility or upkeep cost at the masjid.");
  const all = (q.data ?? []).filter((m) => m.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  const operating = all.filter((m) => m.kind === "operating");
  const capital = all.filter((m) => m.kind === "capital");
  return (
    <Page orgSlug={orgSlug} orgName={org?.shortName}>
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-16 md:px-8">
        <Reveal>
          <Eyebrow>{org?.name}</Eyebrow>
          <h1 className="mt-3 max-w-3xl text-5xl font-light md:text-7xl">Every gift has an address.</h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground">Operating missions keep the building alive day to day. The capital project is a separate fund and is never added to the operating totals.</p>
        </Reveal>
        {org?.isDemoData && <div className="mt-8"><PlanningNotice text={org.demoDisclaimer} /></div>}
      </section>
      {q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <>
          <section className="mx-auto max-w-7xl px-5 py-10 md:px-8">
            <div className="mb-6 flex items-baseline gap-4 border-b pb-4">
              <h2 className="text-3xl">Operating fund</h2>
              <span className="eyebrow text-muted-foreground">{operating.length} missions</span>
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {q.isLoading && Array.from({ length: 6 }).map((_, i) => <Sk key={i} className="h-80" />)}
              {operating.map((m, i) => <MissionCard key={m.id} m={m} orgSlug={orgSlug} index={i % 3} />)}
            </div>
            {!q.isLoading && operating.length === 0 && <EmptyState title="No operating missions yet" detail="Stewards can add missions from the admin portal." />}
          </section>
          <section className="mx-auto mt-10 max-w-7xl px-5 md:px-8">
            <div className="rounded-[2rem] border border-accent/40 bg-[linear-gradient(160deg,hsl(36_60%_93%),hsl(33_45%_87%))] p-6 md:p-10">
              <div className="mb-6 flex flex-wrap items-baseline gap-4">
                <h2 className="text-3xl">Capital project</h2>
                <span className="eyebrow text-[hsl(28_50%_35%)]">Separate fund · not part of operating totals</span>
              </div>
              <div className="grid gap-6 md:grid-cols-2">
                {capital.map((m, i) => <MissionCard key={m.id} m={m} orgSlug={orgSlug} index={i} feature={capital.length === 1} />)}
              </div>
              {!q.isLoading && capital.length === 0 && <p className="text-muted-foreground">No capital project is open right now.</p>}
            </div>
          </section>
          <div className="mt-16 text-center">
            <Link href={`/${orgSlug}/explore`} className="rounded-full border px-6 py-3 text-sm font-semibold" data-testid="link-missions-explore">See the missions in the 3D masjid</Link>
          </div>
        </>
      )}
    </Page>
  );
}
