import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import {
  db,
  donationsTable,
  missionsTable,
  organizationsTable,
  type Donation,
} from "@workspace/db";
import { ConfirmDonationBody, CreateDonationBody } from "@workspace/api-zod";
import { loadOrg } from "../lib/auth";
import { annualized } from "../lib/fundraising";

const router: IRouter = Router();

async function toReceipt(d: Donation) {
  const [row] = await db
    .select({ m: missionsTable, o: organizationsTable })
    .from(missionsTable)
    .innerJoin(organizationsTable, eq(missionsTable.organizationId, organizationsTable.id))
    .where(eq(missionsTable.id, d.missionId))
    .limit(1);
  return {
    id: d.id,
    organizationSlug: row?.o.slug ?? "",
    missionId: d.missionId,
    missionSlug: row?.m.slug ?? "",
    missionTitle: row?.m.title ?? "",
    amountCents: d.amountCents,
    frequency: d.frequency,
    annualizedCents: annualized(d.amountCents, d.frequency),
    isAnonymous: d.isAnonymous,
    donorName: d.isAnonymous ? null : d.donorName,
    message: d.message,
    status: d.status,
    provider: d.provider,
    isDemo: d.provider === "demo",
    createdAt: d.createdAt.toISOString(),
    confirmedAt: d.confirmedAt?.toISOString() ?? null,
  };
}

router.post("/orgs/:orgSlug/donations", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  const parsed = CreateDonationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid donation details" });
    return;
  }
  const body = parsed.data;
  const [mission] = await db
    .select()
    .from(missionsTable)
    .where(
      and(
        eq(missionsTable.id, body.missionId),
        eq(missionsTable.organizationId, org.id),
        eq(missionsTable.isActive, true),
      ),
    )
    .limit(1);
  if (!mission) {
    res.status(400).json({ error: "That mission is not accepting donations" });
    return;
  }
  const donorName = body.donorName?.trim() || null;
  const donorEmail = body.donorEmail?.trim().toLowerCase() || null;
  if (!body.isAnonymous && !donorName) {
    res.status(400).json({ error: "Please share your name or give anonymously" });
    return;
  }
  const [created] = await db
    .insert(donationsTable)
    .values({
      id: randomUUID(),
      organizationId: org.id,
      missionId: mission.id,
      amountCents: body.amountCents,
      frequency: body.frequency,
      isAnonymous: body.isAnonymous,
      donorName,
      donorEmail,
      message: body.message?.trim() || null,
      status: "pending",
      provider: "demo",
      providerRef: `demo_cs_${randomUUID().slice(0, 12)}`,
    })
    .returning();
  req.log.info({ donationId: created!.id }, "Demo donation created");
  res.status(201).json(await toReceipt(created!));
});

router.get("/donations/:donationId", async (req, res) => {
  const [d] = await db
    .select()
    .from(donationsTable)
    .where(eq(donationsTable.id, req.params.donationId))
    .limit(1);
  if (!d) {
    res.status(404).json({ error: "Donation not found" });
    return;
  }
  res.json(await toReceipt(d));
});

router.post("/donations/:donationId/confirm", async (req, res) => {
  const parsed = ConfirmDonationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid checkout outcome" });
    return;
  }
  const [d] = await db
    .select()
    .from(donationsTable)
    .where(eq(donationsTable.id, req.params.donationId))
    .limit(1);
  if (!d) {
    res.status(404).json({ error: "Donation not found" });
    return;
  }
  // Pending and failed (retry) donations can go through demo checkout.
  if (d.status !== "pending" && d.status !== "failed") {
    res.status(409).json({ error: `Donation is already ${d.status}` });
    return;
  }
  const succeed = parsed.data.outcome === "succeed";
  const [updated] = await db
    .update(donationsTable)
    .set(
      succeed
        ? { status: "confirmed", confirmedAt: new Date() }
        : { status: "failed" },
    )
    .where(eq(donationsTable.id, d.id))
    .returning();
  res.json(await toReceipt(updated!));
});

export default router;
