import { createHash } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  campaignsTable,
  db,
  donationsTable,
  missionsTable,
  roomsTable,
  type Campaign,
  type Donation,
  type Mission,
  type Organization,
} from "@workspace/db";

export interface MissionStats {
  raisedCents: number;
  baselineRaisedCents: number;
  donorCount: number;
  monthlyDonorCount: number;
}

const EMPTY: MissionStats = {
  raisedCents: 0,
  baselineRaisedCents: 0,
  donorCount: 0,
  monthlyDonorCount: 0,
};

/** All totals come from confirmed donation rows only. */
export async function getMissionStats(
  organizationId: number,
): Promise<Map<number, MissionStats>> {
  const rows = await db
    .select({
      missionId: donationsTable.missionId,
      raised: sql<number>`coalesce(sum(${donationsTable.amountCents}), 0)::int`,
      baseline: sql<number>`coalesce(sum(case when ${donationsTable.isSeed} then ${donationsTable.amountCents} else 0 end), 0)::int`,
      donors: sql<number>`count(distinct coalesce(lower(${donationsTable.donorEmail}), ${donationsTable.id}))::int`,
      monthly: sql<number>`count(distinct case when ${donationsTable.frequency} = 'monthly' then coalesce(lower(${donationsTable.donorEmail}), ${donationsTable.id}) end)::int`,
    })
    .from(donationsTable)
    .where(
      and(
        eq(donationsTable.organizationId, organizationId),
        eq(donationsTable.status, "confirmed"),
      ),
    )
    .groupBy(donationsTable.missionId);
  const map = new Map<number, MissionStats>();
  for (const r of rows) {
    map.set(r.missionId, {
      raisedCents: Number(r.raised),
      baselineRaisedCents: Number(r.baseline),
      donorCount: Number(r.donors),
      monthlyDonorCount: Number(r.monthly),
    });
  }
  return map;
}

export async function getMissionsWithCampaigns(
  organizationId: number,
  opts: { includeInactive?: boolean } = {},
) {
  const rows = await db
    .select({ mission: missionsTable, campaign: campaignsTable })
    .from(missionsTable)
    .innerJoin(campaignsTable, eq(missionsTable.campaignId, campaignsTable.id))
    .where(
      opts.includeInactive
        ? eq(missionsTable.organizationId, organizationId)
        : and(
            eq(missionsTable.organizationId, organizationId),
            eq(missionsTable.isActive, true),
          ),
    )
    .orderBy(asc(missionsTable.sortOrder), asc(missionsTable.id));
  return rows;
}

export async function getRoomKeysByMission(
  organizationId: number,
): Promise<Map<number, string[]>> {
  const rooms = await db
    .select({ key: roomsTable.key, missionId: roomsTable.missionId })
    .from(roomsTable)
    .where(eq(roomsTable.organizationId, organizationId))
    .orderBy(asc(roomsTable.sortOrder));
  const map = new Map<number, string[]>();
  for (const r of rooms) {
    if (r.missionId == null) continue;
    const list = map.get(r.missionId) ?? [];
    list.push(r.key);
    map.set(r.missionId, list);
  }
  return map;
}

export function serializeMission(
  mission: Mission,
  campaign: Campaign,
  stats: MissionStats | undefined,
  roomKeys: string[],
) {
  const s = stats ?? EMPTY;
  return {
    id: mission.id,
    organizationId: mission.organizationId,
    campaignId: mission.campaignId,
    campaignName: campaign.name,
    kind: campaign.kind,
    slug: mission.slug,
    title: mission.title,
    summary: mission.summary,
    description: mission.description,
    icon: mission.icon,
    imageUrl: mission.imageUrl,
    goalCents: mission.goalCents,
    raisedCents: s.raisedCents,
    baselineRaisedCents: s.baselineRaisedCents,
    donorCount: s.donorCount,
    monthlyDonorCount: s.monthlyDonorCount,
    sortOrder: mission.sortOrder,
    isActive: mission.isActive,
    isDemo: mission.isDemo,
    impactStatements: mission.impactStatements,
    roomKeys,
  };
}

export async function listSerializedMissions(
  organizationId: number,
  opts: { includeInactive?: boolean } = {},
) {
  const [rows, stats, roomKeys] = await Promise.all([
    getMissionsWithCampaigns(organizationId, opts),
    getMissionStats(organizationId),
    getRoomKeysByMission(organizationId),
  ]);
  return rows.map(({ mission, campaign }) =>
    serializeMission(
      mission,
      campaign,
      stats.get(mission.id),
      roomKeys.get(mission.id) ?? [],
    ),
  );
}

