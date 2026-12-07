import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { organizationsTable } from "./organizations";
import { missionsTable } from "./campaigns";

/**
 * Every raised total in the app is derived from rows here with status = confirmed.
 * Amounts are integer cents. Annualized recurring values are computed for display
 * only and are never stored as money received.
 */
export const donationsTable = pgTable(
  "donations",
  {
    id: text("id").primaryKey(), // unguessable uuid, doubles as receipt token
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    missionId: integer("mission_id")
      .notNull()
      .references(() => missionsTable.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    frequency: text("frequency", { enum: ["one_time", "monthly"] }).notNull(),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    donorName: text("donor_name"),
    donorEmail: text("donor_email"),
    message: text("message"),
    status: text("status", {
      enum: ["pending", "confirmed", "failed", "refunded"],
    })
      .notNull()
      .default("pending"),
    provider: text("provider").notNull().default("demo"),
    providerRef: text("provider_ref"),
    isSeed: boolean("is_seed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  },
  (t) => [
    index("donations_org_status_idx").on(t.organizationId, t.status),
    index("donations_mission_idx").on(t.missionId),
  ],
);

export type Donation = typeof donationsTable.$inferSelect;
