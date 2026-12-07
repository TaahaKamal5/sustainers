/**
 * Idempotent seed for the Islamic Association of Allen (IAA) demo organization.
 *
 * - Creates the organization, campaigns, missions, scene (floors, rooms,
 *   hotspots, tour) only when they do not already exist, so admin edits survive.
 * - Seeds confirmed demo donation rows (isSeed = true) whose sums equal each
 *   mission's demo "raised" figure. Raised totals are always derived from
 *   confirmed donation rows; nothing stores a raised number directly.
 *
 * Run: pnpm --filter @workspace/scripts run seed
 */
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  campaignsTable,
  db,
  donationsTable,
  floorsTable,
  hotspotsTable,
  liveStatesTable,
  missionsTable,
  organizationsTable,
  pool,
  roomsTable,
  tourStopsTable,
  type Vec3,
} from "@workspace/db";

const ORG_SLUG = "iaa";

const usd = (dollars: number) => Math.round(dollars * 100);

interface MissionSeed {
  slug: string;
  title: string;
  campaign: "operating" | "capital";
  icon: string;
  goal: number;
  raised: number;
  summary: string;
  description: string;
  impact: string[];
}

const MISSIONS: MissionSeed[] = [
  {
    slug: "water-for-wudu",
    title: "Water for Wudu",
    campaign: "operating",
    icon: "Droplets",
    goal: 50_000,
    raised: 32_500,
    summary: "Clean, warm water for every ablution before every prayer.",
    description:
      "Every prayer begins with wudu. This fund covers water and sewer service, water heating, plumbing repairs, and upkeep of the ablution stations that serve worshippers five times a day.",
    impact: [
      "$25 covers about a day of water for the wudu stations",
      "$100 helps maintain the water heaters through the winter",
      "$500 funds a full plumbing service visit",
    ],
  },
  {
    slug: "lighting-electricity",
    title: "Lighting and Electricity",
    campaign: "operating",
    icon: "Lightbulb",
    goal: 75_000,
    raised: 45_000,
    summary: "Keep the prayer hall, classrooms, and parking lot lit for every gathering.",
    description:
      "From Fajr in the dark of winter to late nights in Ramadan, the masjid is rarely unlit. This fund pays the electric bill and maintains interior fixtures, emergency lighting, and exterior parking lot lights.",
    impact: [
      "$50 keeps the prayer hall lit for a Jumu'ah",
      "$250 replaces aging fixtures with efficient LEDs",
      "$500 covers a week of electricity during Ramadan",
    ],
  },
  {
    slug: "heating-cooling",
    title: "Heating and Cooling",
    campaign: "operating",
    icon: "Thermometer",
    goal: 65_000,
    raised: 25_000,
    summary: "Comfortable air through Texas summers and winter nights.",
    description:
      "The rooftop units condition the prayer hall, gym, and classrooms. This fund covers energy, filters, seasonal service, and repairs so the community can pray and learn in comfort.",
    impact: [
      "$100 pays for a round of air filter replacements",
      "$250 funds seasonal servicing of one rooftop unit",
      "$500 helps cover a summer month of cooling",
    ],
  },
  {
    slug: "cleaning-facility-care",
    title: "Cleaning and Facility Care",
    campaign: "operating",
    icon: "Sparkles",
    goal: 40_000,
    raised: 18_000,
    summary: "A clean, welcoming house of Allah for every visitor.",
    description:
      "Cleaning supplies, janitorial service, restroom upkeep, and small repairs that keep the masjid welcoming for daily prayers, weekend school, and community events.",
    impact: [
      "$25 buys a week of cleaning supplies",
      "$100 funds a deep clean after a large event",
      "$250 covers a month of restroom supplies",
    ],
  },
  {
    slug: "carpet-maintenance",
    title: "Carpet Maintenance",
    campaign: "operating",
    icon: "Layers",
    goal: 30_000,
    raised: 12_000,
    summary: "Fresh, clean prayer carpet for every sajdah.",
    description:
      "The prayer hall carpet carries thousands of prostrations each week. This fund covers regular shampooing, spot repair, and saving toward eventual replacement.",
    impact: [
      "$50 helps shampoo one row of the prayer hall",
      "$250 funds spot repairs and stain treatment",
      "$500 goes toward a full professional deep clean",
    ],
  },
  {
    slug: "islamic-education",
    title: "Islamic Education and Classrooms",
    campaign: "operating",
    icon: "BookOpen",
    goal: 80_000,
    raised: 35_000,
    summary: "Classrooms where children and adults learn Qur'an and deen.",
    description:
      "Weekend school, Qur'an classes, and adult halaqas all need furnished, safe, well-supplied classrooms. This fund covers classroom upkeep, furniture, materials, and teaching supplies.",
    impact: [
      "$25 supplies a student's workbooks for a term",
      "$100 buys a set of Qur'an copies for a classroom",
      "$500 furnishes a classroom with new desks",
    ],
  },
  {
    slug: "parking-exterior",
    title: "Parking and Exterior Maintenance",
    campaign: "operating",
    icon: "Car",
    goal: 40_000,
    raised: 15_000,
    summary: "Safe parking, walkways, and grounds for every arrival.",
    description:
      "Lot striping and repairs, landscaping, irrigation, exterior lighting, and walkway safety, so the first steps toward the masjid are safe and dignified.",
    impact: [
      "$50 funds a month of landscaping care",
      "$250 restripes a section of the lot",
      "$500 repairs cracked walkways near the entrance",
    ],
  },
  {
    slug: "general-operations",
    title: "General Operations",
    campaign: "operating",
    icon: "Building2",
    goal: 120_000,
    raised: 40_000,
    summary: "Insurance, security, and the everyday costs of keeping the doors open.",
    description:
      "Insurance, security systems, internet, administrative costs, and the many unseen expenses that keep the masjid open and serving the community every day of the year.",
    impact: [
      "$50 covers a day of building security",
      "$250 helps pay a month of internet and phones",
      "$500 goes toward annual property insurance",
    ],
  },
  {
    slug: "childrens-playground",
    title: "Children's Playground",
    campaign: "capital",
    icon: "Trees",
    goal: 200_000,
    raised: 70_000,
    summary: "A safe, shaded place for the masjid's children to play.",
    description:
      "A one-time capital project to build a shaded, fenced playground beside the masjid so families can stay for programs while children play safely. This is a separate capital campaign and is not part of the operating fund.",
    impact: [
      "$250 funds a section of safety surfacing",
      "$500 helps purchase shade structures",
      "Larger gifts can sponsor a play structure",
    ],
  },
];

