import { clerkClient, getAuth } from "@clerk/express";
import type { NextFunction, Request, Response } from "express";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import {
  db,
  membershipsTable,
  organizationsTable,
  type Membership,
  type Organization,
} from "@workspace/db";

export type Role = Membership["role"];

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
      userEmail?: string | null;
      org?: Organization;
      membership?: Membership;
    }
  }
}

const emailCache = new Map<string, { email: string | null; at: number }>();

export async function getUserEmail(userId: string): Promise<string | null> {
  const cached = emailCache.get(userId);
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.email;
  const user = await clerkClient.users.getUser(userId);
  const email =
    user.primaryEmailAddress?.emailAddress?.toLowerCase() ??
    user.emailAddresses[0]?.emailAddress?.toLowerCase() ??
    null;
  emailCache.set(userId, { email, at: Date.now() });
  return email;
}

export function getUserId(req: Request): string | null {
  const auth = getAuth(req);
  const claimUserId = auth?.sessionClaims?.userId;
  const userId =
    (typeof claimUserId === "string" ? claimUserId : null) || auth?.userId;
  return userId ?? null;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const userId = getUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  req.userId = userId;
  try {
    req.userEmail = await getUserEmail(userId);
  } catch (err) {
    req.log.warn({ err }, "Could not load Clerk user email");
    req.userEmail = null;
  }
  next();
}

/**
 * Finds the membership for the signed-in user in an organization. Invited
 * memberships (matched by email, no userId yet) are activated on first use.
 */
export async function findMembership(
  organizationId: number,
  userId: string,
  email: string | null | undefined,
): Promise<Membership | null> {
  const conds = [eq(membershipsTable.userId, userId)];
  if (email) {
    conds.push(
      and(eq(membershipsTable.email, email), isNull(membershipsTable.userId))!,
    );
  }
  const [row] = await db
    .select()
    .from(membershipsTable)
    .where(and(eq(membershipsTable.organizationId, organizationId), or(...conds)))
    .limit(1);
  if (!row) return null;
  if (!row.userId) {
    const [activated] = await db
      .update(membershipsTable)
      .set({ userId })
      .where(eq(membershipsTable.id, row.id))
      .returning();
    return activated ?? row;
  }
  return row;
}

export async function loadOrg(slug: string): Promise<Organization | null> {
  const [org] = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug))
    .limit(1);
  return org ?? null;
}

/** Requires requireAuth first. Loads :orgSlug and enforces one of the roles. */
export function requireOrgRole(roles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const slug = String(req.params.orgSlug ?? "");
    const org = await loadOrg(slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    const membership = await findMembership(org.id, req.userId!, req.userEmail);
    if (!membership || !roles.includes(membership.role)) {
      res.status(403).json({ error: "You do not have access to this organization" });
      return;
    }
    req.org = org;
    req.membership = membership;
    next();
  };
}

export const ALL_ROLES: Role[] = ["owner", "admin", "editor", "presenter"];
export const EDIT_ROLES: Role[] = ["owner", "admin", "editor"];
export const MANAGE_ROLES: Role[] = ["owner", "admin"];
export const LIVE_ROLES: Role[] = ["owner", "admin", "presenter"];

/**
 * First-owner claim. Locks the organization row, then inserts an owner only if
 * the organization still has no members, so concurrent claims cannot both win.
 * Returns the new membership id, or null when the organization already has members.
 */
export async function claimOrganizationOwnership(
  organizationId: number,
  email: string,
  userId: string,
): Promise<number | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from organizations where id = ${organizationId} for update`);
    const [existing] = await tx
      .select({ id: membershipsTable.id })
      .from(membershipsTable)
      .where(eq(membershipsTable.organizationId, organizationId))
      .limit(1);
    if (existing) return null;
    const [created] = await tx
      .insert(membershipsTable)
      .values({ organizationId, email, userId, role: "owner" })
      .returning({ id: membershipsTable.id });
    return created?.id ?? null;
  });
}
