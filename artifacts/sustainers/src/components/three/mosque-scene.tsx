import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Edges, OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { Hotspot, Room, Scene } from "@workspace/api-client-react";
import { assetUrl } from "@/lib/format";
import { GymInterior } from "./gym-interior";
import { PrayerHallInterior, PrayerRoomInterior } from "./prayer-hall-interior";

export type Vec3T = [number, number, number];
export type CameraGoal = { key: string; position: Vec3T; target: Vec3T; lift?: number; instant?: boolean };
export type ViewMode = "exterior" | "interior";

const STONE = "#d9c4a0";
const STONE_DARK = "#b89a6e";
const BAND = "#a7865a";
const TILE = "#2b5aa0";
const TILE_DEEP = "#1d3f78";
const GLASS = "#25334a";
const ROOF = "#ece6da";

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ---------------- camera ---------------- */
type Ctl = { target: THREE.Vector3; update: () => void; autoRotate: boolean };

function CameraRig({ goal, instant }: { goal: CameraGoal | null; instant: boolean }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Ctl | null;
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; ft: THREE.Vector3; tt: THREE.Vector3; t: number; lift: number } | null>(null);
  const goalRef = useRef(goal);
  goalRef.current = goal;
  const key = goal?.key;
  useEffect(() => {
    const g = goalRef.current;
    if (!g) return;
    const from = camera.position.clone();
    const to = new THREE.Vector3(...g.position);
    const ft = controls ? controls.target.clone() : new THREE.Vector3();
    anim.current = {
      from,
      to,
      ft,
      tt: new THREE.Vector3(...g.target),
      t: instant || g.instant ? 1 : 0,
      lift: g.lift ?? Math.min(18, from.distanceTo(to) * 0.18),
    };
  }, [key, controls, camera, instant]);
  useFrame((_, dt) => {
    const a = anim.current;
    if (!a) return;
    a.t = Math.min(1, a.t + dt / 2.4);
    const e = ease(a.t);
    camera.position.lerpVectors(a.from, a.to, e);
    camera.position.y += Math.sin(Math.PI * e) * a.lift;
    if (controls) {
      controls.target.lerpVectors(a.ft, a.tt, e);
      controls.update();
    } else camera.lookAt(a.tt);
    if (a.t >= 1) anim.current = null;
  });
  return null;
}

/* ---------------- fading helpers ---------------- */
function FadeGroup({ factor, children, lift = 0, hideAtZero = true }: { factor: number; children: ReactNode; lift?: number; hideAtZero?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const cur = useRef(factor);
  useLayoutEffect(() => {
    ref.current?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && m.userData.base === undefined) {
        m.userData.base = m.opacity;
        m.transparent = true;
      }
    });
  });
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    cur.current += (factor - cur.current) * Math.min(1, dt * 3.2);
    const f = cur.current;
    g.position.y = (1 - f) * lift;
    g.visible = !(hideAtZero && f < 0.01);
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && m.userData.base !== undefined) {
        m.opacity = m.userData.base * f;
        m.depthWrite = f > 0.9;
      }
    });
  });
  return <group ref={ref}>{children}</group>;
}

/* ---------------- instanced helper ---------------- */
function Instances({ items, geom, color, emissive, metal = 0, rough = 0.8, cast = false }: { items: { p: Vec3T; s: Vec3T; r?: number }[]; geom: "box" | "sphere" | "cyl"; color: string; emissive?: string; metal?: number; rough?: number; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.scale.set(...it.s);
      o.rotation.set(0, it.r ?? 0, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={cast} receiveShadow>
      {geom === "box" ? <boxGeometry /> : geom === "sphere" ? <sphereGeometry args={[1, 14, 10]} /> : <cylinderGeometry args={[1, 1, 1, 10]} />}
      <meshStandardMaterial color={color} emissive={emissive ?? "#000"} emissiveIntensity={emissive ? 0.9 : 0} metalness={metal} roughness={rough} />
    </instancedMesh>
  );
}

/* ---------------- procedural exterior ---------------- */
function Site({ W, D }: { W: number; D: number }) {
  const lines = useMemo(() => {
    const out: { p: Vec3T; s: Vec3T }[] = [];
    // front lot (south) and east lot
    for (let i = -8; i <= 8; i++) out.push({ p: [i * 3.2, 0.02, D / 2 + 22], s: [0.12, 0.02, 5] });
    for (let i = -8; i <= 8; i++) out.push({ p: [i * 3.2, 0.02, D / 2 + 30], s: [0.12, 0.02, 5] });
    for (let i = -6; i <= 6; i++) out.push({ p: [W / 2 + 16, 0.02, i * 3.2], s: [5, 0.02, 0.12] });
    for (let i = -6; i <= 6; i++) out.push({ p: [-W / 2 - 16, 0.02, i * 3.2], s: [5, 0.02, 0.12] });
    return out;
  }, [W, D]);
  const trees = useMemo(() => {
    const out: { p: Vec3T; s: Vec3T }[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const rx = W / 2 + 30 + rnd() * 10;
      const rz = D / 2 + 38 + rnd() * 8;
      const s = 2.2 + rnd() * 1.8;
      out.push({ p: [Math.cos(a) * rx, s + 2.2, Math.sin(a) * rz], s: [s, s * 1.1, s] });
    }
    for (let i = 0; i < 8; i++) {
      const x = -W * 0.36 + (i / 7) * W * 0.72 + (rnd() - 0.5) * 1.8;
      const z = -D / 2 - 17 + (i % 2) * 2.2;
      const size = 2.5 + rnd() * 1.1;
      out.push({ p: [x, size + 2.2, z], s: [size, size * 1.12, size] });
    }
    return out;
  }, [W, D]);
  const foliage = useMemo(
    () =>
      trees.flatMap((tree) => {
        const [x, y, z] = tree.p;
        const [s] = tree.s;
        return [
          { p: [x, y, z] as Vec3T, s: tree.s },
          { p: [x - s * 0.42, y - s * 0.2, z + s * 0.08] as Vec3T, s: [s * 0.62, s * 0.68, s * 0.66] as Vec3T },
          { p: [x + s * 0.4, y - s * 0.18, z - s * 0.1] as Vec3T, s: [s * 0.66, s * 0.7, s * 0.63] as Vec3T },
          { p: [x + s * 0.05, y + s * 0.32, z + s * 0.04] as Vec3T, s: [s * 0.58, s * 0.62, s * 0.6] as Vec3T },
        ];
      }),
    [trees],
  );
  const trunks = useMemo(() => trees.map((t) => ({ p: [t.p[0], 1.4, t.p[2]] as Vec3T, s: [0.22, 2.8, 0.22] as Vec3T })), [trees]);
  const cars = useMemo(() => {
    const palette = 9;
    const out: { p: Vec3T; s: Vec3T }[] = [];
    for (let i = 0; i < palette; i++) out.push({ p: [-12 + i * 3.2 + 1.6, 0.7, D / 2 + 22], s: [1.8, 1.3, 4.2] });
    for (let i = 0; i < 5; i++) out.push({ p: [W / 2 + 16, 0.7, -8 + i * 3.2 * 1.5 + 1.6], s: [4.2, 1.3, 1.8] });
    return out;
  }, [W, D]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[0, -0.01, 0]}>
        <circleGeometry args={[Math.max(W, D) * 2.4, 64]} />
        <meshStandardMaterial color="#7c8a6a" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[0, 0, 4]}>
        <planeGeometry args={[W + 60, D + 72]} />
        <meshStandardMaterial color="#8d8b86" roughness={0.95} />
      </mesh>
      {/* red fire-lane curb */}
      <mesh position={[0, 0.06, D / 2 + 18]}>
        <boxGeometry args={[W + 40, 0.12, 0.3]} />
        <meshStandardMaterial color="#b3433a" />
      </mesh>
      {/* landscaping beds */}
      <mesh rotation-x={-Math.PI / 2} position={[-W * 0.32, 0.02, D / 2 + 6]} receiveShadow>
        <planeGeometry args={[W * 0.28, 7]} />
        <meshStandardMaterial color="#6f8457" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[W * 0.32, 0.02, D / 2 + 6]} receiveShadow>
        <planeGeometry args={[W * 0.28, 7]} />
        <meshStandardMaterial color="#6f8457" />
      </mesh>
      {/* front approach to the main entrance */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.025, D / 2 + 10]} receiveShadow>
        <planeGeometry args={[12, 20]} />
        <meshStandardMaterial color="#c2beb4" roughness={0.94} />
      </mesh>
      {/* separate west-side approach, set back toward the rear of the building */}
      <mesh rotation-x={-Math.PI / 2} position={[-W / 2 - 6, 0.03, -D / 2 + 10]} receiveShadow>
        <planeGeometry args={[12, 5.2]} />
        <meshStandardMaterial color="#b9b5ac" roughness={0.92} />
      </mesh>
      <Instances items={lines} geom="box" color="#f2efe6" />
      <Instances items={trunks} geom="cyl" color="#5b4632" cast />
      <Instances items={foliage} geom="sphere" color="#436b43" rough={0.96} cast />
      <Instances items={cars} geom="box" color="#6c7787" metal={0.4} rough={0.4} cast />
    </group>
  );
}