interface RoomSeed {
  key: string;
  floor: "L1" | "L2";
  label: string;
  description: string;
  position: Vec3;
  size: Vec3;
  color: string;
  mission: string | null;
  provisional: boolean;
  openToBelow?: boolean;
}

// Meters. Origin at ground center of the building, +x east, +y up, +z south
// (toward the main entrance and parking). Footprint is 64 m x 44 m.
// L1: elevation 0, height 5. L2: elevation 5, height 4.5.
const L1Y = 2.5;
const L2Y = 7.25;
const ROOMS: RoomSeed[] = [
  {
    key: "prayer-hall",
    floor: "L1",
    label: "Main Prayer Hall",
    description:
      "The heart of the masjid, with the mihrab on the qibla wall. Rows of worshippers stand shoulder to shoulder here for daily prayers and Jumu'ah.",
    position: [-14, L1Y, -6],
    size: [32, 5, 28],
    color: "#c9b48a",
    mission: "carpet-maintenance",
    provisional: false,
  },
  {
    key: "side-room-l1",
    floor: "L1",
    label: "Multipurpose Side Room",
    description:
      "A flexible room beside the entrance used for overflow prayer, meetings, and community gatherings. Exact use is unconfirmed.",
    position: [-22, L1Y, 15],
    size: [16, 5, 12],
    color: "#d6c4a0",
    mission: "general-operations",
    provisional: true,
  },
  {
    key: "corridor-l1",
    floor: "L1",
    label: "Ground Floor Corridor",
    description: "The main circulation spine connecting the lobby, prayer hall, gym, and classrooms.",
    position: [0, L1Y, 10],
    size: [60, 5, 4],
    color: "#e2d6bc",
    mission: "cleaning-facility-care",
    provisional: true,
  },
  {
    key: "gym",
    floor: "L1",
    label: "Gym and Basketball Court",
    description:
      "A double-height gym used by youth programs, sports nights, and large community events. Heating and cooling here is one of the masjid's largest energy costs.",
    position: [17, L1Y, -6],
    size: [26, 5, 28],
    color: "#b9a37a",
    mission: "heating-cooling",
    provisional: false,
  },
  {
    key: "classrooms-l1",
    floor: "L1",
    label: "Ground Floor Classrooms",
    description: "A row of small rooms believed to serve weekend school and Qur'an classes. Layout is provisional.",
    position: [19, L1Y, 16],
    size: [22, 5, 8],
    color: "#d8c7a4",
    mission: "islamic-education",
    provisional: true,
  },
  {
    key: "wudu",
    floor: "L1",
    label: "Wudu and Restrooms",
    description:
      "Ablution stations and restrooms where worshippers prepare for prayer. Water service and water heating are funded through Water for Wudu.",
    position: [-10.5, L1Y, 16],
    size: [7, 5, 8],
    color: "#a9c2c9",
    mission: "water-for-wudu",
    provisional: true,
  },
  {
    key: "lobby",
    floor: "L1",
    label: "Main Lobby",
    description:
      "Through the blue-tiled entrance, the lobby welcomes visitors with shoe racks, notices, and the way into the prayer hall.",
    position: [0, L1Y, 17],
    size: [14, 5, 10],
    color: "#e6d7b5",
    mission: "general-operations",
    provisional: false,
  },
  {
    key: "hall-gallery",
    floor: "L2",
    label: "Prayer Hall (Open to Below)",
    description:
      "The prayer hall rises through both levels. Its high ceiling and lighting are among the largest electrical loads in the building.",
    position: [-14, L2Y, -6],
    size: [32, 4.5, 28],
    color: "#c9b48a",
    mission: "lighting-electricity",
    provisional: false,
    openToBelow: true,
  },
  {
    key: "gym-gallery",
    floor: "L2",
    label: "Gym (Open to Below)",
    description: "The upper volume of the double-height gym, served by rooftop heating and cooling units.",
    position: [17, L2Y, -6],
    size: [26, 4.5, 28],
    color: "#b9a37a",
    mission: "heating-cooling",
    provisional: false,
    openToBelow: true,
  },
  {
    key: "corridor-l2",
    floor: "L2",
    label: "Upper Corridor",
    description: "Upper-level circulation linking classrooms and side rooms. Layout is provisional.",
    position: [0, L2Y, 10],
    size: [60, 4.5, 4],
    color: "#e2d6bc",
    mission: "cleaning-facility-care",
    provisional: true,
  },
  {
    key: "upper-classrooms",
    floor: "L2",
    label: "Upper Classrooms",
    description: "Upper-level rooms possibly used for classes and halaqas. Use and layout are unconfirmed.",
    position: [-15, L2Y, 16],
    size: [30, 4.5, 8],
    color: "#d8c7a4",
    mission: "islamic-education",
    provisional: true,
  },
  {
    key: "facilities-l2",
    floor: "L2",
    label: "Upper Facilities",
    description: "Possible restrooms and storage on the upper level. Unconfirmed.",
    position: [4, L2Y, 16],
    size: [8, 4.5, 8],
    color: "#a9c2c9",
    mission: "cleaning-facility-care",
    provisional: true,
  },
  {
    key: "side-rooms-l2",
    floor: "L2",
    label: "Upper Side Rooms",
    description: "Possible offices, library, or study rooms. Use is unconfirmed.",
    position: [19, L2Y, 16],
    size: [22, 4.5, 8],
    color: "#d6c4a0",
    mission: "islamic-education",
    provisional: true,
  },
];

