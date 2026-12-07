import { Router, type IRouter, type Request } from "express";
import { and, count, desc, eq, gte, ilike, or, sql, type SQL } from "drizzle-orm";
import {
  campaignsTable,
  db,
  donationsTable,
  hotspotsTable,
  membershipsTable,
  missionsTable,
  organizationsTable,
  roomsTable,
  type Membership,
  type Organization,
} from "@workspace/db";
import {
  AddMemberBody,
  AdminListDonationsQueryParams,
  CreateCampaignBody,
  CreateHotspotBody,
  CreateMissionBody,
  UpdateCampaignBody,
  UpdateDonationStatusBody,
  UpdateHotspotBody,
  UpdateMissionBody,
  UpdateOrganizationBody,
  UpdateRoomBody,
} from "@workspace/api-zod";
import {
  ALL_ROLES,
  EDIT_ROLES,
  MANAGE_ROLES,
  claimOrganizationOwnership,
  loadOrg,
  requireAuth,
  requireOrgRole,
} from "../lib/auth";
import {
  annualized,
  getRecurringTotals,
  listSerializedCampaigns,
  listSerializedMissions,
  serializeOrg,
  serializeOrgSummary,
  toMissionProgress,
} from "../lib/fundraising";
import { getMissionSlugMap, serializeHotspot, serializeRoom } from "../lib/scene";

const router: IRouter = Router();
router.use("/admin", requireAuth);

function serializeMembership(m: Membership, org: Organization) {
  return {
    id: m.id,
    organizationId: m.organizationId,
    organizationSlug: org.slug,
    organizationName: org.name,
    email: m.email,
    userId: m.userId,
    role: m.role,
    status: m.userId ? ("active" as const) : ("invited" as const),
    createdAt: m.createdAt.toISOString(),
  };
}

function toDate(v: unknown): Date | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

// ---------- Identity ----------
router.get("/admin/me", async (req, res) => {
  const userId = req.userId!;
  const email = req.userEmail ?? null;
  // Activate any email invitations for this user.
  if (email) {
    await db
      .update(membershipsTable)
      .set({ userId })
      .where(and(eq(membershipsTable.email, email), sql`${membershipsTable.userId} is null`));
  }
  const rows = await db
    .select({ m: membershipsTable, o: organizationsTable })
    .from(membershipsTable)
    .innerJoin(organizationsTable, eq(membershipsTable.organizationId, organizationsTable.id))
    .where(eq(membershipsTable.userId, userId));
  const memberCounts = await db
    .select({ orgId: membershipsTable.organizationId, n: count() })
    .from(membershipsTable)
    .groupBy(membershipsTable.organizationId);
  const withMembers = new Set(memberCounts.filter((c) => Number(c.n) > 0).map((c) => c.orgId));
  const orgs = await db.select().from(organizationsTable).where(eq(organizationsTable.isActive, true));
  res.json({
    userId,
    email,
    memberships: rows.map(({ m, o }) => serializeMembership(m, o)),
    claimableOrganizations: orgs.filter((o) => !withMembers.has(o.id)).map(serializeOrgSummary),
  });
});

router.post("/admin/orgs/:orgSlug/claim", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  const email = req.userEmail;
  if (!email) {
    res.status(400).json({ error: "Your account needs an email address to claim an organization" });
    return;
  }
  const id = await claimOrganizationOwnership(org.id, email, req.userId!);
  if (!id) {
    res.status(409).json({ error: "This organization already has administrators. Ask one of them for an invite." });
    return;
  }
  const [m] = await db.select().from(membershipsTable).where(eq(membershipsTable.id, id));
  req.log.info({ orgId: org.id }, "Organization claimed by first owner");
  res.json(serializeMembership(m!, org));
});

// ---------- Organization ----------
router.patch("/admin/orgs/:orgSlug", requireOrgRole(MANAGE_ROLES), async (req, res) => {
  const parsed = UpdateOrganizationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid organization details" });
    return;
  }
  const [updated] = await db
    .update(organizationsTable)
    .set(parsed.data)
    .where(eq(organizationsTable.id, req.org!.id))
    .returning();
  res.json(serializeOrg(updated!));
});