export async function listSerializedCampaigns(
  organizationId: number,
  opts: { includeInactive?: boolean } = {},
) {
  const campaigns = await db
    .select()
    .from(campaignsTable)
    .where(
      opts.includeInactive
        ? eq(campaignsTable.organizationId, organizationId)
        : and(
            eq(campaignsTable.organizationId, organizationId),
            eq(campaignsTable.isActive, true),
          ),
    )
    .orderBy(asc(campaignsTable.id));
  const missions = await listSerializedMissions(organizationId, {
    includeInactive: true,
  });
  const donorRows = await db
    .select({
      campaignId: missionsTable.campaignId,
      donors: sql<number>`count(distinct coalesce(lower(${donationsTable.donorEmail}), ${donationsTable.id}))::int`,
    })
    .from(donationsTable)
    .innerJoin(missionsTable, eq(donationsTable.missionId, missionsTable.id))
    .where(
      and(
        eq(donationsTable.organizationId, organizationId),
        eq(donationsTable.status, "confirmed"),
      ),
    )
    .groupBy(missionsTable.campaignId);
  const donorMap = new Map(donorRows.map((r) => [r.campaignId, Number(r.donors)]));
  return campaigns.map((c) => serializeCampaign(c, missions, donorMap.get(c.id) ?? 0));
}

export function serializeCampaign(
  c: Campaign,
  missions: ReturnType<typeof serializeMission>[],
  donorCount: number,
) {
  const mine = missions.filter((m) => m.campaignId === c.id && m.isActive);
  return {
    id: c.id,
    organizationId: c.organizationId,
    slug: c.slug,
    name: c.name,
    kind: c.kind,
    description: c.description,
    goalCents: mine.reduce((a, m) => a + m.goalCents, 0),
    raisedCents: mine.reduce((a, m) => a + m.raisedCents, 0),
    donorCount,
    missionCount: mine.length,
    isActive: c.isActive,
    startsAt: c.startsAt?.toISOString() ?? null,
    endsAt: c.endsAt?.toISOString() ?? null,
  };
}

export function serializeOrgSummary(o: Organization) {
  return {
    id: o.id,
    slug: o.slug,
    name: o.name,
    shortName: o.shortName,
    city: o.city,
    state: o.state,
    tagline: o.tagline,
    heroImageUrl: o.heroImageUrl,
    isFeatured: o.isFeatured,
    isDemoData: o.isDemoData,
  };
}

export function serializeOrg(o: Organization) {
  return {
    ...serializeOrgSummary(o),
    description: o.description,
    address: o.address,
    websiteUrl: o.websiteUrl,
    logoUrl: o.logoUrl,
    sceneDisclaimer: o.sceneDisclaimer,
    demoDisclaimer: o.demoDisclaimer,
  };
}

export function annualized(amountCents: number, frequency: Donation["frequency"]) {
  return frequency === "monthly" ? amountCents * 12 : amountCents;
}

/**
 * Donation ids double as private receipt tokens, so public feeds expose only a
 * one-way derived identifier that cannot be used to fetch a receipt.
 */
export function publicDonationId(id: string): string {
  return createHash("sha256").update(`public-feed:${id}`).digest("hex").slice(0, 20);
}

export function publicDisplayName(d: Donation): string {
  if (d.isAnonymous || !d.donorName?.trim()) return "Anonymous";
  return d.donorName.trim().split(/\s+/)[0]!;
}

export async function listRecentPublicDonations(organizationId: number, limit: number) {
  const rows = await db
    .select({ d: donationsTable, m: missionsTable })
    .from(donationsTable)
    .innerJoin(missionsTable, eq(donationsTable.missionId, missionsTable.id))
    .where(
      and(
        eq(donationsTable.organizationId, organizationId),
        eq(donationsTable.status, "confirmed"),
      ),
    )
    .orderBy(desc(sql`coalesce(${donationsTable.confirmedAt}, ${donationsTable.createdAt})`))
    .limit(limit);
  return rows.map(({ d, m }) => ({
    id: publicDonationId(d.id),
    displayName: publicDisplayName(d),
    amountCents: d.amountCents,
    frequency: d.frequency,
    missionTitle: m.title,
    missionSlug: m.slug,
    message: d.message,
    createdAt: (d.confirmedAt ?? d.createdAt).toISOString(),
  }));
}

export function percent(raised: number, goal: number) {
  if (goal <= 0) return 0;
  return Math.round((raised / goal) * 1000) / 10;
}

export async function getRecurringTotals(organizationId: number) {
  const [row] = await db
    .select({
      monthly: sql<number>`coalesce(sum(${donationsTable.amountCents}), 0)::int`,
      donors: sql<number>`count(distinct coalesce(lower(${donationsTable.donorEmail}), ${donationsTable.id}))::int`,
    })
    .from(donationsTable)
    .where(
      and(
        eq(donationsTable.organizationId, organizationId),
        eq(donationsTable.status, "confirmed"),
        eq(donationsTable.frequency, "monthly"),
      ),
    );
  const monthly = Number(row?.monthly ?? 0);
  return {
    monthlyRecurringCents: monthly,
    annualizedRecurringCents: monthly * 12,
    monthlyDonorCount: Number(row?.donors ?? 0),
  };
}

export function toMissionProgress(m: ReturnType<typeof serializeMission>) {
  return {
    missionId: m.id,
    slug: m.slug,
    title: m.title,
    icon: m.icon,
    kind: m.kind,
    goalCents: m.goalCents,
    raisedCents: m.raisedCents,
    donorCount: m.donorCount,
    percent: percent(m.raisedCents, m.goalCents),
  };
}