function Stairs({ position, rotationY = 0 }: { position: Vec3T; rotationY?: number }) {
  const steps = [13, 11, 9, 7];
  return (
    <group position={position} rotation-y={rotationY}>
      {steps.map((r, i) => (
        <mesh key={r} position={[0, 0.12 + i * 0.18, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[r, r, 0.24 + i * 0.0, 64, 1, false, -Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color={i % 2 ? "#a8705c" : "#9c6552"} roughness={0.9} />
        </mesh>
      ))}
      {/* lamp bollards along step edges */}
      {steps.slice(0, 3).map((r, i) =>
        Array.from({ length: 9 }).map((_, k) => {
          const a = -Math.PI / 2 + (k / 8) * Math.PI;
          return (
            <mesh key={`${i}-${k}`} position={[Math.sin(a) * (r - 0.3), 0.32 + i * 0.18, Math.cos(a) * (r - 0.3)]}>
              <sphereGeometry args={[0.09, 8, 6]} />
              <meshStandardMaterial color="#ffd38a" emissive="#ffb14a" emissiveIntensity={2.2} />
            </mesh>
          );
        }),
      )}
    </group>
  );
}

function Arcade({ x0, x1, z, h }: { x0: number; x1: number; z: number; h: number }) {
  const n = Math.max(3, Math.round(Math.abs(x1 - x0) / 3.4));
  const span = (x1 - x0) / n;
  const cols = useMemo(() => Array.from({ length: n + 1 }, (_, i) => ({ p: [x0 + i * span, h / 2 - 0.3, z] as Vec3T, s: [0.32, h - 0.6, 0.32] as Vec3T })), [n, span, x0, z, h]);
  const cx = (x0 + x1) / 2;
  return (
    <group>
      <Instances items={cols} geom="cyl" color="#efe7d8" cast />
      {Array.from({ length: n }).map((_, i) => (
        <mesh key={i} position={[x0 + (i + 0.5) * span, h - 1.4, z]} castShadow>
          <torusGeometry args={[Math.abs(span) / 2 - 0.15, 0.22, 6, 18, Math.PI]} />
          <meshStandardMaterial color={STONE} roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[cx, h - 0.4, z]} castShadow>
        <boxGeometry args={[Math.abs(x1 - x0) + 0.6, 1.1, 0.7]} />
        <meshStandardMaterial color={STONE} roughness={0.85} />
      </mesh>
      {/* white porch canopy */}
      <mesh position={[cx, h + 0.25, z - 1.6]} castShadow>
        <boxGeometry args={[Math.abs(x1 - x0) + 1, 0.35, 3.8]} />
        <meshStandardMaterial color="#f1ede4" />
      </mesh>
    </group>
  );
}

function Dome({ p, r }: { p: Vec3T; r: number }) {
  return (
    <group position={p}>
      <mesh castShadow position={[0, r * 0.25, 0]}>
        <cylinderGeometry args={[r * 1.08, r * 1.12, r * 0.5, 32]} />
        <meshStandardMaterial color="#f4efe6" />
      </mesh>
      <mesh castShadow position={[0, r * 0.5, 0]}>
        <sphereGeometry args={[r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#b9c6d6" metalness={0.75} roughness={0.25} />
      </mesh>
      {Array.from({ length: 12 }).map((_, i) => (
        <mesh key={i} position={[0, r * 0.5, 0]} rotation={[0, (i / 12) * Math.PI, 0]}>
          <torusGeometry args={[r * 1.002, 0.03, 4, 24, Math.PI]} />
          <meshStandardMaterial color="#8a9ab0" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Minaret({ p, h }: { p: Vec3T; h: number }) {
  return (
    <group position={p}>
      <mesh castShadow position={[0, h / 2, 0]}>
        <boxGeometry args={[2.4, h, 2.4]} />
        <meshStandardMaterial color={STONE} roughness={0.85} />
      </mesh>
      <mesh position={[0, h * 0.7, 1.21]}>
        <boxGeometry args={[0.8, 4, 0.05]} />
        <meshStandardMaterial color={TILE} />
      </mesh>
      <mesh castShadow position={[0, h + 0.3, 0]}>
        <boxGeometry args={[3, 0.6, 3]} />
        <meshStandardMaterial color={BAND} />
      </mesh>
      <mesh castShadow position={[0, h + 1.6, 0]}>
        <boxGeometry args={[2.2, 2, 2.2]} />
        <meshStandardMaterial color={STONE} />
      </mesh>
      <mesh castShadow position={[0, h + 3.4, 0]} rotation-y={Math.PI / 4}>
        <coneGeometry args={[2.1, 2.6, 4]} />
        <meshStandardMaterial color="#c9d2dc" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, h + 4.95, 0]}>
        <sphereGeometry args={[0.18, 10, 8]} />
        <meshStandardMaterial color="#e3b35a" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

type FootprintPoint = [number, number];

function AngledWing({
  points,
  height,
  windowPositions,
  shell,
  roof,
}: {
  points: FootprintPoint[];
  height: number;
  windowPositions: Vec3T[];
  shell: number;
  roof: number;
}) {
  const shape = useMemo(() => {
    const plan = new THREE.Shape();
    points.forEach(([x, z], index) => {
      if (index === 0) plan.moveTo(x, -z);
      else plan.lineTo(x, -z);
    });
    plan.closePath();
    return plan;
  }, [points]);
  const parapets = useMemo(
    () =>
      points.map((point, index) => {
        const next = points[(index + 1) % points.length];
        const dx = next[0] - point[0];
        const dz = next[1] - point[1];
        return {
          position: [(point[0] + next[0]) / 2, height + 0.27, (point[1] + next[1]) / 2] as Vec3T,
          size: [Math.hypot(dx, dz), 0.46, 0.28] as Vec3T,
          rotationY: Math.atan2(-dz, dx),
        };
      }),
    [height, points],
  );
  const windowFrames = useMemo(
    () =>
      windowPositions.flatMap(([x, y, z]) => [
        { p: [x - 0.9, y, z - 0.05] as Vec3T, s: [0.08, 2.22, 0.14] as Vec3T },
        { p: [x + 0.9, y, z - 0.05] as Vec3T, s: [0.08, 2.22, 0.14] as Vec3T },
        { p: [x, y - 1.08, z - 0.05] as Vec3T, s: [1.88, 0.08, 0.14] as Vec3T },
        { p: [x, y + 1.08, z - 0.05] as Vec3T, s: [1.88, 0.08, 0.14] as Vec3T },
        { p: [x, y, z - 0.065] as Vec3T, s: [0.045, 2.05, 0.16] as Vec3T },
      ]),
    [windowPositions],
  );

  return (
    <group>
      <FadeGroup factor={shell}>
        <mesh rotation-x={-Math.PI / 2} castShadow receiveShadow>
          <extrudeGeometry args={[shape, { depth: height, bevelEnabled: false, steps: 1 }]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        {windowPositions.map((position, index) => (
          <mesh key={`rear-wing-window-${index}`} position={position}>
            <boxGeometry args={[1.72, 2.02, 0.1]} />
            <meshStandardMaterial color="#68848b" metalness={0.28} roughness={0.24} />
          </mesh>
        ))}
        <Instances items={windowFrames} geom="box" color="#4a4a44" rough={0.65} />
      </FadeGroup>
      <FadeGroup factor={roof} lift={14}>
        <mesh position={[0, height + 0.035, 0]} rotation-x={-Math.PI / 2} receiveShadow>
          <shapeGeometry args={[shape]} />
          <meshStandardMaterial color="#d8d8d1" roughness={0.92} />
        </mesh>
        {parapets.map((edge, index) => (
          <mesh key={`angled-wing-parapet-${index}`} position={edge.position} rotation-y={edge.rotationY} castShadow receiveShadow>
            <boxGeometry args={edge.size} />
            <meshStandardMaterial color="#dedbd2" roughness={0.88} />
          </mesh>
        ))}
      </FadeGroup>
    </group>
  );
}

function Exterior({ W, D, H, shell, roof }: { W: number; D: number; H: number; shell: number; roof: number }) {
  const fz = D / 2;
  const pw = Math.max(8, W * 0.16);
  const womensDoorZ = -D / 2 + 10;
  const womensDoorOpening = 4.4;
  const womensNorthEdge = womensDoorZ - womensDoorOpening / 2;
  const womensSouthEdge = womensDoorZ + womensDoorOpening / 2;
  const womensNorthLength = Math.max(0, womensNorthEdge + D / 2);
  const womensSouthLength = Math.max(0, D / 2 - womensSouthEdge);
  const windows = useMemo(() => {
    const out: { p: Vec3T; s: Vec3T }[] = [];
    const rows = [H * 0.3, H * 0.72];
    const front = Math.floor((W / 2 - pw / 2 - 2) / 3.6);
    rows.forEach((y, ri) => {
      for (let i = 0; i < front; i++) {
        const x = pw / 2 + 2.6 + i * 3.6;
        if (ri === 0 && x < W * 0.4) continue; // behind arcade
        out.push({ p: [x, y, fz + 0.06], s: [1.5, 2.2, 0.1] });
        out.push({ p: [-x, y, fz + 0.06], s: [1.5, 2.2, 0.1] });
      }
      for (let k = -D / 2 + 3; k < D / 2 - 2; k += 3.4) {
        out.push({ p: [W / 2 + 0.06, y, k], s: [0.1, 2.2, 1.4] });
        if (Math.abs(k - womensDoorZ) > 3.1) out.push({ p: [-W / 2 - 0.06, y, k], s: [0.1, 2.2, 1.4] });
      }
    });
    return out;
  }, [W, D, H, fz, pw, womensDoorZ]);
  const pilasters = useMemo(() => {
    const out: { p: Vec3T; s: Vec3T }[] = [];
    for (let k = -D / 2 + 1.5; k < D / 2; k += 6.8) {
      if (Math.abs(k - womensDoorZ) > 3.1) out.push({ p: [-W / 2 - 0.25, H / 2, k], s: [0.5, H, 0.7] });
      out.push({ p: [W / 2 + 0.25, H / 2, k], s: [0.5, H, 0.7] });
    }
    return out;
  }, [W, D, H, womensDoorZ]);
  const panels = useMemo(() => {
    const out: { p: Vec3T; s: Vec3T }[] = [];
    for (let x = pw / 2 + 3; x < W / 2 - 2; x += 5.5) {
      out.push({ p: [x, H - 0.9, fz + 0.32], s: [3.6, 1.1, 0.06] });
      out.push({ p: [-x, H - 0.9, fz + 0.32], s: [3.6, 1.1, 0.06] });
    }
    return out;
  }, [W, H, fz, pw]);
  const mech = useMemo(() => {
    const out: { p: Vec3T; s: Vec3T }[] = [];
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 9; i++) out.push({ p: [(rnd() - 0.5) * W * 0.75, H + 0.9, (rnd() - 0.6) * D * 0.7], s: [1.8 + rnd(), 1.4, 1.4 + rnd()] });
    return out;
  }, [W, D, H]);
  const skylights = useMemo(() => {
    const out: { p: Vec3T; s: Vec3T }[] = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out.push({ p: [-W * 0.38 + i * 3.4, H + 0.35, -D * 0.38 + j * 3.4], s: [1, 0.3, 1] });
    return out;
  }, [W, D, H]);
  const rearWings = useMemo(
    () => [
      {
        id: "rear-west-wing",
        height: H * 0.7,
        points: [
          [-W * 0.43, -D / 2 + 1],
          [-W * 0.11, -D / 2 + 1],
          [-W * 0.11, -D / 2 - 7],
          [-W * 0.21, -D / 2 - 14],
          [-W * 0.39, -D / 2 - 14],
          [-W * 0.49, -D / 2 - 7],
        ] as FootprintPoint[],
        windowPositions: [
          [-W * 0.34, H * 0.34, -D / 2 - 14.08],
          [-W * 0.26, H * 0.34, -D / 2 - 14.08],
        ] as Vec3T[],
      },
      {
        id: "rear-east-wing",
        height: H * 0.64,
        points: [
          [W * 0.03, -D / 2 + 1],
          [W * 0.4, -D / 2 + 1],
          [W * 0.52, -D / 2 - 5],
          [W * 0.49, -D / 2 - 12],
          [W * 0.22, -D / 2 - 15],
          [W * 0.12, -D / 2 - 8],
        ] as FootprintPoint[],
        windowPositions: [
          [W * 0.29, H * 0.31, -D / 2 - 15.08],
          [W * 0.4, H * 0.31, -D / 2 - 15.08],
        ] as Vec3T[],
      },
    ],
    [W, D, H],
  );
  const windowDetails = useMemo(() => {
    const frames: { p: Vec3T; s: Vec3T }[] = [];
    const mullions: { p: Vec3T; s: Vec3T }[] = [];
    windows.forEach((window) => {
      const [x, y, z] = window.p;
      const [width, height, depth] = window.s;
      if (width > depth) {
        const faceZ = z + depth / 2 + 0.05;
        frames.push(
          { p: [x - width / 2 - 0.04, y, faceZ], s: [0.08, height + 0.12, 0.12] },
          { p: [x + width / 2 + 0.04, y, faceZ], s: [0.08, height + 0.12, 0.12] },
          { p: [x, y - height / 2 - 0.04, faceZ], s: [width + 0.16, 0.08, 0.12] },
          { p: [x, y + height / 2 + 0.04, faceZ], s: [width + 0.16, 0.08, 0.12] },
        );
        mullions.push(
          { p: [x, y, faceZ + 0.02], s: [0.045, height, 0.14] },
          { p: [x, y, faceZ + 0.02], s: [width, 0.045, 0.14] },
        );
      } else {
        const faceX = x + Math.sign(x) * (width / 2 + 0.05);
        frames.push(
          { p: [faceX, y, z - depth / 2 - 0.04], s: [0.12, height + 0.12, 0.08] },
          { p: [faceX, y, z + depth / 2 + 0.04], s: [0.12, height + 0.12, 0.08] },
          { p: [faceX, y - height / 2 - 0.04, z], s: [0.12, 0.08, depth + 0.16] },
          { p: [faceX, y + height / 2 + 0.04, z], s: [0.12, 0.08, depth + 0.16] },
        );
        mullions.push(
          { p: [faceX + Math.sign(x) * 0.02, y, z], s: [0.14, height, 0.045] },
          { p: [faceX + Math.sign(x) * 0.02, y, z], s: [0.14, 0.045, depth] },
        );
      }
    });
    return { frames, mullions };
  }, [windows]);
  return (
    <group>
      {rearWings.map((wing) => (
        <AngledWing
          key={wing.id}
          points={wing.points}
          height={wing.height}
          windowPositions={wing.windowPositions}
          shell={shell}
          roof={roof}
        />
      ))}
      <FadeGroup factor={shell} hideAtZero={false}>
        {/* main walls — four slabs so interior is visible when faded */}
        <mesh castShadow receiveShadow position={[0, H / 2, fz - 0.2]}>
          <boxGeometry args={[W, H, 0.4]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        <mesh castShadow receiveShadow position={[0, H / 2, -fz + 0.2]}>
          <boxGeometry args={[W, H, 0.4]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        <mesh castShadow receiveShadow position={[W / 2 - 0.2, H / 2, 0]}>
          <boxGeometry args={[0.4, H, D]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        <mesh castShadow receiveShadow position={[-W / 2 + 0.2, H / 2, (-D / 2 + womensNorthEdge) / 2]}>
          <boxGeometry args={[0.4, H, womensNorthLength]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        <mesh castShadow receiveShadow position={[-W / 2 + 0.2, H / 2, (womensSouthEdge + D / 2) / 2]}>
          <boxGeometry args={[0.4, H, womensSouthLength]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        <mesh castShadow receiveShadow position={[-W / 2 + 0.2, (H + 3.4) / 2, womensDoorZ]}>
          <boxGeometry args={[0.4, H - 3.4, womensDoorOpening]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        {/* carved geometric band */}
        <mesh position={[0, H - 0.9, 0]}>
          <boxGeometry args={[W + 0.6, 1.8, D + 0.6]} />
          <meshStandardMaterial color={BAND} roughness={0.95} />
        </mesh>
        <mesh position={[0, H * 0.5, 0]}>
          <boxGeometry args={[W + 0.3, 0.3, D + 0.3]} />
          <meshStandardMaterial color={STONE_DARK} />
        </mesh>
        <mesh position={[0, H - 0.08, 0]} castShadow>
          <boxGeometry args={[W + 0.65, 0.18, D + 0.65]} />
          <meshStandardMaterial color="#d2c0a0" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.32, 0]}>
          <boxGeometry args={[W + 0.4, 0.28, D + 0.4]} />
          <meshStandardMaterial color="#927b5e" roughness={0.9} />
        </mesh>
        <Instances items={panels} geom="box" color="#6f5434" />
        <Instances items={windows} geom="box" color="#68848b" metal={0.28} rough={0.24} />
        <Instances items={windowDetails.frames} geom="box" color="#4a4a44" rough={0.65} />
        <Instances items={windowDetails.mullions} geom="box" color="#c5ae84" rough={0.55} />
        <Instances items={pilasters} geom="box" color={STONE_DARK} />
        {/* Recessed west-side women's entrance with its own awning and approach. */}
        <group position={[-W / 2, 0, womensDoorZ]}>
          <mesh position={[0.16, 1.58, 0]} castShadow>
            <boxGeometry args={[0.12, 3.16, 2.8]} />
            <meshStandardMaterial color="#172536" roughness={0.65} />
          </mesh>
          <mesh position={[0.08, 1.56, 0]}>
            <boxGeometry args={[0.06, 2.82, 2.38]} />
            <meshStandardMaterial color="#34465b" roughness={0.48} metalness={0.12} />
          </mesh>
          <mesh position={[0.02, 1.55, 0]}>
            <boxGeometry args={[0.08, 2.58, 0.045]} />
            <meshStandardMaterial color="#c9a975" metalness={0.55} roughness={0.35} />
          </mesh>
          {[-1.58, 1.58].map((z) => (
            <mesh key={z} position={[-0.04, 1.62, z]}>
              <boxGeometry args={[0.3, 3.25, 0.18]} />
              <meshStandardMaterial color={STONE_DARK} />
            </mesh>
          ))}
          <mesh position={[-1.18, 3.48, 0]} castShadow>
            <boxGeometry args={[2.25, 0.22, 4.5]} />
            <meshStandardMaterial color="#202b3a" roughness={0.85} />
          </mesh>
          <mesh position={[-1.12, 3.2, 0]} castShadow>
            <boxGeometry args={[1.9, 0.16, 4.15]} />
            <meshStandardMaterial color="#303b49" roughness={0.8} />
          </mesh>
          {[-1.78, 1.78].map((z) => (
            <mesh key={z} position={[-1.05, 2.95, z]} rotation-y={Math.PI / 2}>
              <boxGeometry args={[0.14, 0.14, 0.9]} />
              <meshStandardMaterial color="#202b3a" />
            </mesh>
          ))}
          {[0.18, 0.39, 0.58].map((y, i) => (
            <mesh key={y} position={[-1.15 - i * 0.45, y, 0]} castShadow>
              <boxGeometry args={[0.8, 0.2, 3.35 - i * 0.3]} />
              <meshStandardMaterial color={i === 0 ? "#d8c6a8" : i === 1 ? "#b9a783" : "#9d927d"} />
            </mesh>
          ))}
        </group>
        {/* larger blue-and-stone arch frames the sisters' side as a grand entrance */}
        <group position={[-W / 2 - 0.68, 0, womensDoorZ]}>
          {[-1, 1].map((side) => (
            <group key={`sisters-portal-pier-${side}`} position={[0, 0, side * 3.25]}>
              <mesh position={[0, 2.45, 0]} castShadow>
                <boxGeometry args={[0.92, 4.9, 0.78]} />
                <meshStandardMaterial color={TILE} roughness={0.46} metalness={0.12} />
              </mesh>
              <mesh position={[-0.05, 2.45, 0]}>
                <boxGeometry args={[0.12, 4.4, 0.84]} />
                <meshStandardMaterial color="#d2c3a5" roughness={0.74} />
              </mesh>
              <mesh position={[0, 4.65, 0]}>
                <boxGeometry args={[1.04, 0.18, 0.92]} />
                <meshStandardMaterial color="#d6bc82" metalness={0.2} roughness={0.52} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 4.65, 0]} rotation-y={Math.PI / 2} castShadow>
            <torusGeometry args={[3.25, 0.36, 10, 32, Math.PI]} />
            <meshStandardMaterial color={TILE} roughness={0.44} metalness={0.12} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[-0.04, 4.65, 0]} rotation-y={Math.PI / 2}>
            <torusGeometry args={[2.86, 0.095, 8, 32, Math.PI]} />
            <meshStandardMaterial color="#d7c291" metalness={0.35} roughness={0.42} side={THREE.DoubleSide} />
          </mesh>
        </group>
        {/* blue-tiled main men's portal facing the front parking approach */}
        <group position={[0, 0, fz - 2]}>
          <mesh castShadow position={[0, (H + 2) / 2, 1]}>
            <boxGeometry args={[pw, H + 2, 2]} />
            <meshStandardMaterial color={TILE} roughness={0.45} metalness={0.1} />
          </mesh>
          <mesh position={[0, (H + 2) / 2 - 0.5, 2.02]}>
            <boxGeometry args={[pw * 0.72, H + 0.6, 0.06]} />
            <meshStandardMaterial color={TILE_DEEP} roughness={0.4} />
          </mesh>
          <mesh position={[0, H * 0.42, 2.08]}>
            <boxGeometry args={[pw * 0.5, H * 0.84, 0.1]} />
            <meshStandardMaterial color={STONE} />
          </mesh>
          <mesh position={[0, H * 0.62, 2.16]}>
            <boxGeometry args={[pw * 0.4, 1.1, 0.06]} />
            <meshStandardMaterial color="#c79a52" metalness={0.5} roughness={0.35} emissive="#7a5520" emissiveIntensity={0.3} />
          </mesh>
          <mesh position={[0, 1.6, 2.16]}>
            <boxGeometry args={[pw * 0.26, 3.2, 0.08]} />
            <meshStandardMaterial color="#1b2638" emissive="#ffcf8a" emissiveIntensity={0.55} />
          </mesh>
        </group>
        <Arcade x0={pw / 2 + 0.6} x1={W * 0.36} z={fz + 3.6} h={5} />
        <Arcade x0={-W * 0.36} x1={-pw / 2 - 0.6} z={fz + 3.6} h={5} />
        <Minaret p={[-W / 2 - 7.2, 0, womensDoorZ - 13]} h={H + 9} />
      </FadeGroup>
      <FadeGroup factor={roof} lift={14}>
        <mesh receiveShadow castShadow position={[0, H + 0.1, 0]}>
          <boxGeometry args={[W - 0.2, 0.3, D - 0.2]} />
          <meshStandardMaterial color={ROOF} roughness={0.95} />
        </mesh>
        <Instances items={mech} geom="box" color="#9aa1a6" metal={0.3} rough={0.6} cast />
        <Instances items={skylights} geom="box" color="#3a63a8" metal={0.4} rough={0.3} />
        <Dome p={[0, H + 0.2, fz - 5]} r={3} />
        <Dome p={[W * 0.22, H + 0.2, -D * 0.22]} r={3.8} />
        <Dome p={[-W * 0.3, H + 0.2, -D * 0.05]} r={2.6} />
      </FadeGroup>
    </group>
  );
}

function GlbModel({ url, shell }: { url: string; shell: number }) {
  const { scene } = useGLTF(url);
  return (
    <FadeGroup factor={shell} hideAtZero={false}>
      <primitive object={scene} />
    </FadeGroup>
  );
}

/* ---------------- rooms ---------------- */
function RoomVolume({
  room,
  state,
  onHover,
  onSelect,
  gymRoom,
  renderGym,
}: {
  room: Room;
  state: "idle" | "hover" | "selected" | "dim";
  onHover: (k: string | null) => void;
  onSelect: (k: string) => void;
  gymRoom?: Room;
  renderGym: boolean;
}) {
  const [x, y, z] = room.position as Vec3T;
  const [w, h, d] = room.size as Vec3T;
  const detailedPrayerRoom = ["side-room-l1", "annex-east-l1", "sisters-prayer-west-l2", "sisters-prayer-l2"].includes(room.key);
  const gymArea = room.key === "gym" || room.key === "gym-gallery";
  const detailedRoom = room.key === "wudu" || room.key === "prayer-hall" || detailedPrayerRoom || gymArea;
  const op = state === "selected" ? (detailedRoom ? 0.16 : 0.62) : state === "hover" ? 0.5 : state === "dim" ? 0.08 : 0.26;
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const voidEdges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * 0.98, h * 0.98, d * 0.98)), [w, h, d]);
  useFrame((_, dt) => {
    if (matRef.current) matRef.current.opacity += (op - matRef.current.opacity) * Math.min(1, dt * 6);
  });
  const handlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(room.key);
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => {
      onHover(null);
      document.body.style.cursor = "";
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(room.key);
    },
  };
  const edgeColor = state === "selected" ? "#ffd38a" : state === "hover" ? "#fff2d6" : "#f7efe0";
  return (
    <group position={[x, y, z]}>
      {room.openToBelow ? (
        <>
          <mesh {...handlers}>
            <boxGeometry args={[w * 0.98, h * 0.98, d * 0.98]} />
            <meshStandardMaterial ref={matRef} color={room.color} transparent opacity={0.05} depthWrite={false} />
          </mesh>
          {/* gallery railing around the void */}
          {[
            [0, -h / 2 + 1.05, d / 2 - 0.05, w, 0.08, 0.08],
            [0, -h / 2 + 1.05, -d / 2 + 0.05, w, 0.08, 0.08],
            [w / 2 - 0.05, -h / 2 + 1.05, 0, 0.08, 0.08, d],
            [-w / 2 + 0.05, -h / 2 + 1.05, 0, 0.08, 0.08, d],
          ].map((r, i) => (
            <mesh key={i} position={[r[0], r[1], r[2]]}>
              <boxGeometry args={[r[3], r[4], r[5]]} />
              <meshStandardMaterial color="#e3b35a" metalness={0.7} roughness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, -h / 2, 0]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[Math.min(w, d) / 2 - 1.2, Math.min(w, d) / 2, 4, 1, Math.PI / 4]} />
            <meshStandardMaterial color={room.color} transparent opacity={0.4} side={THREE.DoubleSide} />
          </mesh>
          {state !== "dim" && (
            <lineSegments geometry={voidEdges}>
              <lineBasicMaterial color={edgeColor} transparent opacity={0.7} />
            </lineSegments>
          )}
        </>
      ) : (
        <mesh {...handlers}>
          <boxGeometry args={[w * 0.97, h * 0.96, d * 0.97]} />
          <meshStandardMaterial ref={matRef} color={room.color} transparent opacity={0.26} depthWrite={false} roughness={0.6} emissive={room.color} emissiveIntensity={state === "selected" ? (detailedRoom ? 0.05 : 0.45) : state === "hover" ? 0.25 : 0.05} />
          {state !== "dim" && <Edges color={edgeColor} threshold={15} />}
        </mesh>
      )}
      {!room.openToBelow && (
        <mesh position={[0, -h / 2 + 0.03, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w * 0.95, d * 0.95]} />
          <meshStandardMaterial color={room.color} transparent opacity={state === "dim" ? 0.15 : 0.55} />
        </mesh>
      )}
      {room.key === "wudu" && state !== "dim" && <WuduRoom w={w} h={h} d={d} />}
      {room.key === "prayer-hall" && state !== "dim" && (
        <group position={[0, h / 2, 0]}>
          <PrayerHallInterior w={w} h={h * 1.9} d={d} />
        </group>
      )}
      {detailedPrayerRoom && state !== "dim" && <PrayerRoomInterior w={w} h={h} d={d} />}
      {gymArea && renderGym && state !== "dim" && gymRoom && (() => {
        const [gx, , gz] = gymRoom.position as Vec3T;
        const [, gh] = gymRoom.size as Vec3T;
        const gymHeight = gh * 1.9;
        return (
          <group position={[gx - x, gymHeight / 2 - y, gz - z]}>
            <GymInterior w={gymRoom.size[0]} h={gymHeight} d={gymRoom.size[2]} />
          </group>
        );
      })()}
    </group>
  );
}

function WuduRoom({ w, h, d }: { w: number; h: number; d: number }) {
  const tileSize = Math.max(0.58, Math.min(0.9, Math.min(w, d) / 7));
  const floorY = -h / 2 + 0.105;
  const floorRows = Math.max(4, Math.floor((d * 0.86) / tileSize));
  const floorCols = Math.max(4, Math.floor((w * 0.86) / tileSize));
  const floorTileX = (w * 0.86) / floorCols;
  const floorTileZ = (d * 0.86) / floorRows;
  const floorTiles = useMemo(() => {
    const items: { p: Vec3T; s: Vec3T }[] = [];
    for (let row = 0; row < floorRows; row++) {
      for (let col = 0; col < floorCols; col++) {
        const x = -w * 0.43 + (col + 0.5) * floorTileX;
        const z = -d * 0.43 + (row + 0.5) * floorTileZ;
        items.push({ p: [x, floorY, z], s: [floorTileX - 0.055, 0.035, floorTileZ - 0.055] });
      }
    }
    return items;
  }, [d, floorCols, floorRows, floorTileX, floorTileZ, floorY, w]);
  const floorPetals = useMemo(() => {
    const items: { p: Vec3T; s: Vec3T; r: number }[] = [];
    for (let row = 0; row < floorRows; row++) {
      for (let col = 0; col < floorCols; col++) {
        const x = -w * 0.43 + (col + 0.5) * floorTileX;
        const z = -d * 0.43 + (row + 0.5) * floorTileZ;
        const ox = floorTileX * 0.19;
        const oz = floorTileZ * 0.19;
        const s: Vec3T = [floorTileX * 0.16, 0.018, floorTileZ * 0.3];
        items.push(
          { p: [x, floorY + 0.045, z - oz], s, r: 0 },
          { p: [x + ox, floorY + 0.045, z], s, r: Math.PI / 2 },
          { p: [x, floorY + 0.045, z + oz], s, r: Math.PI },
          { p: [x - ox, floorY + 0.045, z], s, r: -Math.PI / 2 },
        );
      }
    }
    return items;
  }, [d, floorCols, floorRows, floorTileX, floorTileZ, floorY, w]);
  const floorCenters = useMemo(
    () =>
      floorTiles.map(({ p }) => ({
        p: [p[0], floorY + 0.048, p[2]] as Vec3T,
        s: [floorTileX * 0.1, 0.018, floorTileZ * 0.1] as Vec3T,
      })),
    [floorTileX, floorTileZ, floorTiles, floorY],
  );

  const wallCols = Math.max(4, Math.ceil(w / 1.25));
  const wallRows = Math.max(3, Math.ceil((h - 0.55) / 1.05));
  const wallTileW = (w * 0.92) / wallCols;
  const wallTileH = (h - 0.35) / wallRows;
  const backTiles = useMemo(() => {
    const items: { p: Vec3T; s: Vec3T }[] = [];
    for (let row = 0; row < wallRows; row++) {
      for (let col = 0; col < wallCols; col++) {
        items.push({
          p: [-w * 0.46 + (col + 0.5) * wallTileW, -h / 2 + 0.18 + (row + 0.5) * wallTileH, -d / 2 + 0.235],
          s: [wallTileW - 0.045, wallTileH - 0.045, 0.045],
        });
      }
    }
    return items;
  }, [d, h, wallCols, wallRows, wallTileH, wallTileW, w]);
  const sideTiles = useMemo(() => {
    const items: { p: Vec3T; s: Vec3T }[] = [];
    const cols = Math.max(4, Math.ceil(d / 1.2));
    const tileD = (d * 0.92) / cols;
    for (const side of [-1, 1]) {
      for (let row = 0; row < wallRows; row++) {
        for (let col = 0; col < cols; col++) {
          items.push({
            p: [side * (w / 2 - 0.18), -h / 2 + 0.18 + (row + 0.5) * wallTileH, -d * 0.46 + (col + 0.5) * tileD],
            s: [0.045, wallTileH - 0.045, tileD - 0.045],
          });
        }
      }
    }
    return items;
  }, [d, h, w, wallRows, wallTileH]);

  const stationW = Math.min(w * 0.29, 2.1);
  const stationD = Math.min(d * 0.14, 1.05);
  const backZ = -d / 2 + stationD / 2 + 0.1;
  const frontZ = d / 2 - stationD / 2 - 0.1;
  const sideX = w / 2 - stationD / 2 - 0.1;
  const stationDefinitions = [
    { x: -w * 0.22, z: backZ, rotationY: 0 },
    { x: w * 0.22, z: backZ, rotationY: 0 },
    { x: -sideX, z: -d * 0.21, rotationY: Math.PI / 2 },
    { x: -sideX, z: d * 0.21, rotationY: Math.PI / 2 },
    { x: sideX, z: -d * 0.21, rotationY: -Math.PI / 2 },
    { x: sideX, z: d * 0.21, rotationY: -Math.PI / 2 },
    { x: -w * 0.27, z: frontZ, rotationY: Math.PI },
    { x: w * 0.27, z: frontZ, rotationY: Math.PI },
  ];

  return (
    <group>
      {/* dark grout beneath repeated white-and-charcoal floral floor tiles */}
      <mesh position={[0, floorY - 0.045, 0]} receiveShadow>
        <boxGeometry args={[w * 0.95, 0.06, d * 0.95]} />
        <meshStandardMaterial color="#454340" roughness={0.9} />
      </mesh>
      <Instances items={floorTiles} geom="box" color="#f1efea" rough={0.75} />
      <Instances items={floorPetals} geom="sphere" color="#2d2a29" rough={0.9} />
      <Instances items={floorCenters} geom="sphere" color="#171819" rough={0.85} />

      {/* marble-clad rear and side walls; the front remains open as the room entrance */}
      <mesh position={[0, 0, -d / 2 + 0.12]} receiveShadow>
        <boxGeometry args={[w * 0.96, h - 0.3, 0.2]} />
        <meshStandardMaterial color="#dedfdf" roughness={0.72} />
      </mesh>
      <mesh position={[-w / 2 + 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.2, h - 0.3, d - 0.2]} />
        <meshStandardMaterial color="#dedfdf" roughness={0.72} />
      </mesh>
      <mesh position={[w / 2 - 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.2, h - 0.3, d - 0.2]} />
        <meshStandardMaterial color="#dedfdf" roughness={0.72} />
      </mesh>
      <Instances items={backTiles} geom="box" color="#f7f6f3" rough={0.62} />
      <Instances items={sideTiles} geom="box" color="#f5f4f1" rough={0.68} />
      {backTiles.filter((_, i) => i % 3 === 1).map(({ p, s }, i) => (
        <mesh key={`marble-vein-${i}`} position={[p[0], p[1], p[2] + 0.03]} rotation-z={i % 2 ? -0.32 : 0.3}>
          <boxGeometry args={[s[0] * 0.7, 0.025, 0.012]} />
          <meshStandardMaterial color="#aeb2b5" roughness={0.8} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={`entry-jamb-${side}`} position={[side * w * 0.43, 0, d / 2 - 0.18]}>
          <boxGeometry args={[0.22, h * 0.9, 0.3]} />
          <meshStandardMaterial color="#ecebe7" roughness={0.7} />
        </mesh>
      ))}

      {/* eight ablution stations wrap all four walls, leaving a wide entry gap */}
      {stationDefinitions.map((station, index) => (
        <AblutionStation
          key={`ablution-station-${index}`}
          position={[station.x, 0, station.z]}
          rotationY={station.rotationY}
          width={stationW}
          depth={stationD}
          roomHeight={h}
        />
      ))}

      {/* floor drain */}
      <mesh position={[0, floorY + 0.025, d * 0.29]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.19, 24]} />
        <meshStandardMaterial color="#3b3d3f" metalness={0.55} roughness={0.38} />
      </mesh>
      <mesh position={[0, floorY + 0.029, d * 0.29]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.13, 0.16, 24]} />
        <meshStandardMaterial color="#b6b8b8" metalness={0.72} roughness={0.3} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function AblutionStation({
  position,
  rotationY,
  width,
  depth,
  roomHeight,
}: {
  position: Vec3T;
  rotationY: number;
  width: number;
  depth: number;
  roomHeight: number;
}) {
  const floorY = -roomHeight / 2;
  const bodyY = floorY + 0.42;
  const tapY = floorY + 1.62;
  const mosaicTiles = useMemo(() => {
    const items: { p: Vec3T; s: Vec3T }[] = [];
    const cols = Math.max(4, Math.floor(width / 0.23));
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < cols; col++) {
        items.push({
          p: [-width / 2 + (col + 0.5) * (width / cols), floorY + 0.14 + row * 0.19, depth / 2 + 0.022],
          s: [width / cols - 0.035, 0.14, 0.028],
        });
      }
    }
    return items;
  }, [depth, floorY, width]);
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, bodyY, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.72, depth]} />
        <meshStandardMaterial color="#17191d" roughness={0.68} />
      </mesh>
      <mesh position={[0, bodyY + 0.39, 0]} castShadow>
        <boxGeometry args={[width + 0.08, 0.08, depth + 0.08]} />
        <meshStandardMaterial color="#23262b" metalness={0.22} roughness={0.34} />
      </mesh>
      <mesh position={[0, bodyY + 0.44, -depth * 0.05]} receiveShadow>
        <boxGeometry args={[width * 0.7, 0.025, depth * 0.48]} />
        <meshStandardMaterial color="#66747a" metalness={0.35} roughness={0.28} />
      </mesh>
      <Instances items={mosaicTiles} geom="box" color="#35383d" rough={0.82} />
      {[-0.27, 0, 0.27].map((offset, index) => {
        const x = width * offset;
        return (
          <group key={`tap-${index}`}>
            <mesh position={[x, tapY, -depth / 2 - 0.12]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.115, 0.115, 0.035, 16]} />
              <meshStandardMaterial color="#aeb6ba" metalness={0.86} roughness={0.22} />
            </mesh>
            <mesh position={[x, tapY - 0.11, -depth / 2 - 0.03]} castShadow>
              <cylinderGeometry args={[0.04, 0.04, 0.25, 12]} />
              <meshStandardMaterial color="#c2c9cc" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[x, tapY - 0.23, -depth / 2 + 0.15]} rotation-x={Math.PI / 2} castShadow>
              <cylinderGeometry args={[0.035, 0.035, 0.38, 12]} />
              <meshStandardMaterial color="#c2c9cc" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[x, tapY - 0.31, -depth / 2 + 0.33]}>
              <cylinderGeometry args={[0.035, 0.035, 0.14, 10]} />
              <meshStandardMaterial color="#aeb6ba" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[x + 0.12, tapY - 0.04, -depth / 2 - 0.12]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.025, 0.025, 0.24, 10]} />
              <meshStandardMaterial color="#d2d7d9" metalness={0.9} roughness={0.2} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function HotspotMarker({
  h,
  onClick,
  onHover,
}: {
  h: Hotspot;
  onClick: (h: Hotspot) => void;
  onHover?: (h: Hotspot | null) => void;
}) {
  const pulseRef = useRef<THREE.Mesh>(null);
  const hoverRef = useRef(false);
  useFrame((state) => {
    if (!pulseRef.current) return;
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.8) * 0.12;
    const scale = hoverRef.current ? 1.32 : pulse;
    pulseRef.current.scale.setScalar(scale);
  });
  return (
    <group position={h.position as Vec3T}>
      <mesh
        ref={pulseRef}
        onPointerOver={(event) => {
          event.stopPropagation();
          hoverRef.current = true;
          document.body.style.cursor = "pointer";
          onHover?.(h);
        }}
        onPointerOut={(event) => {
          event.stopPropagation();
          hoverRef.current = false;
          document.body.style.cursor = "";
          onHover?.(null);
        }}
        onClick={(event) => {
          event.stopPropagation();
          onClick(h);
        }}
      >
        <sphereGeometry args={[0.42, 20, 16]} />
        <meshStandardMaterial
          color="#f1ad4e"
          emissive="#f1ad4e"
          emissiveIntensity={1.35}
          roughness={0.28}
          metalness={0.12}
        />
      </mesh>
      <mesh raycast={() => null}>
        <sphereGeometry args={[0.68, 20, 16]} />
        <meshBasicMaterial color="#f1ad4e" transparent opacity={0.16} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* ---------------- public component ---------------- */
export type MosqueSceneProps = {
  scene: Scene;
  mode: ViewMode;
  roofOff: boolean;
  floorLevel: number | null; // max visible level when interior
  selectedRoom: string | null;
  hoveredRoom: string | null;
  onHoverRoom?: (k: string | null) => void;
  onSelectRoom?: (k: string) => void;
  onHotspot?: (h: Hotspot) => void;
  onHoverHotspot?: (h: Hotspot | null) => void;
  goal: CameraGoal | null;
  autoRotate?: boolean;
  reducedMotion?: boolean;
  interactive?: boolean;
  showHotspots?: boolean;
};

export function sceneDims(scene: Scene) {
  const W = scene.footprint?.width || 56;
  const D = scene.footprint?.depth || 48;
  const top = scene.floors.reduce((m, f) => Math.max(m, f.elevation + f.height), 0);
  const H = top || 9;
  return { W, D, H };
}

export function defaultGoal(scene: Scene, mode: ViewMode, level?: number | null): CameraGoal {
  const { W, D, H } = sceneDims(scene);
  if (mode === "exterior") return { key: `ext-${Date.now()}`, position: [W * 0.85, H * 1.9, D * 1.45], target: [0, H * 0.35, 0] };
  const f = scene.floors.find((x) => x.level === level) ?? scene.floors[0];
  const y = f ? f.elevation : 0;
  return { key: `int-${level}-${Date.now()}`, position: [W * 0.45, y + H * 3.4, D * 1.05], target: [0, y, 0] };
}

export function roomGoal(room: Room): CameraGoal {
  const [x, y, z] = room.position as Vec3T;
  const [w, h, d] = room.size as Vec3T;
  if (room.key === "wudu") {
    return {
      key: `room-${room.key}-${Date.now()}`,
      position: [x, y + 3.2, z + d * 1.25],
      target: [x, y - 0.3, z],
      lift: 0,
    };
  }
  if (room.key === "prayer-hall") {
    return {
      key: `room-${room.key}-${Date.now()}`,
      position: [x + w * 0.22, y - h / 2 + 2, z + d * 1.2],
      target: [x, y - h / 2 + h * 1.25, z - d * 0.05],
      lift: 0,
    };
  }
  if (room.key === "gym" || room.key === "gym-gallery") {
    const gymHeight = room.key === "gym" ? h * 1.9 : Math.max(h * 1.9, 9.2);
    const centerY = gymHeight / 2;
    return {
      key: `room-${room.key}-${Date.now()}`,
      position: [x + w * 0.46, centerY + 5.8, z + d * 0.7],
      target: [x, centerY, z],
      lift: 0,
    };
  }
  const r = Math.max(w, d, h);
  return { key: `room-${room.key}-${Date.now()}`, position: [x + r * 0.7 + 4, y + r * 1.1 + 8, z + r * 1.1 + 8], target: [x, y - h / 4, z] };
}

function Stage(p: MosqueSceneProps) {
  const { scene, mode, roofOff, floorLevel, selectedRoom, hoveredRoom } = p;
  const { W, D, H } = sceneDims(scene);
  const levelOf = useMemo(() => Object.fromEntries(scene.floors.map((f) => [f.key, f.level])), [scene.floors]);
  const showRooms = mode === "interior" || roofOff;
  const visibleRoom = (r: Room) => floorLevel == null || (levelOf[r.floorKey] ?? 1) <= floorLevel;
  const shell = mode === "interior" ? 0.1 : 1;
  const roof = roofOff || mode === "interior" ? 0 : 1;
  const modelUrl = assetUrl(scene.modelUrl);
  return (
    <>
      <color attach="background" args={["#13213a"]} />
      <fog attach="fog" args={["#1b2a45", 110, 300]} />
      <hemisphereLight args={["#ffd9a8", "#2a3a58", 0.75]} />
      <ambientLight intensity={0.25} color="#b8c6e0" />
      <directionalLight
        position={[-60, 45, 70]}
        intensity={2.1}
        color="#ffb877"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-80}
        shadow-camera-right={80}
        shadow-camera-top={80}
        shadow-camera-bottom={-80}
      />
      <directionalLight position={[50, 30, -40]} intensity={0.45} color="#7f9ccf" />
      <pointLight position={[0, 3, D / 2 + 6]} intensity={40} distance={22} color="#ffc27a" />
      <Site W={W} D={D} />
      <Stairs position={[0, 0, D / 2 + 2]} />
      {modelUrl ? (
        <Suspense fallback={null}>
          <GlbModel url={modelUrl} shell={shell} />
        </Suspense>
      ) : (
        <Exterior W={W} D={D} H={H} shell={shell} roof={roof} />
      )}
      <FadeGroup factor={mode === "interior" ? 1 : 0}>
        {scene.floors
          .filter((f) => f.elevation > 0.1 && (floorLevel == null || f.level <= floorLevel))
          .map((f) => (
            <mesh key={f.key} position={[0, f.elevation - 0.1, 0]} receiveShadow>
              <boxGeometry args={[W - 0.8, 0.2, D - 0.8]} />
              <meshStandardMaterial color="#efe4cf" transparent opacity={0.22} />
            </mesh>
          ))}
        <mesh position={[0, 0.05, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[W - 0.8, D - 0.8]} />
          <meshStandardMaterial color="#e8dcc4" transparent opacity={0.9} />
        </mesh>
      </FadeGroup>
      {showRooms &&
        scene.rooms.filter(visibleRoom).map((r) => (
          <RoomVolume
            key={r.key}
            room={r}
            gymRoom={scene.rooms.find((candidate) => candidate.key === "gym")}
            renderGym={selectedRoom === "gym-gallery" ? r.key === "gym-gallery" : r.key === "gym"}
            state={selectedRoom === r.key ? "selected" : hoveredRoom === r.key ? "hover" : selectedRoom ? "dim" : "idle"}
            onHover={(k) => p.interactive !== false && p.onHoverRoom?.(k)}
            onSelect={(k) => p.interactive !== false && p.onSelectRoom?.(k)}
          />
        ))}
      {p.showHotspots !== false &&
        scene.hotspots
          .filter((h) => {
            if (mode === "interior" && selectedRoom === h.roomKey) return false;
            if (!h.roomKey) return mode === "exterior" || true;
            const r = scene.rooms.find((x) => x.key === h.roomKey);
            return !r || (showRooms && visibleRoom(r));
          })
          .map((h) => (
            <HotspotMarker
              key={h.id}
              h={h}
              onClick={(x) => p.onHotspot?.(x)}
              onHover={(x) => p.onHoverHotspot?.(x)}
            />
          ))}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        autoRotate={!!p.autoRotate}
        autoRotateSpeed={0.45}
        maxPolarAngle={Math.PI / 2.08}
        minDistance={8}
        maxDistance={220}
        enabled={p.interactive !== false}
      />
      <CameraRig goal={p.goal} instant={!!p.reducedMotion} />
    </>
  );
}

export default function MosqueScene(props: MosqueSceneProps) {
  const init = props.goal ?? defaultGoal(props.scene, "exterior");
  const { W, D } = sceneDims(props.scene);
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [init.position[0] * 1.5, init.position[1] * 1.8, init.position[2] * 1.5], fov: 38, near: 0.5, far: Math.max(W, D) * 12 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onPointerMissed={() => props.onHoverRoom?.(null)}
    >
      <Stage {...props} />
    </Canvas>
  );
}