router.get("/admin/orgs/:orgSlug/summary", requireOrgRole(ALL_ROLES), async (req, res) => {
  const org = req.org!;
  const [agg] = await db
    .select({
      confirmedCents: sql<number>`coalesce(sum(case when ${donationsTable.status} = 'confirmed' then ${donationsTable.amountCents} end), 0)::int`,
      confirmedCount: sql<number>`count(*) filter (where ${donationsTable.status} = 'confirmed')::int`,
      pendingCount: sql<number>`count(*) filter (where ${donationsTable.status} = 'pending')::int`,
      failedCount: sql<number>`count(*) filter (where ${donationsTable.status} = 'failed')::int`,
      refundedCount: sql<number>`count(*) filter (where ${donationsTable.status} = 'refunded')::int`,
      refundedCents: sql<number>`coalesce(sum(case when ${donationsTable.status} = 'refunded' then ${donationsTable.amountCents} end), 0)::int`,
    })
    .from(donationsTable)
    .where(eq(donationsTable.organizationId, org.id));
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [week] = await db
    .select({ cents: sql<number>`coalesce(sum(${donationsTable.amountCents}), 0)::int` })
    .from(donationsTable)
    .where(
      and(
        eq(donationsTable.organizationId, org.id),
        eq(donationsTable.status, "confirmed"),
        gte(sql`coalesce(${donationsTable.confirmedAt}, ${donationsTable.createdAt})`, weekAgo),
      ),
    );
  const recurring = await getRecurringTotals(org.id);
  const missions = await listSerializedMissions(org.id);
  res.json({
    confirmedCents: Number(agg?.confirmedCents ?? 0),
    confirmedCount: Number(agg?.confirmedCount ?? 0),
    pendingCount: Number(agg?.pendingCount ?? 0),
    failedCount: Number(agg?.failedCount ?? 0),
    refundedCount: Number(agg?.refundedCount ?? 0),
    refundedCents: Number(agg?.refundedCents ?? 0),
    last7DaysCents: Number(week?.cents ?? 0),
    monthlyRecurringCents: recurring.monthlyRecurringCents,
    annualizedRecurringCents: recurring.annualizedRecurringCents,
    topMissions: missions
      .map(toMissionProgress)
      .sort((a, b) => b.raisedCents - a.raisedCents)
      .slice(0, 5),
  });
});

// ---------- Members ----------
router.get("/admin/orgs/:orgSlug/members", requireOrgRole(MANAGE_ROLES), async (req, res) => {
  const rows = await db
    .select()
    .from(membershipsTable)
    .where(eq(membershipsTable.organizationId, req.org!.id))
    .orderBy(membershipsTable.createdAt);
  res.json(rows.map((m) => serializeMembership(m, req.org!)));
});

router.post("/admin/orgs/:orgSlug/members", requireOrgRole(MANAGE_ROLES), async (req, res) => {
  const parsed = AddMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "A valid email and role are required" });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const role = parsed.data.role;
  const isOwner = req.membership!.role === "owner";
  if (role === "owner" && !isOwner) {
    res.status(403).json({ error: "Only owners can add owners" });
    return;
  }
  const m = await db.transaction(async (tx) => {
    // Lock the org so concurrent role changes cannot remove the last owner.
    await tx.execute(sql`select id from organizations where id = ${req.org!.id} for update`);
    const [existing] = await tx
      .select()
      .from(membershipsTable)
      .where(and(eq(membershipsTable.organizationId, req.org!.id), eq(membershipsTable.email, email)));
    if (existing?.role === "owner" && role !== "owner") {
      if (!isOwner) return { error: "Only owners can change another owner's role" } as const;
      const [owners] = await tx
        .select({ n: count() })
        .from(membershipsTable)
        .where(and(eq(membershipsTable.organizationId, req.org!.id), eq(membershipsTable.role, "owner")));
      if (Number(owners?.n ?? 0) <= 1) return { error: "The organization must keep at least one owner" } as const;
    }
    if (existing) {
      const [updated] = await tx
        .update(membershipsTable)
        .set({ role })
        .where(eq(membershipsTable.id, existing.id))
        .returning();
      return { row: updated! } as const;
    }
    const [created] = await tx
      .insert(membershipsTable)
      .values({ organizationId: req.org!.id, email, role })
      .returning();
    return { row: created! } as const;
  });
  if ("error" in m) {
    res.status(403).json({ error: m.error });
    return;
  }
  res.status(201).json(serializeMembership(m.row, req.org!));
});

