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
import { and, eq, notInArray, sql } from "drizzle-orm";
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
const SCENE_LAYOUT_REVISION = 4;

const usd = (dollars: number) => Math.round(dollars * 100);

interface MissionSeed {
  slug: string;
  title: string;
  campaign: "operating" | "capital";
  campaignSlug?: string;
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
    title: "Water",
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
    title: "Electricity",
    campaign: "operating",
    icon: "Lightbulb",
    goal: 75_000,
    raised: 45_000,
    summary: "Power the main prayer hall and daily programs.",
    description:
      "This estimated annual budget covers electricity for lighting, fans, and equipment used throughout the masjid.",
    impact: [
      "$50 keeps the prayer hall lit for a Jumu'ah",
      "$250 replaces aging fixtures with efficient LEDs",
      "$500 covers a week of electricity during Ramadan",
    ],
  },
  {
    slug: "heating-cooling",
    title: "Heating",
    campaign: "operating",
    icon: "Thermometer",
    goal: 32_500,
    raised: 12_500,
    summary: "Keep the main prayer hall warm through winter prayers.",
    description:
      "This estimated annual budget covers heating energy, seasonal service, and repairs for the main prayer hall.",
    impact: [
      "$100/month covers 3.69% of this annual estimate",
      "$250 helps maintain the hall's heating system",
      "$500 supports seasonal service and repairs",
    ],
  },
  {
    slug: "cooling-main-hall",
    title: "Cooling",
    campaign: "operating",
    icon: "Snowflake",
    goal: 32_500,
    raised: 12_500,
    summary: "Keep the main prayer hall comfortable through Texas summers.",
    description:
      "This estimated annual budget covers cooling energy, filters, seasonal service, and repairs for the main prayer hall.",
    impact: [
      "$100/month covers 3.69% of this annual estimate",
      "$250 helps maintain the hall's cooling system",
      "$500 supports seasonal service and repairs",
    ],
  },
  {
    slug: "cleaning-facility-care",
    title: "Maintenance",
    campaign: "operating",
    icon: "Wrench",
    goal: 40_000,
    raised: 18_000,
    summary: "Keep shared masjid spaces clean, welcoming, and in good repair.",
    description:
      "This estimated annual budget supports cleaning, supplies, and routine upkeep so shared masjid spaces stay welcoming for daily prayers and community events.",
    impact: [
      "$25 buys a week of cleaning supplies",
      "$100 funds a deep clean after a large event",
      "$250 covers a month of restroom supplies",
    ],
  },
  {
    slug: "security-lobby",
    title: "Security",
    campaign: "operating",
    icon: "ShieldCheck",
    goal: 30_000,
    raised: 10_000,
    summary: "Support the lobby security systems and visitor safety.",
    description:
      "This estimated annual budget supports lobby security systems and the measures that help keep worshippers and visitors safe.",
    impact: [
      "$100/month covers 4% of this annual estimate",
      "$250 supports security system upkeep",
      "$500 helps maintain safe entry systems",
    ],
  },
  {
    slug: "parking-exterior",
    title: "Landscaping",
    campaign: "operating",
    icon: "Trees",
    goal: 40_000,
    raised: 15_000,
    summary: "Maintain the landscaping and grounds at the masjid's front entrance.",
    description:
      "This estimated annual budget supports front landscaping, irrigation, and care for the grounds that welcome visitors to the masjid.",
    impact: [
      "$50 funds a month of landscaping care",
      "$250 supports seasonal planting and upkeep",
      "$500 helps maintain the grounds near the entrance",
    ],
  },
  {
    slug: "technology-office",
    title: "Technology",
    campaign: "operating",
    icon: "Monitor",
    goal: 30_000,
    raised: 10_000,
    summary: "Keep the office connected and the masjid's technology working.",
    description:
      "This estimated annual budget supports office internet, communications, software, and the technology used to coordinate masjid services.",
    impact: [
      "$100/month covers 4% of this annual estimate",
      "$250 supports office connectivity",
      "$500 helps maintain the masjid's technology",
    ],
  },
  {
    slug: "general-operations",
    title: "General Operations",
    campaign: "operating",
    campaignSlug: "general-operations",
    icon: "Building2",
    goal: 30_000,
    raised: 10_000,
    summary: "Support the shared needs that keep the masjid running every day.",
    description:
      "This annual budget supports the shared needs of the masjid. Gifts given at the main entrance help sustain the spaces and services used by the whole community.",
    impact: [
      "$100/month covers 4% of this annual estimate",
      "$250 supports a shared masjid need",
      "$500 helps keep everyday services available",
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

const LEGACY_MISSION_TITLES: Record<string, string> = {
  "water-for-wudu": "Water for Wudu",
  "lighting-electricity": "Lighting and Electricity",
  "heating-cooling": "Heating and Cooling",
  "cleaning-facility-care": "Cleaning and Facility Care",
  "parking-exterior": "Parking and Exterior Maintenance",
  "general-operations": "General Operations",
};

const PREVIOUS_MISSION_TITLES: Record<string, string> = {
  "water-for-wudu": "Water (Wudu)",
  "lighting-electricity": "Electricity",
  "heating-cooling": "Heating (Main Hall)",
  "cooling-main-hall": "Cooling (Main Hall)",
  "cleaning-facility-care": "Cleaning",
  "security-lobby": "Security (Lobby)",
  "parking-exterior": "Landscaping (Front)",
  "technology-office": "Technology (Office)",
  "general-operations": "General Fund (Door of the Masjid)",
};

const PREVIOUS_MISSION_TITLE_ALIASES: Record<string, string[]> = {
  "cleaning-facility-care": ["Cleaning (Lobby)"],
};

const MISSION_SORT_ORDER: Record<string, number> = {
  "general-operations": 10,
  "lighting-electricity": 20,
  "heating-cooling": 30,
  "cooling-main-hall": 31,
  "water-for-wudu": 40,
  "cleaning-facility-care": 50,
  "security-lobby": 60,
  "technology-office": 70,
  "parking-exterior": 100,
  "childrens-playground": 110,
};

const DISABLED_MISSION_SLUGS = ["personal-office"];

const RETIRED_MISSIONS = [
  { slug: "carpet-maintenance", title: "Carpet Maintenance" },
  { slug: "islamic-education", title: "Islamic Education and Classrooms" },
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

// The supplied diagrams have no scale. Map their drawn extents to a 64 m
// footprint: these are relative layout proportions, not surveyed dimensions.
// World +x is east/right on the plan, +y is up, and +z is south/down.
// L1: elevation 0, height 5. L2: elevation 5, height 4.5.
const L1Y = 2.5;
const L2Y = 7.25;
const planRect = (x1: number, z1: number, x2: number, z2: number, floor: "L1" | "L2") => {
  const l1 = floor === "L1";
  const cx = l1 ? 508.5 : 535;
  const cz = l1 ? 524 : 478;
  const sx = l1 ? 869 : 818;
  const sz = l1 ? 858 : 934;
  return {
    position: [((x1 + x2) / 2 - cx) * 64 / sx, l1 ? L1Y : L2Y, ((z1 + z2) / 2 - cz) * 64 / sz] as Vec3,
    size: [(x2 - x1) * 64 / sx, l1 ? 5 : 4.5, (z2 - z1) * 64 / sz] as Vec3,
  };
};
const ROOMS: RoomSeed[] = [
  {
    key: "prayer-hall",
    floor: "L1",
    label: "Main Prayer Hall",
    description:
      "The heart of the masjid, with the mihrab on the qibla wall. Rows of worshippers stand shoulder to shoulder here for daily prayers and Jumu'ah.",
    ...planRect(336, 95, 650, 296, "L1"),
    color: "#c9b48a",
    mission: "lighting-electricity",
    provisional: false,
  },
  {
    key: "side-room-l1",
    floor: "L1",
    label: "West Annex",
    description: "An annex directly beside the main prayer hall, as shown on the supplied ground-floor plan.",
    ...planRect(219, 171, 336, 296, "L1"),
    color: "#d6c4a0",
    mission: "general-operations",
    provisional: false,
  },
  {
    key: "corridor-l1",
    floor: "L1",
    label: "Foyer",
    description: "The central foyer connecting the main prayer hall, gym, and both lobby areas.",
    ...planRect(336, 296, 650, 403, "L1"),
    color: "#e2d6bc",
    mission: "cleaning-facility-care",
    provisional: false,
  },
  {
    key: "gym",
    floor: "L1",
    label: "Gym and Basketball Court",
    description:
      "A double-height gym used by youth programs, sports nights, and large community events. Electricity powers its lighting and equipment.",
    ...planRect(336, 403, 650, 953, "L1"),
    color: "#b9a37a",
    mission: "lighting-electricity",
    provisional: false,
  },
  {
    key: "clinic-l1",
    floor: "L1",
    label: "Clinic",
    description: "Clinic shown in the southeast corner; its angled boundary is represented with an approximate room volume.",
    ...planRect(650, 646, 943, 904, "L1"),
    color: "#cbb1ce",
    mission: null,
    provisional: true,
  },
  {
    key: "wudu",
    floor: "L1",
    label: "Bath / Wudu",
    description: "Bath and wudu facilities shown beside the ground-floor hallway.",
    ...planRect(650, 468, 758, 576, "L1"),
    color: "#a9c2c9",
    mission: "water-for-wudu",
    provisional: false,
  },
  {
    key: "lobby",
    floor: "L1",
    label: "Men's Lobby",
    description: "Men's lobby shown beside the main entrance on the ground-floor plan.",
    ...planRect(650, 256, 846, 469, "L1"),
    color: "#e6d7b5",
    mission: "security-lobby",
    provisional: false,
  },
  {
    key: "hall-gallery",
    floor: "L2",
    label: "Prayer Hall (Open to Below)",
    description: "The supplied upper-floor plan labels this area open to below as assumed; that detail remains unconfirmed.",
    ...planRect(340, 86, 651, 198, "L2"),
    color: "#c9b48a",
    mission: "heating-cooling",
    provisional: true,
    openToBelow: true,
  },
  {
    key: "gym-gallery",
    floor: "L2",
    label: "Gym (Open to Below)",
    description: "The upper-floor plan shows the gym open to the level below.",
    ...planRect(340, 394, 651, 944, "L2"),
    color: "#b9a37a",
    mission: "lighting-electricity",
    provisional: false,
    openToBelow: true,
  },
  {
    key: "corridor-l2",
    floor: "L2",
    label: "Upper Hallway",
    description: "Hallway directly between the sisters' prayer area, gym, and upper lobby.",
    ...planRect(340, 333, 651, 394, "L2"),
    color: "#e2d6bc",
    mission: "cleaning-facility-care",
    provisional: false,
  },
  {
    key: "upper-classrooms",
    floor: "L2",
    label: "Classrooms",
    description: "Classrooms shown on the upper-floor plan.",
    ...planRect(791, 443, 944, 594, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "facilities-l2",
    floor: "L2",
    label: "Adjacent Space",
    description: "Space beside the sisters' prayer area; its use is not identified in the plan.",
    ...planRect(651, 86, 751, 333, "L2"),
    color: "#d6c4a0",
    mission: null,
    provisional: true,
  },
  {
    key: "side-rooms-l2",
    floor: "L2",
    label: "Classroom Hallway",
    description: "Narrow hallway shown beside the upper classroom row.",
    ...planRect(731, 443, 791, 865, "L2"),
    color: "#d6c4a0",
    mission: "cleaning-facility-care",
    provisional: false,
  },
  {
    key: "annex-east-l1",
    floor: "L1",
    label: "East Annex",
    description: "An annex beside the main prayer hall, shown on the supplied ground-floor plan.",
    ...planRect(650, 95, 748, 256, "L1"),
    color: "#d6c4a0",
    mission: "general-operations",
    provisional: false,
  },
  {
    key: "north-service-l1",
    floor: "L1",
    label: "Unlabeled Service Room",
    description: "An enclosed room between the east annex and office; its use is not identified.",
    ...planRect(748, 95, 830, 256, "L1"),
    color: "#d6c4a0",
    mission: null,
    provisional: true,
  },
  {
    key: "north-office-l1",
    floor: "L1",
    label: "Office",
    description: "Office shown at the northeast end of the ground-floor plan.",
    ...planRect(830, 95, 943, 256, "L1"),
    color: "#d8c7a4",
    mission: "technology-office",
    provisional: false,
  },
  {
    key: "womens-lobby-l1",
    floor: "L1",
    label: "Women's Lobby",
    description: "Women's lobby shown on the west side of the ground-floor plan.",
    ...planRect(155, 297, 337, 469, "L1"),
    color: "#e6d7b5",
    mission: "security-lobby",
    provisional: false,
  },
  {
    key: "womens-entrance-l1",
    floor: "L1",
    label: "Women's Entrance",
    description: "Separate entrance leading to the women's lobby. Its exterior is shown in the supplied photo.",
    ...planRect(74, 297, 155, 469, "L1"),
    color: "#d9c7a3",
    mission: "general-operations",
    provisional: false,
  },
  {
    key: "mens-entrance-l1",
    floor: "L1",
    label: "Men's Main Entrance",
    description: "Main entrance leading to the men's lobby.",
    ...planRect(846, 256, 943, 469, "L1"),
    color: "#d9c7a3",
    mission: "general-operations",
    provisional: false,
  },
  {
    key: "south-office-l1",
    floor: "L1",
    label: "Office",
    description: "Office shown beside the bath / wudu facilities.",
    ...planRect(841, 468, 943, 576, "L1"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "service-south-l1",
    floor: "L1",
    label: "Unlabeled Service Room",
    description: "A small enclosed room beside the bath / wudu facilities; its use is not identified.",
    ...planRect(758, 468, 841, 576, "L1"),
    color: "#e2d6bc",
    mission: null,
    provisional: true,
  },
  {
    key: "hallway-l1",
    floor: "L1",
    label: "Hallway",
    description: "Hallway connecting the service rooms and clinic area.",
    ...planRect(650, 576, 943, 646, "L1"),
    color: "#e2d6bc",
    mission: "cleaning-facility-care",
    provisional: false,
  },
  {
    key: "sisters-prayer-west-l2",
    floor: "L2",
    label: "Sisters' Prayer Area",
    description: "West extension of the sisters' prayer area shown on the upper-floor plan.",
    ...planRect(126, 168, 340, 333, "L2"),
    color: "#a9cdb9",
    mission: "lighting-electricity",
    provisional: false,
  },
  {
    key: "sisters-prayer-l2",
    floor: "L2",
    label: "Sisters' Prayer Area",
    description: "Main sisters' prayer area shown below the assumed open-to-below prayer hall.",
    ...planRect(340, 198, 651, 333, "L2"),
    color: "#a9cdb9",
    mission: "lighting-electricity",
    provisional: false,
  },
  {
    key: "unlabeled-room-l2",
    floor: "L2",
    label: "Unlabeled Upper Room",
    description: "Enclosed room shown on the upper-floor plan; its use is not identified.",
    ...planRect(751, 86, 832, 333, "L2"),
    color: "#e2d6bc",
    mission: null,
    provisional: true,
  },
  {
    key: "north-room-l2",
    floor: "L2",
    label: "Upper Room",
    description: "Room shown at the north end of the upper-floor plan; use is unspecified.",
    ...planRect(832, 86, 944, 209, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "east-room-l2",
    floor: "L2",
    label: "Upper Room",
    description: "Room shown on the east side of the upper-floor plan; use is unspecified.",
    ...planRect(832, 209, 944, 333, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "lobby-l2",
    floor: "L2",
    label: "Upper Lobby",
    description: "Lobby shown on the upper-floor plan.",
    ...planRect(651, 333, 944, 443, "L2"),
    color: "#e6d7b5",
    mission: "cleaning-facility-care",
    provisional: false,
  },
  {
    key: "classroom-west-1-l2",
    floor: "L2",
    label: "Classroom",
    description: "Classroom shown on the upper-floor plan.",
    ...planRect(651, 443, 731, 549, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "classroom-west-2-l2",
    floor: "L2",
    label: "Classroom",
    description: "Classroom shown on the upper-floor plan.",
    ...planRect(651, 549, 731, 655, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "classroom-west-3-l2",
    floor: "L2",
    label: "Classroom",
    description: "Classroom shown on the upper-floor plan.",
    ...planRect(651, 655, 731, 759, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "classroom-west-4-l2",
    floor: "L2",
    label: "Classroom",
    description: "Classroom shown on the upper-floor plan.",
    ...planRect(651, 759, 731, 865, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: false,
  },
  {
    key: "classroom-east-2-l2",
    floor: "L2",
    label: "Classroom",
    description: "Classroom shown in the east classroom wing.",
    ...planRect(791, 594, 944, 735, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: true,
  },
  {
    key: "classroom-east-3-l2",
    floor: "L2",
    label: "Classroom",
    description: "Classroom area narrows along the angled boundary; this rectangular volume is approximate.",
    ...planRect(791, 735, 944, 800, "L2"),
    color: "#d8c7a4",
    mission: null,
    provisional: true,
  },
  {
    key: "classroom-east-4-l2",
    floor: "L2",
    label: "Classroom",
    description: "Classroom area at the bottom of the angled east wing; this rectangular volume is approximate.",
    ...planRect(791, 800, 884, 865, "L2"),
    color: "#d8c7a4",
    mission: null,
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
    position: [-1, 3, -29],
    roomKey: "prayer-hall",
    mission: "heating-cooling",
  },
  {
    label: "Prayer hall lighting",
    description: "Chandeliers and fixtures that light every prayer, from Fajr to Isha.",
    position: [-3, 8, -22],
    roomKey: "hall-gallery",
    mission: "lighting-electricity",
  },
  {
    label: "Wudu stations",
    description: "Warm water for ablution, five times a day.",
    position: [14, 3, 0],
    roomKey: "wudu",
    mission: "water-for-wudu",
  },
  {
    label: "Main hall heating",
    description: "Heating systems that keep the main prayer hall comfortable through winter prayers.",
    position: [12, 10.8, -8],
    roomKey: null,
    mission: "heating-cooling",
  },
  {
    label: "Main hall cooling",
    description: "Cooling systems that keep the main prayer hall comfortable through Texas summers.",
    position: [14, 10.8, -8],
    roomKey: null,
    mission: "cooling-main-hall",
  },
  {
    label: "Front landscaping",
    description: "Landscaping, irrigation, and grounds care at the masjid's front entrance.",
    position: [0, 0.5, 38],
    roomKey: null,
    mission: "parking-exterior",
  },
  {
    label: "Women's entrance",
    description: "The separate entrance shown beside the women's lobby.",
    position: [-33, 2, -10],
    roomKey: "womens-entrance-l1",
    mission: "general-operations",
  },
  {
    label: "Men's main entrance",
    description: "The main east-side entrance leads directly to the men's lobby.",
    position: [33, 2, -12],
    roomKey: "mens-entrance-l1",
    mission: "general-operations",
  },
  {
    label: "Sisters' prayer area",
    description: "The sisters' prayer area shown on the upper-floor plan.",
    position: [-4, 8, -12],
    roomKey: "sisters-prayer-l2",
    mission: "lighting-electricity",
  },
  {
    label: "Classrooms",
    description: "Where weekend school and Qur'an classes meet.",
    position: [22, 8, 4],
    roomKey: "upper-classrooms",
    mission: null,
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
    narration: "The blue-tiled front entrance leads into the men's lobby.",
    cameraPosition: [0, 14, 54],
    cameraTarget: [0, 3, 32],
    mode: "exterior",
    floorKey: null,
    roomKey: "lobby",
    missionSlug: "general-operations",
  },
  {
    title: "The sisters' entrance",
    narration: "A separate rear-facing entrance leads to the sisters' lobby, beside the minaret.",
    cameraPosition: [22, 26, -116],
    cameraTarget: [10, 4, -40],
    mode: "exterior",
    floorKey: null,
    roomKey: "womens-entrance-l1",
    missionSlug: "general-operations",
  },
  {
    title: "Wudu before prayer",
    narration: "Before standing for prayer, worshippers make wudu here. Water for Wudu keeps these stations running.",
    cameraPosition: [-4, 14, 30],
    cameraTarget: [14, 2.5, 0],
    mode: "interior",
    floorKey: "L1",
    roomKey: "wudu",
    missionSlug: "water-for-wudu",
  },
  {
    title: "The main prayer hall",
    narration: "Rows face the mihrab on the qibla wall. Heating keeps the main hall comfortable through winter prayers.",
    cameraPosition: [10, 22, -2],
    cameraTarget: [-1, 2.5, -24],
    mode: "interior",
    floorKey: "L1",
    roomKey: "prayer-hall",
    missionSlug: "heating-cooling",
  },
  {
    title: "Light from above",
    narration: "The hall rises through both levels. Lighting and electricity power every gathering, from Fajr to late Ramadan nights.",
    cameraPosition: [8, 30, -1],
    cameraTarget: [-3, 7.25, -23],
    mode: "interior",
    floorKey: "L2",
    roomKey: "hall-gallery",
    missionSlug: "lighting-electricity",
  },
  {
    title: "Sisters' prayer area",
    narration: "The upper-floor plan includes a separate sisters' prayer area beside the main prayer hall.",
    cameraPosition: [-19, 18, -1],
    cameraTarget: [-3, 7.25, -12],
    mode: "interior",
    floorKey: "L2",
    roomKey: "sisters-prayer-l2",
    missionSlug: "lighting-electricity",
  },
  {
    title: "The gym",
    narration: "Youth programs and community events fill the gym. Electricity keeps its lights and equipment running.",
    cameraPosition: [15, 22, 32],
    cameraTarget: [-1, 2.5, 12],
    mode: "interior",
    floorKey: "L1",
    roomKey: "gym",
    missionSlug: "lighting-electricity",
  },
  {
    title: "Classrooms",
    narration: "The upper-floor plan includes classroom space for community programs.",
    cameraPosition: [32, 18, 18],
    cameraTarget: [22, 7.25, 4],
    mode: "interior",
    floorKey: "L2",
    roomKey: "upper-classrooms",
    missionSlug: null,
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
          "Goals, totals, and donor activity shown here are sample figures for this preview and do not represent the Islamic Association of Allen's actual finances.",
        sceneName: "IAA Masjid",
        sceneDisclaimer:
          "The room layout follows the supplied IAA floor plans. The plans have no scale, so 3D dimensions are illustrative and not a survey. The upper prayer hall opening is marked assumed in the source plan.",
        footprintWidth: 64,
        footprintDepth: 64,
        sceneLayoutRevision: SCENE_LAYOUT_REVISION,
      })
      .returning();
    console.log("Created organization", ORG_SLUG);
  }
  const orgId = org!.id;
  const needsSceneUpgrade = org!.sceneLayoutRevision < SCENE_LAYOUT_REVISION;

  // ---------- Campaigns ----------
  const campaignIds: Record<string, number> = {};
  for (const c of [
    {
      slug: "operating-fund",
      name: "Operating Fund",
      kind: "operating" as const,
      description:
        "The everyday costs of keeping the masjid open: water, power, climate, cleaning, classrooms, grounds, and operations.",
    },
    {
      slug: "general-operations",
      name: "General Operations",
      kind: "operating" as const,
      description:
        "Flexible support for shared masjid needs that keep the building and community services running.",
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
    campaignIds[c.slug] = row!.id;
    if (c.slug === "operating-fund") campaignIds.operating = row!.id;
    if (c.slug === "childrens-playground") campaignIds.capital = row!.id;
  }

  // ---------- Missions ----------
  const missionIds: Record<string, number> = {};
  for (const [i, m] of MISSIONS.entries()) {
    const [existing] = await db
      .select()
      .from(missionsTable)
      .where(and(eq(missionsTable.organizationId, orgId), eq(missionsTable.slug, m.slug)));
    if (!existing) {
      await db.insert(missionsTable).values({
        organizationId: orgId,
        campaignId: campaignIds[m.campaignSlug ?? m.campaign]!,
        slug: m.slug,
        title: m.title,
        summary: m.summary,
        description: m.description,
        icon: m.icon,
        goalCents: usd(m.goal),
        sortOrder: MISSION_SORT_ORDER[m.slug] ?? (i + 1) * 10,
        isActive: true,
        isDemo: true,
        impactStatements: m.impact,
      }).onConflictDoNothing();
    } else if ([
      m.title,
      LEGACY_MISSION_TITLES[m.slug],
      PREVIOUS_MISSION_TITLES[m.slug],
      ...(PREVIOUS_MISSION_TITLE_ALIASES[m.slug] ?? []),
    ].includes(existing.title)) {
      const sortOrder = MISSION_SORT_ORDER[m.slug] ?? (i + 1) * 10;
      const updateValues = existing.isDemo
        ? {
            title: m.title,
            summary: m.summary,
            description: m.description,
            icon: m.icon,
            goalCents: usd(m.goal),
            sortOrder,
            impactStatements: m.impact,
          }
        : { title: m.title, sortOrder };
      await db.update(missionsTable).set(updateValues).where(eq(missionsTable.id, existing.id));
    }
    const [row] = await db
      .select()
      .from(missionsTable)
      .where(and(eq(missionsTable.organizationId, orgId), eq(missionsTable.slug, m.slug)));
    missionIds[m.slug] = row!.id;
  }

  await db.update(missionsTable).set({
    campaignId: campaignIds["general-operations"]!,
  }).where(and(
    eq(missionsTable.organizationId, orgId),
    eq(missionsTable.slug, "general-operations"),
  ));

  for (const retired of RETIRED_MISSIONS) {
    await db.update(missionsTable).set({ isActive: false }).where(and(
      eq(missionsTable.organizationId, orgId),
      eq(missionsTable.slug, retired.slug),
      eq(missionsTable.title, retired.title),
      eq(missionsTable.isDemo, true),
    ));
  }
  for (const slug of DISABLED_MISSION_SLUGS) {
    await db.update(missionsTable).set({ isActive: false }).where(and(
      eq(missionsTable.organizationId, orgId),
      eq(missionsTable.slug, slug),
    ));
  }

  const allMissionRows = await db
    .select({ id: missionsTable.id, slug: missionsTable.slug })
    .from(missionsTable)
    .where(eq(missionsTable.organizationId, orgId));
  const allMissionIds = Object.fromEntries(allMissionRows.map((row) => [row.slug, row.id]));
  const roomMissionRemaps: { key: string; from: string; to: string | null }[] = [
    { key: "prayer-hall", from: "carpet-maintenance", to: "lighting-electricity" },
    { key: "prayer-hall", from: "heating-cooling", to: "lighting-electricity" },
    { key: "hall-gallery", from: "lighting-electricity", to: "heating-cooling" },
    { key: "side-room-l1", from: "general-operations", to: "general-operations" },
    { key: "corridor-l1", from: "general-operations", to: "cleaning-facility-care" },
    { key: "gym", from: "heating-cooling", to: "lighting-electricity" },
    { key: "lobby", from: "general-operations", to: "security-lobby" },
    { key: "upper-classrooms", from: "islamic-education", to: null },
    { key: "annex-east-l1", from: "general-operations", to: "general-operations" },
    { key: "north-office-l1", from: "general-operations", to: "technology-office" },
    { key: "womens-lobby-l1", from: "general-operations", to: "security-lobby" },
    { key: "south-office-l1", from: "personal-office", to: null },
    { key: "lobby-l2", from: "general-operations", to: "cleaning-facility-care" },
    { key: "gym-gallery", from: "heating-cooling", to: "lighting-electricity" },
    { key: "classroom-west-1-l2", from: "islamic-education", to: null },
    { key: "classroom-west-2-l2", from: "islamic-education", to: null },
    { key: "classroom-west-3-l2", from: "islamic-education", to: null },
    { key: "classroom-west-4-l2", from: "islamic-education", to: null },
    { key: "classroom-east-2-l2", from: "islamic-education", to: null },
    { key: "classroom-east-3-l2", from: "islamic-education", to: null },
    { key: "classroom-east-4-l2", from: "islamic-education", to: null },
  ];
  for (const remap of roomMissionRemaps) {
    const fromId = allMissionIds[remap.from];
    if (!fromId) continue;
    const toId = remap.to ? allMissionIds[remap.to] : null;
    if (remap.to && !toId) continue;
    await db.update(roomsTable).set({ missionId: toId ?? null }).where(and(
      eq(roomsTable.organizationId, orgId),
      eq(roomsTable.key, remap.key),
      eq(roomsTable.missionId, fromId),
    ));
  }
  for (const [from, to] of [["carpet-maintenance", "heating-cooling"], ["islamic-education", null]] as const) {
    await db.update(hotspotsTable).set({ missionId: to ? allMissionIds[to] ?? null : null }).where(and(
      eq(hotspotsTable.organizationId, orgId),
      eq(hotspotsTable.missionId, allMissionIds[from] ?? -1),
    ));
    await db.update(tourStopsTable).set({ missionSlug: to }).where(and(
      eq(tourStopsTable.organizationId, orgId),
      eq(tourStopsTable.missionSlug, from),
    ));
  }
  for (const retired of RETIRED_MISSIONS) {
    const retiredId = allMissionIds[retired.slug];
    if (retiredId) {
      await db.delete(donationsTable).where(and(
        eq(donationsTable.organizationId, orgId),
        eq(donationsTable.missionId, retiredId),
        eq(donationsTable.isSeed, true),
      ));
    }
  }
  const [oldRooftopHotspot] = await db.select().from(hotspotsTable).where(and(
    eq(hotspotsTable.organizationId, orgId),
    eq(hotspotsTable.label, "Rooftop units"),
  ));
  if (oldRooftopHotspot) {
    await db.update(hotspotsTable).set({
      label: "Main hall cooling",
      description: "Cooling systems that keep the main prayer hall comfortable through Texas summers.",
      missionId: missionIds["cooling-main-hall"]!,
    }).where(eq(hotspotsTable.id, oldRooftopHotspot.id));
  }
  await db.update(hotspotsTable).set({
    label: "Front landscaping",
    description: "Landscaping, irrigation, and grounds care at the masjid's front entrance.",
  }).where(and(
    eq(hotspotsTable.organizationId, orgId),
    eq(hotspotsTable.label, "Parking lot"),
  ));
  await db.delete(hotspotsTable).where(and(
    eq(hotspotsTable.organizationId, orgId),
    eq(hotspotsTable.label, "Future playground"),
  ));
  await db.delete(tourStopsTable).where(and(
    eq(tourStopsTable.organizationId, orgId),
    eq(tourStopsTable.title, "A place for the children"),
  ));
  await db.update(tourStopsTable).set({ missionSlug: "lighting-electricity" }).where(and(
    eq(tourStopsTable.organizationId, orgId),
    eq(tourStopsTable.roomKey, "gym"),
    eq(tourStopsTable.missionSlug, "heating-cooling"),
  ));
  const [heatingHotspot] = await db.select().from(hotspotsTable).where(and(
    eq(hotspotsTable.organizationId, orgId),
    eq(hotspotsTable.label, "Main hall heating"),
  ));
  if (!heatingHotspot) {
    await db.insert(hotspotsTable).values({
      organizationId: orgId,
      label: "Main hall heating",
      description: "Heating systems that keep the main prayer hall comfortable through winter prayers.",
      position: [12, 10.8, -8],
      roomKey: null,
      missionId: missionIds["heating-cooling"]!,
      sortOrder: 40,
    });
  }

  // ---------- Scene ----------
  if (needsSceneUpgrade) {
    // Apply the supplied plan as a one-time scene revision. Later seed runs
    // preserve administrator edits instead of resetting geometry again.
    await db.transaction(async (tx) => {
      await tx
        .insert(floorsTable)
        .values([
          { organizationId: orgId, key: "L1", label: "Level 1", level: 1, elevation: 0, height: 5 },
          { organizationId: orgId, key: "L2", label: "Level 2", level: 2, elevation: 5, height: 4.5 },
        ])
        .onConflictDoUpdate({
          target: [floorsTable.organizationId, floorsTable.key],
          set: { label: sql`excluded.label`, level: sql`excluded.level`, elevation: sql`excluded.elevation`, height: sql`excluded.height` },
        });

      for (const [i, r] of ROOMS.entries()) {
        await tx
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
          .onConflictDoUpdate({
            target: [roomsTable.organizationId, roomsTable.key],
            set: {
              floorKey: sql`excluded.floor_key`,
              label: sql`excluded.label`,
              description: sql`excluded.description`,
              isProvisional: sql`excluded.is_provisional`,
              openToBelow: sql`excluded.open_to_below`,
              position: sql`excluded.position`,
              size: sql`excluded.size`,
              color: sql`excluded.color`,
              missionId: sql`excluded.mission_id`,
              sortOrder: sql`excluded.sort_order`,
            },
          });
      }
      await tx
        .delete(roomsTable)
        .where(and(eq(roomsTable.organizationId, orgId), notInArray(roomsTable.key, ROOMS.map((r) => r.key))));

      await tx.delete(hotspotsTable).where(eq(hotspotsTable.organizationId, orgId));
      await tx.insert(hotspotsTable).values(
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
      await tx.delete(tourStopsTable).where(eq(tourStopsTable.organizationId, orgId));
      await tx.insert(tourStopsTable).values(
        TOUR.map((t, i) => ({ organizationId: orgId, order: i, ...t })),
      );
      await tx
        .update(organizationsTable)
        .set({
          sceneDisclaimer:
            "The room layout follows the supplied IAA floor plans. The plans have no scale, so 3D dimensions are illustrative and not a survey. The upper prayer hall opening is marked assumed in the source plan.",
          footprintWidth: 64,
          footprintDepth: 64,
          sceneLayoutRevision: SCENE_LAYOUT_REVISION,
        })
        .where(eq(organizationsTable.id, orgId));
    });
  }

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
    const [{ n, raised }] = (await db
      .select({
        n: sql<number>`count(*)::int`,
        raised: sql<number>`coalesce(sum(${donationsTable.amountCents}) filter (where ${donationsTable.status} = 'confirmed'), 0)::int`,
      })
      .from(donationsTable)
      .where(and(eq(donationsTable.missionId, missionId), eq(donationsTable.isSeed, true)))) as [
      { n: number; raised: number },
    ];
    if (Number(n) > 0 && Number(raised) !== usd(m.raised)) {
      await db.delete(donationsTable).where(and(
        eq(donationsTable.missionId, missionId),
        eq(donationsTable.isSeed, true),
      ));
    }
    if (Number(n) > 0 && Number(raised) === usd(m.raised)) continue;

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