const HOTSPOTS: {
  label: string;
  description: string;
  position: Vec3;
  roomKey: string | null;
  mission: string | null;
}[] = [
  {
    label: "Mihrab",
    description: "The niche on the qibla wall marking the direction of prayer.",
    position: [-29, 2.5, -6],
    roomKey: "prayer-hall",
    mission: "carpet-maintenance",
  },
  {
    label: "Prayer hall lighting",
    description: "Chandeliers and fixtures that light every prayer, from Fajr to Isha.",
    position: [-14, 8.5, -6],
    roomKey: "hall-gallery",
    mission: "lighting-electricity",
  },
  {
    label: "Wudu stations",
    description: "Warm water for ablution, five times a day.",
    position: [-10.5, 1.2, 16],
    roomKey: "wudu",
    mission: "water-for-wudu",
  },
  {
    label: "Rooftop units",
    description: "Mechanical equipment that heats and cools the hall, gym, and classrooms.",
    position: [12, 10.8, -10],
    roomKey: null,
    mission: "heating-cooling",
  },
  {
    label: "Parking lot",
    description: "Lot lighting, striping, and walkways that welcome every arrival.",
    position: [0, 0.5, 38],
    roomKey: null,
    mission: "parking-exterior",
  },
  {
    label: "Future playground",
    description: "Proposed site of the Children's Playground capital project (location is illustrative).",
    position: [40, 0.5, 8],
    roomKey: null,
    mission: "childrens-playground",
  },
  {
    label: "Classrooms",
    description: "Where weekend school and Qur'an classes meet.",
    position: [19, 2.5, 16],
    roomKey: "classrooms-l1",
    mission: "islamic-education",
  },
];