router.delete(
  "/admin/orgs/:orgSlug/members/:memberId",
  requireOrgRole(MANAGE_ROLES),
  async (req, res) => {
    const id = Number(req.params.memberId);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select id from organizations where id = ${req.org!.id} for update`);
      const [target] = await tx
        .select()
        .from(membershipsTable)
        .where(and(eq(membershipsTable.id, id), eq(membershipsTable.organizationId, req.org!.id)));
      if (!target) return { status: 404, error: "Member not found" } as const;
      if (target.role === "owner") {
        if (req.membership!.role !== "owner") {
          return { status: 403, error: "Only owners can remove owners" } as const;
        }
        const [owners] = await tx
          .select({ n: count() })
          .from(membershipsTable)
          .where(and(eq(membershipsTable.organizationId, req.org!.id), eq(membershipsTable.role, "owner")));
        if (Number(owners?.n ?? 0) <= 1) {
          return { status: 403, error: "The organization must keep at least one owner" } as const;
        }
      }
      await tx.delete(membershipsTable).where(eq(membershipsTable.id, id));
      return null;
    });
    if (result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(204).end();
  },
);

// ---------- Campaigns ----------
router.get("/admin/orgs/:orgSlug/campaigns", requireOrgRole(ALL_ROLES), async (req, res) => {
  res.json(await listSerializedCampaigns(req.org!.id, { includeInactive: true }));
});

router.post("/admin/orgs/:orgSlug/campaigns", requireOrgRole(EDIT_ROLES), async (req, res) => {
  const parsed = CreateCampaignBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid campaign" });
    return;
  }
  const b = parsed.data;
  try {
    const [c] = await db
      .insert(campaignsTable)
      .values({
        organizationId: req.org!.id,
        slug: b.slug,
        name: b.name,
        kind: b.kind,
        description: b.description ?? "",
        isActive: b.isActive ?? true,
        startsAt: toDate(b.startsAt) ?? null,
        endsAt: toDate(b.endsAt) ?? null,
      })
      .returning();
    const all = await listSerializedCampaigns(req.org!.id, { includeInactive: true });
    res.status(201).json(all.find((x) => x.id === c!.id));
  } catch (err) {
    req.log.warn({ err }, "Campaign create failed");
    res.status(400).json({ error: "A campaign with that slug already exists" });
  }
});

router.patch(
  "/admin/orgs/:orgSlug/campaigns/:campaignId",
  requireOrgRole(EDIT_ROLES),
  async (req, res) => {
    const parsed = UpdateCampaignBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid campaign" });
      return;
    }
    const { startsAt, endsAt, ...rest } = parsed.data;
    const [c] = await db
      .update(campaignsTable)
      .set({ ...rest, startsAt: toDate(startsAt), endsAt: toDate(endsAt) })
      .where(
        and(
          eq(campaignsTable.id, Number(req.params.campaignId)),
          eq(campaignsTable.organizationId, req.org!.id),
        ),
      )
      .returning();
    if (!c) {
      res.status(404).json({ error: "Campaign not found" });
      return;
    }
    const all = await listSerializedCampaigns(req.org!.id, { includeInactive: true });
    res.json(all.find((x) => x.id === c.id));
  },
);

// ---------- Missions ----------
async function assertCampaign(orgId: number, campaignId: number) {
  const [c] = await db
    .select()
    .from(campaignsTable)
    .where(and(eq(campaignsTable.id, campaignId), eq(campaignsTable.organizationId, orgId)));
  return c ?? null;
}

router.get("/admin/orgs/:orgSlug/missions", requireOrgRole(ALL_ROLES), async (req, res) => {
  res.json(await listSerializedMissions(req.org!.id, { includeInactive: true }));
});

router.post("/admin/orgs/:orgSlug/missions", requireOrgRole(EDIT_ROLES), async (req, res) => {
  const parsed = CreateMissionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid mission" });
    return;
  }
  const b = parsed.data;
  if (!(await assertCampaign(req.org!.id, b.campaignId))) {
    res.status(400).json({ error: "Unknown campaign" });
    return;
  }
  try {
    const [m] = await db
      .insert(missionsTable)
      .values({
        organizationId: req.org!.id,
        campaignId: b.campaignId,
        slug: b.slug,
        title: b.title,
        summary: b.summary,
        description: b.description ?? "",
        icon: b.icon ?? "Heart",
        imageUrl: b.imageUrl ?? null,
        goalCents: b.goalCents,
        sortOrder: b.sortOrder ?? 100,
        isActive: b.isActive ?? true,
        isDemo: b.isDemo ?? false,
        impactStatements: b.impactStatements ?? [],
      })
      .returning();
    const all = await listSerializedMissions(req.org!.id, { includeInactive: true });
    res.status(201).json(all.find((x) => x.id === m!.id));
  } catch (err) {
    req.log.warn({ err }, "Mission create failed");
    res.status(400).json({ error: "A mission with that slug already exists" });
  }
});

router.patch(
  "/admin/orgs/:orgSlug/missions/:missionId",
  requireOrgRole(EDIT_ROLES),
  async (req, res) => {
    const parsed = UpdateMissionBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid mission" });
      return;
    }
    if (parsed.data.campaignId && !(await assertCampaign(req.org!.id, parsed.data.campaignId))) {
      res.status(400).json({ error: "Unknown campaign" });
      return;
    }
    const [m] = await db
      .update(missionsTable)
      .set(parsed.data)
      .where(
        and(
          eq(missionsTable.id, Number(req.params.missionId)),
          eq(missionsTable.organizationId, req.org!.id),
        ),
      )
      .returning();
    if (!m) {
      res.status(404).json({ error: "Mission not found" });
      return;
    }
    const all = await listSerializedMissions(req.org!.id, { includeInactive: true });
    res.json(all.find((x) => x.id === m.id));
  },
);

// ---------- Scene ----------
async function missionBelongs(orgId: number, missionId: number | null | undefined) {
  if (missionId == null) return true;
  const [m] = await db
    .select({ id: missionsTable.id })
    .from(missionsTable)
    .where(and(eq(missionsTable.id, missionId), eq(missionsTable.organizationId, orgId)));
  return !!m;
}

router.patch(
  "/admin/orgs/:orgSlug/scene/rooms/:roomId",
  requireOrgRole(EDIT_ROLES),
  async (req, res) => {
    const parsed = UpdateRoomBody.safeParse(req.body);
    if (!parsed.success || !(await missionBelongs(req.org!.id, parsed.data.missionId))) {
      res.status(400).json({ error: "Invalid room update" });
      return;
    }
    const [r] = await db
      .update(roomsTable)
      .set(parsed.data)
      .where(and(eq(roomsTable.id, Number(req.params.roomId)), eq(roomsTable.organizationId, req.org!.id)))
      .returning();
    if (!r) {
      res.status(404).json({ error: "Room not found" });
      return;
    }
    res.json(serializeRoom(r, await getMissionSlugMap(req.org!.id)));
  },
);

router.post("/admin/orgs/:orgSlug/scene/hotspots", requireOrgRole(EDIT_ROLES), async (req, res) => {
  const parsed = CreateHotspotBody.safeParse(req.body);
  if (!parsed.success || !(await missionBelongs(req.org!.id, parsed.data.missionId))) {
    res.status(400).json({ error: "Invalid hotspot" });
    return;
  }
  const b = parsed.data;
  const [h] = await db
    .insert(hotspotsTable)
    .values({
      organizationId: req.org!.id,
      label: b.label,
      description: b.description ?? "",
      position: b.position as [number, number, number],
      roomKey: b.roomKey ?? null,
      missionId: b.missionId ?? null,
      sortOrder: b.sortOrder ?? 100,
    })
    .returning();
  res.status(201).json(serializeHotspot(h!, await getMissionSlugMap(req.org!.id)));
});

router.patch(
  "/admin/orgs/:orgSlug/scene/hotspots/:hotspotId",
  requireOrgRole(EDIT_ROLES),
  async (req, res) => {
    const parsed = UpdateHotspotBody.safeParse(req.body);
    if (!parsed.success || !(await missionBelongs(req.org!.id, parsed.data.missionId))) {
      res.status(400).json({ error: "Invalid hotspot" });
      return;
    }
    const { position, ...rest } = parsed.data;
    const [h] = await db
      .update(hotspotsTable)
      .set({ ...rest, ...(position ? { position: position as [number, number, number] } : {}) })
      .where(
        and(eq(hotspotsTable.id, Number(req.params.hotspotId)), eq(hotspotsTable.organizationId, req.org!.id)),
      )
      .returning();
    if (!h) {
      res.status(404).json({ error: "Hotspot not found" });
      return;
    }
    res.json(serializeHotspot(h, await getMissionSlugMap(req.org!.id)));
  },
);

router.delete(
  "/admin/orgs/:orgSlug/scene/hotspots/:hotspotId",
  requireOrgRole(EDIT_ROLES),
  async (req, res) => {
    await db
      .delete(hotspotsTable)
      .where(
        and(eq(hotspotsTable.id, Number(req.params.hotspotId)), eq(hotspotsTable.organizationId, req.org!.id)),
      );
    res.status(204).end();
  },
);

// ---------- Donations ----------
function donationFilters(req: Request, orgId: number): SQL | undefined {
  const q = AdminListDonationsQueryParams.safeParse(req.query);
  const conds: SQL[] = [eq(donationsTable.organizationId, orgId)];
  if (q.success) {
    if (q.data.status) conds.push(eq(donationsTable.status, q.data.status));
    if (q.data.missionId) conds.push(eq(donationsTable.missionId, q.data.missionId));
    if (q.data.frequency) conds.push(eq(donationsTable.frequency, q.data.frequency));
    if (q.data.search?.trim()) {
      const term = `%${q.data.search.trim()}%`;
      conds.push(
        or(
          ilike(donationsTable.donorName, term),
          ilike(donationsTable.donorEmail, term),
          ilike(donationsTable.id, term),
        )!,
      );
    }
  }
  return and(...conds);
}

async function missionTitles(orgId: number) {
  const rows = await db
    .select({ id: missionsTable.id, title: missionsTable.title })
    .from(missionsTable)
    .where(eq(missionsTable.organizationId, orgId));
  return new Map(rows.map((r) => [r.id, r.title]));
}

function serializeAdminDonation(d: typeof donationsTable.$inferSelect, titles: Map<number, string>) {
  return {
    id: d.id,
    missionId: d.missionId,
    missionTitle: titles.get(d.missionId) ?? "",
    amountCents: d.amountCents,
    frequency: d.frequency,
    annualizedCents: annualized(d.amountCents, d.frequency),
    isAnonymous: d.isAnonymous,
    donorName: d.donorName,
    donorEmail: d.donorEmail,
    message: d.message,
    status: d.status,
    provider: d.provider,
    providerRef: d.providerRef,
    isSeed: d.isSeed,
    createdAt: d.createdAt.toISOString(),
    confirmedAt: d.confirmedAt?.toISOString() ?? null,
  };
}

router.get("/admin/orgs/:orgSlug/donations", requireOrgRole(EDIT_ROLES), async (req, res) => {
  const q = AdminListDonationsQueryParams.safeParse(req.query);
  const page = q.success && q.data.page ? q.data.page : 1;
  const pageSize = q.success && q.data.pageSize ? q.data.pageSize : 25;
  const where = donationFilters(req, req.org!.id);
  const [rows, [total], titles] = await Promise.all([
    db
      .select()
      .from(donationsTable)
      .where(where)
      .orderBy(desc(donationsTable.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ n: count() }).from(donationsTable).where(where),
    missionTitles(req.org!.id),
  ]);
  res.json({
    items: rows.map((d) => serializeAdminDonation(d, titles)),
    total: Number(total?.n ?? 0),
    page,
    pageSize,
  });
});

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Neutralize spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get(
  "/admin/orgs/:orgSlug/donations/export.csv",
  requireOrgRole(EDIT_ROLES),
  async (req, res) => {
    const [rows, titles] = await Promise.all([
      db
        .select()
        .from(donationsTable)
        .where(eq(donationsTable.organizationId, req.org!.id))
        .orderBy(desc(donationsTable.createdAt)),
      missionTitles(req.org!.id),
    ]);
    const header = [
      "donation_id", "created_at", "confirmed_at", "status", "mission", "amount_usd",
      "frequency", "annualized_commitment_usd", "anonymous", "donor_name", "donor_email",
      "message", "provider", "provider_ref", "demo_seed_record",
    ];
    const lines = [header.join(",")];
    for (const d of rows) {
      lines.push(
        [
          d.id, d.createdAt.toISOString(), d.confirmedAt?.toISOString() ?? "", d.status,
          titles.get(d.missionId) ?? "", (d.amountCents / 100).toFixed(2), d.frequency,
          (annualized(d.amountCents, d.frequency) / 100).toFixed(2), d.isAnonymous ? "yes" : "no",
          d.donorName, d.donorEmail, d.message, d.provider, d.providerRef, d.isSeed ? "yes" : "no",
        ].map(csvCell).join(","),
      );
    }
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${req.org!.slug}-donations-${date}.csv"`);
    res.send(lines.join("\n"));
  },
);

router.patch(
  "/admin/orgs/:orgSlug/donations/:donationId",
  requireOrgRole(MANAGE_ROLES),
  async (req, res) => {
    const parsed = UpdateDonationStatusBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid status" });
      return;
    }
    const status = parsed.data.status;
    const [d] = await db
      .update(donationsTable)
      .set({
        status,
        ...(status === "confirmed" ? { confirmedAt: sql`coalesce(${donationsTable.confirmedAt}, now())` } : {}),
      })
      .where(and(eq(donationsTable.id, String(req.params.donationId)), eq(donationsTable.organizationId, req.org!.id)))
      .returning();
    if (!d) {
      res.status(404).json({ error: "Donation not found" });
      return;
    }
    req.log.info({ donationId: d.id, status }, "Donation status changed by admin");
    res.json(serializeAdminDonation(d, await missionTitles(req.org!.id)));
  },
);

export default router;

