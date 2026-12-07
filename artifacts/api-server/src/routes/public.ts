import { Router, type IRouter } from "express";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db, donationsTable, organizationsTable } from "@workspace/db";
import {
  ListMissionsQueryParams,
  ListRecentDonationsQueryParams,
} from "@workspace/api-zod";
import { loadOrg } from "../lib/auth";
import {
  getRecurringTotals,
  listRecentPublicDonations,
  listSerializedCampaigns,
  listSerializedMissions,
  percent,
  publicDisplayName,
  publicDonationId,
  serializeOrg,
  serializeOrgSummary,
  toMissionProgress,
} from "../lib/fundraising";
import { buildScene } from "../lib/scene";

const router: IRouter = Router();

router.get("/orgs", async (_req, res) => {
  const orgs = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.isActive, true))
    .orderBy(desc(organizationsTable.isFeatured), asc(organizationsTable.name));
  res.json(orgs.map(serializeOrgSummary));
});

router.get("/orgs/:orgSlug", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org || !org.isActive) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  res.json(serializeOrg(org));
});

router.get("/orgs/:orgSlug/campaigns", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  res.json(await listSerializedCampaigns(org.id));
});

router.get("/orgs/:orgSlug/missions", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  const q = ListMissionsQueryParams.safeParse(req.query);
  const kind = q.success ? q.data.kind : undefined;
  const missions = await listSerializedMissions(org.id);
  res.json(kind ? missions.filter((m) => m.kind === kind) : missions);
});

router.get("/orgs/:orgSlug/missions/:missionSlug", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  const missions = await listSerializedMissions(org.id);
  const mission = missions.find((m) => m.slug === req.params.missionSlug);
  if (!mission) {
    res.status(404).json({ error: "Mission not found" });
    return;
  }
  const scene = await buildScene(org);
  const rooms = scene.rooms.filter((r) => r.missionId === mission.id);
  const recent = await db
    .select({ d: donationsTable })
    .from(donationsTable)
    .where(
      and(
        eq(donationsTable.missionId, mission.id),
        eq(donationsTable.status, "confirmed"),
      ),
    )
    .orderBy(desc(sql`coalesce(${donationsTable.confirmedAt}, ${donationsTable.createdAt})`))
    .limit(8);
  res.json({
    ...mission,
    rooms,
    recentDonations: recent.map(({ d }) => ({
      id: publicDonationId(d.id),
      displayName: publicDisplayName(d),
      amountCents: d.amountCents,
      frequency: d.frequency,
      missionTitle: mission.title,
      missionSlug: mission.slug,
      message: d.message,
      createdAt: (d.confirmedAt ?? d.createdAt).toISOString(),
    })),
  });
});

router.get("/orgs/:orgSlug/scene", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  res.json(await buildScene(org));
});

router.get("/orgs/:orgSlug/impact", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  const missions = await listSerializedMissions(org.id);
  const totals = (kind: "operating" | "capital") => {
    const list = missions.filter((m) => m.kind === kind);
    const goal = list.reduce((a, m) => a + m.goalCents, 0);
    const raised = list.reduce((a, m) => a + m.raisedCents, 0);
    return {
      goalCents: goal,
      raisedCents: raised,
      percent: percent(raised, goal),
      missionCount: list.length,
    };
  };

  const confirmed = and(
    eq(donationsTable.organizationId, org.id),
    eq(donationsTable.status, "confirmed"),
  );
  const [counts] = await db
    .select({
      donations: sql<number>`count(*)::int`,
      donors: sql<number>`count(distinct coalesce(lower(${donationsTable.donorEmail}), ${donationsTable.id}))::int`,
      last: sql<string | null>`max(coalesce(${donationsTable.confirmedAt}, ${donationsTable.createdAt}))`,
    })
    .from(donationsTable)
    .where(confirmed);

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - 29);
  const dayExpr = sql<string>`to_char(date_trunc('day', coalesce(${donationsTable.confirmedAt}, ${donationsTable.createdAt}) at time zone 'UTC'), 'YYYY-MM-DD')`;
  const dailyRows = await db
    .select({
      day: dayExpr,
      amount: sql<number>`sum(${donationsTable.amountCents})::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(donationsTable)
    .where(and(confirmed, gte(sql`coalesce(${donationsTable.confirmedAt}, ${donationsTable.createdAt})`, since)))
    .groupBy(dayExpr);
  const byDay = new Map(dailyRows.map((r) => [r.day, r]));
  const daily = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(since);
    d.setUTCDate(since.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    const r = byDay.get(key);
    return { date: key, amountCents: Number(r?.amount ?? 0), count: Number(r?.count ?? 0) };
  });

  const recurring = await getRecurringTotals(org.id);
  res.json({
    organizationSlug: org.slug,
    isDemoData: org.isDemoData,
    operating: totals("operating"),
    capital: totals("capital"),
    donorCount: Number(counts?.donors ?? 0),
    donationCount: Number(counts?.donations ?? 0),
    ...recurring,
    missions: missions.map(toMissionProgress),
    daily,
    lastDonationAt: counts?.last ? new Date(counts.last).toISOString() : null,
  });
});

router.get("/orgs/:orgSlug/donations/recent", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  const q = ListRecentDonationsQueryParams.safeParse(req.query);
  const limit = q.success && q.data.limit ? q.data.limit : 12;
  res.json(await listRecentPublicDonations(org.id, limit));
});

export default router;