const TOUR: {
  title: string;
  narration: string;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  mode: "exterior" | "interior";
  floorKey: string | null;
  roomKey: string | null;
  missionSlug: string | null;
}[] = [
  {
    title: "Welcome to the Islamic Association of Allen",
    narration:
      "Approach the masjid from the parking lot. Every light, every drop of water, and every cool breeze inside is sustained by this community.",
    cameraPosition: [0, 16, 78],
    cameraTarget: [0, 5, 0],
    mode: "exterior",
    floorKey: null,
    roomKey: null,
    missionSlug: "parking-exterior",
  },
  {
    title: "The blue entrance",
    narration: "The tiled entrance and half-round plaza open into the lobby, where every visit begins.",
    cameraPosition: [10, 6, 40],
    cameraTarget: [0, 4, 20],
    mode: "exterior",
    floorKey: null,
    roomKey: "lobby",
    missionSlug: "general-operations",
  },
  {
    title: "Wudu before prayer",
    narration: "Before standing for prayer, worshippers make wudu here. Water for Wudu keeps these stations running.",
    cameraPosition: [-4, 14, 30],
    cameraTarget: [-10.5, 1, 16],
    mode: "interior",
    floorKey: "L1",
    roomKey: "wudu",
    missionSlug: "water-for-wudu",
  },
  {
    title: "The main prayer hall",
    narration: "Rows face the mihrab on the qibla wall. Carpet care keeps every sajdah clean.",
    cameraPosition: [4, 22, 18],
    cameraTarget: [-14, 1, -6],
    mode: "interior",
    floorKey: "L1",
    roomKey: "prayer-hall",
    missionSlug: "carpet-maintenance",
  },
  {
    title: "Light from above",
    narration: "The hall rises through both levels. Lighting and electricity power every gathering, from Fajr to late Ramadan nights.",
    cameraPosition: [-14, 30, 26],
    cameraTarget: [-14, 6, -6],
    mode: "interior",
    floorKey: "L2",
    roomKey: "hall-gallery",
    missionSlug: "lighting-electricity",
  },
  {
    title: "The gym",
    narration: "Youth programs and community events fill the gym. Heating and cooling it is one of the largest monthly costs.",
    cameraPosition: [34, 22, 18],
    cameraTarget: [17, 2, -6],
    mode: "interior",
    floorKey: "L1",
    roomKey: "gym",
    missionSlug: "heating-cooling",
  },
  {
    title: "Classrooms",
    narration: "Children and adults learn Qur'an and deen here. Room layout on this level is still provisional.",
    cameraPosition: [26, 20, 36],
    cameraTarget: [19, 2, 16],
    mode: "interior",
    floorKey: "L1",
    roomKey: "classrooms-l1",
    missionSlug: "islamic-education",
  },
  {
    title: "A place for the children",
    narration: "Beside the masjid, a proposed playground: a separate capital project, distinct from the operating fund.",
    cameraPosition: [62, 18, 36],
    cameraTarget: [40, 0, 8],
    mode: "exterior",
    floorKey: null,
    roomKey: null,
    missionSlug: "childrens-playground",
  },
];

const FIRST_NAMES = [
  "Aisha", "Omar", "Fatima", "Yusuf", "Maryam", "Ibrahim", "Khadija", "Bilal",
  "Zainab", "Hamza", "Sumayyah", "Idris", "Hafsa", "Tariq", "Amina", "Salman",
  "Ruqayyah", "Imran", "Safiya", "Zayd", "Layla", "Musa", "Noor", "Harun",
];
const LAST_INITIALS = "ABCHKMNRSTZ";
const MESSAGES = [
  "For my parents, may Allah have mercy on them.",
  "Sadaqah jariyah for our family.",
  "May Allah accept from all of us.",
  "Ramadan Kareem to the IAA family.",
  null, null, null, null, null,
];

