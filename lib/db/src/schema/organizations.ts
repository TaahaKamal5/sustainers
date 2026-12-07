import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const organizationsTable = pgTable("organizations", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  tagline: text("tagline").notNull().default(""),
  description: text("description").notNull().default(""),
  address: text("address").notNull().default(""),
  websiteUrl: text("website_url"),
  heroImageUrl: text("hero_image_url"),
  logoUrl: text("logo_url"),
  isFeatured: boolean("is_featured").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  isDemoData: boolean("is_demo_data").notNull().default(true),
  demoDisclaimer: text("demo_disclaimer").notNull().default(""),
  sceneName: text("scene_name").notNull().default(""),
  sceneDisclaimer: text("scene_disclaimer").notNull().default(""),
  sceneModelUrl: text("scene_model_url"),
  footprintWidth: real("footprint_width").notNull().default(60),
  footprintDepth: real("footprint_depth").notNull().default(40),
  sceneLayoutRevision: integer("scene_layout_revision").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Organization = typeof organizationsTable.$inferSelect;

export const membershipsTable = pgTable(
  "memberships",
  {
    id: serial("id").primaryKey(),
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    userId: text("user_id"),
    role: text("role", { enum: ["owner", "admin", "editor", "presenter"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("memberships_org_email_idx").on(t.organizationId, t.email)],
);

export type Membership = typeof membershipsTable.$inferSelect;

export const liveStatesTable = pgTable("live_states", {
  organizationId: integer("organization_id")
    .primaryKey()
    .references(() => organizationsTable.id, { onDelete: "cascade" }),
  mode: text("mode", {
    enum: ["overview", "mission", "goal", "thank_you", "tour", "message"],
  })
    .notNull()
    .default("overview"),
  missionSlug: text("mission_slug"),
  headline: text("headline"),
  message: text("message"),
  showDonorFeed: boolean("show_donor_feed").notNull().default(true),
  showQrCode: boolean("show_qr_code").notNull().default(true),
  tourStopIndex: integer("tour_stop_index"),
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LiveStateRow = typeof liveStatesTable.$inferSelect;
