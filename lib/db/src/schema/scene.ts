import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organizationsTable } from "./organizations";
import { missionsTable } from "./campaigns";

export type Vec3 = [number, number, number];

export const floorsTable = pgTable(
  "scene_floors",
  {
    id: serial("id").primaryKey(),
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    label: text("label").notNull(),
    level: integer("level").notNull(),
    elevation: real("elevation").notNull(),
    height: real("height").notNull(),
  },
  (t) => [uniqueIndex("floors_org_key_idx").on(t.organizationId, t.key)],
);

export const roomsTable = pgTable(
  "scene_rooms",
  {
    id: serial("id").primaryKey(),
    organizationId: integer("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    floorKey: text("floor_key").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    isProvisional: boolean("is_provisional").notNull().default(true),
    openToBelow: boolean("open_to_below").notNull().default(false),
    position: jsonb("position").$type<Vec3>().notNull(),
    size: jsonb("size").$type<Vec3>().notNull(),
    color: text("color").notNull().default("#d9c7a3"),
    missionId: integer("mission_id").references(() => missionsTable.id, {
      onDelete: "set null",
    }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("rooms_org_key_idx").on(t.organizationId, t.key)],
);

export const hotspotsTable = pgTable("scene_hotspots", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id")
    .notNull()
    .references(() => organizationsTable.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  description: text("description").notNull().default(""),
  position: jsonb("position").$type<Vec3>().notNull(),
  roomKey: text("room_key"),
  missionId: integer("mission_id").references(() => missionsTable.id, {
    onDelete: "set null",
  }),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const tourStopsTable = pgTable("scene_tour_stops", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id")
    .notNull()
    .references(() => organizationsTable.id, { onDelete: "cascade" }),
  order: integer("order").notNull(),
  title: text("title").notNull(),
  narration: text("narration").notNull(),
  cameraPosition: jsonb("camera_position").$type<Vec3>().notNull(),
  cameraTarget: jsonb("camera_target").$type<Vec3>().notNull(),
  mode: text("mode", { enum: ["exterior", "interior"] }).notNull(),
  floorKey: text("floor_key"),
  roomKey: text("room_key"),
  missionSlug: text("mission_slug"),
});