// Deterministic PRNG so the seed is reproducible.
function mulberry32(a: number) {
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function splitIntoGifts(totalCents: number, rand: () => number): number[] {
  // Gift sizes in cents: $25 to $5,000.
  const tiers = [2_500, 5_000, 10_000, 10_000, 25_000, 25_000, 50_000, 100_000, 250_000, 500_000];
  const gifts: number[] = [];
  let remaining = totalCents;
  while (remaining > 0) {
    const fitting = tiers.filter((t) => t <= remaining);
    if (fitting.length === 0) {
      gifts.push(remaining);
      break;
    }
    const pick = fitting[Math.floor(rand() * fitting.length)]!;
    gifts.push(pick);
    remaining -= pick;
  }
  return gifts;
}

async function main() {
  // ---------- Organization ----------
  let [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.slug, ORG_SLUG));
  if (!org) {
    [org] = await db
      .insert(organizationsTable)
      .values({
        slug: ORG_SLUG,
        name: "Islamic Association of Allen",
        shortName: "IAA",
        city: "Allen",
        state: "TX",
        tagline: "A home for worship, learning, and community in Allen, Texas.",
        description:
          "The Islamic Association of Allen serves Muslim families across Allen and North Texas with daily prayers, Jumu'ah, weekend school, youth programs, and community events. Its masjid stays open through the steady generosity of the community it serves.",
        address: "Allen, Texas",
        websiteUrl: null,
        isFeatured: true,
        isActive: true,
        isDemoData: true,
        demoDisclaimer:
          "Demo figures: goals, totals, and donor activity shown here are sample data for this preview and do not represent the Islamic Association of Allen's actual finances.",
        sceneName: "IAA Masjid",
        sceneDisclaimer:
          "This 3D model is an artistic approximation based on public photos and rough sketches. It is not a survey or architectural drawing. Interior rooms marked provisional are unconfirmed.",
        footprintWidth: 64,
        footprintDepth: 44,
      })
      .returning();
    console.log("Created organization", ORG_SLUG);
  }
  const orgId = org!.id;

  // ---------- Campaigns ----------
  const campaignIds: Record<"operating" | "capital", number> = { operating: 0, capital: 0 };
  for (const c of [
    {
      slug: "operating-fund",
      name: "Operating Fund",
      kind: "operating" as const,
      description:
        "The everyday costs of keeping the masjid open: water, power, climate, cleaning, classrooms, grounds, and operations.",
    },
    {
      slug: "childrens-playground",
      name: "Children's Playground",
      kind: "capital" as const,
      description: "A one-time capital project, tracked separately from the operating fund.",
    },
  ]) {
    await db
      .insert(campaignsTable)
      .values({ organizationId: orgId, ...c })
      .onConflictDoNothing();
    const [row] = await db
      .select()
      .from(campaignsTable)
      .where(and(eq(campaignsTable.organizationId, orgId), eq(campaignsTable.slug, c.slug)));
    campaignIds[c.kind] = row!.id;
  }

  // ---------- Missions ----------
  const missionIds: Record<string, number> = {};
  for (const [i, m] of MISSIONS.entries()) {
    await db
      .insert(missionsTable)
      .values({
        organizationId: orgId,
        campaignId: campaignIds[m.campaign],
        slug: m.slug,
        title: m.title,
        summary: m.summary,
        description: m.description,
        icon: m.icon,
        goalCents: usd(m.goal),
        sortOrder: (i + 1) * 10,
        isActive: true,
        isDemo: true,
        impactStatements: m.impact,
      })
      .onConflictDoNothing();
    const [row] = await db
      .select()
      .from(missionsTable)
      .where(and(eq(missionsTable.organizationId, orgId), eq(missionsTable.slug, m.slug)));
    missionIds[m.slug] = row!.id;
  }

  // ---------- Scene ----------
  await db
    .insert(floorsTable)
    .values([
      { organizationId: orgId, key: "L1", label: "Level 1", level: 1, elevation: 0, height: 5 },
      { organizationId: orgId, key: "L2", label: "Level 2", level: 2, elevation: 5, height: 4.5 },
    ])
    .onConflictDoNothing();

  for (const [i, r] of ROOMS.entries()) {
    await db
      .insert(roomsTable)
      .values({
        organizationId: orgId,
        key: r.key,
        floorKey: r.floor,
        label: r.label,
        description: r.description,
        isProvisional: r.provisional,
        openToBelow: r.openToBelow ?? false,
        position: r.position,
        size: r.size,
        color: r.color,
        missionId: r.mission ? missionIds[r.mission]! : null,
        sortOrder: (i + 1) * 10,
      })
      .onConflictDoNothing();
  }

  const [{ n: hotspotCount }] = (await db
    .select({ n: sql<number>`count(*)::int` })
    .from(hotspotsTable)
    .where(eq(hotspotsTable.organizationId, orgId))) as [{ n: number }];
  if (Number(hotspotCount) === 0) {
    await db.insert(hotspotsTable).values(
      HOTSPOTS.map((h, i) => ({
        organizationId: orgId,
        label: h.label,
        description: h.description,
        position: h.position,
        roomKey: h.roomKey,
        missionId: h.mission ? missionIds[h.mission]! : null,
        sortOrder: (i + 1) * 10,
      })),
    );
  }

  const [{ n: tourCount }] = (await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tourStopsTable)
    .where(eq(tourStopsTable.organizationId, orgId))) as [{ n: number }];
  if (Number(tourCount) === 0) {
    await db.insert(tourStopsTable).values(
      TOUR.map((t, i) => ({ organizationId: orgId, order: i, ...t })),
    );
  }

  await db.insert(liveStatesTable).values({ organizationId: orgId }).onConflictDoNothing();

  // ---------- Demo donations ----------
  const rand = mulberry32(20261207);
  const now = Date.now();
  let seededMissions = 0;
  for (const m of MISSIONS) {
    const missionId = missionIds[m.slug]!;
    const [{ n }] = (await db
      .select({ n: sql<number>`count(*)::int` })
      .from(donationsTable)
      .where(and(eq(donationsTable.missionId, missionId), eq(donationsTable.isSeed, true)))) as [
      { n: number },
    ];
    if (Number(n) > 0) continue;

    const gifts = splitIntoGifts(usd(m.raised), rand);
    const rows = gifts.map((amountCents) => {
      // Most gifts land within the last 90 days, weighted toward recent weeks.
      const daysAgo = Math.floor(Math.pow(rand(), 1.6) * 90);
      const created = new Date(now - daysAgo * 86_400_000 - Math.floor(rand() * 86_400_000));
      const anonymous = rand() < 0.22;
      const first = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)]!;
      const last = LAST_INITIALS[Math.floor(rand() * LAST_INITIALS.length)]!;
      const monthly = amountCents <= 25_000 && rand() < 0.35;
      return {
        id: randomUUID(),
        organizationId: orgId,
        missionId,
        amountCents,
        frequency: (monthly ? "monthly" : "one_time") as "monthly" | "one_time",
        isAnonymous: anonymous,
        donorName: `${first} ${last}.`,
        donorEmail: `${first.toLowerCase()}.${last.toLowerCase()}.${Math.floor(rand() * 900 + 100)}@example.org`,
        message: MESSAGES[Math.floor(rand() * MESSAGES.length)] ?? null,
        status: "confirmed" as const,
        provider: "demo",
        providerRef: `demo_seed_${randomUUID().slice(0, 10)}`,
        isSeed: true,
        createdAt: created,
        confirmedAt: created,
      };
    });
    await db.insert(donationsTable).values(rows);
    seededMissions++;
    console.log(`Seeded ${rows.length} demo donations for ${m.title}`);
  }

  // ---------- Verify ----------
  const totals = await db
    .select({
      slug: missionsTable.slug,
      raised: sql<number>`coalesce(sum(${donationsTable.amountCents}) filter (where ${donationsTable.status} = 'confirmed' and ${donationsTable.isSeed}), 0)::int`,
    })
    .from(missionsTable)
    .leftJoin(donationsTable, eq(donationsTable.missionId, missionsTable.id))
    .where(eq(missionsTable.organizationId, orgId))
    .groupBy(missionsTable.slug);
  for (const m of MISSIONS) {
    const t = totals.find((x) => x.slug === m.slug);
    if (Number(t?.raised ?? 0) !== usd(m.raised)) {
      throw new Error(`Seed total mismatch for ${m.slug}: ${t?.raised} != ${usd(m.raised)}`);
    }
  }
  console.log(`Seed complete (${seededMissions} missions received new demo donations). Totals verified.`);
}

main()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error(err);
    await pool.end();
    process.exit(1);
  });
