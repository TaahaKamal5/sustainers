import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Edges, OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { Hotspot, Room, Scene } from "@workspace/api-client-react";
import { assetUrl } from "@/lib/format";
import { GymInterior } from "./gym-interior";
import { PrayerHallInterior, PrayerRoomInterior } from "./prayer-hall-interior";
import { entranceAnchors, roofSections, type FootprintPoint } from "./mosque-footprint";
import { connectedHallKeys, furnishedRoomView, prayerHallCeilingView, prayerHallView, roomFitout } from "./room-fitout";
import { roomPortals, type RoomPortal } from "./iaa-interior-layout";
import { FurnishedRoom, GlazedPartition, HallInterior } from "./room-interiors";

export type Vec3T = [number, number, number];
export type CameraGoal = {
  key: string;
  position: Vec3T;
  target: Vec3T;
  lift?: number;
  instant?: boolean;
  fov?: number;
  approach?: { rear: Vec3T; clearance: number };
};
export type ViewMode = "exterior" | "interior";

function rotateLayoutPoint([x, y, z]: Vec3T): Vec3T {
  return [-z, y, x];
}

function rotateLayoutGoal(goal?: CameraGoal | null): CameraGoal | undefined {
  if (!goal) return undefined;
  return {
    ...goal,
    position: rotateLayoutPoint(goal.position),
    target: rotateLayoutPoint(goal.target),
    approach: goal.approach && { ...goal.approach, rear: rotateLayoutPoint(goal.approach.rear) },
  };
}

const STONE = "#d9c4a0";
const STONE_DARK = "#b89a6e";
const BAND = "#a7865a";
const TILE = "#2b5aa0";
const ROOF = "#ece6da";
const DEFAULT_FOV = 38;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ---------------- camera ---------------- */
type Ctl = { target: THREE.Vector3; update: () => void; autoRotate: boolean };

function approachPath(from: THREE.Vector3, to: THREE.Vector3, approach: CameraGoal["approach"]) {
  if (!approach) return undefined;
  const rear = new THREE.Vector3(...approach.rear);
  if (from.distanceTo(to) <= rear.distanceTo(to)) return undefined;

  // Clear the hall canopy before moving across it. Descend beyond the open
  // rear edge, then travel horizontally into the hall below the ceiling.
  const height = Math.max(from.y, approach.clearance);
  const points = [from, from.clone().setY(height), rear.clone().setY(height), rear, to];
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < points.length; i++) {
    if (!points[i - 1].equals(points[i])) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
  }
  return path;
}

function CameraRig({ goal, instant }: { goal: CameraGoal | null; instant: boolean }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Ctl | null;
  const anim = useRef<{
    from: THREE.Vector3; to: THREE.Vector3; ft: THREE.Vector3; tt: THREE.Vector3;
    t: number; lift: number; fromFov: number; toFov: number; path?: THREE.CurvePath<THREE.Vector3>;
  } | null>(null);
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
      lift: g.approach ? 0 : g.lift ?? Math.min(18, from.distanceTo(to) * 0.18),
      fromFov: camera instanceof THREE.PerspectiveCamera ? camera.fov : DEFAULT_FOV,
      toFov: g.fov ?? DEFAULT_FOV,
      path: instant || g.instant ? undefined : approachPath(from, to, g.approach),
    };
  }, [key, controls, camera, instant]);
  useFrame((_, dt) => {
    const a = anim.current;
    if (!a) return;
    a.t = Math.min(1, a.t + dt / 2.4);
    const e = ease(a.t);
    if (camera instanceof THREE.PerspectiveCamera) {
      const fov = THREE.MathUtils.lerp(a.fromFov, a.toFov, e);
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    if (a.path && a.t < 1) {
      camera.position.copy(a.path.getPoint(e));
    } else {
      camera.position.lerpVectors(a.from, a.to, e);
      camera.position.y += Math.sin(Math.PI * e) * a.lift;
    }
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
function Site({ W, D, customModel }: { W: number; D: number; customModel: boolean }) {
  const { south: [southX, southZ], north: [northX, northZ] } = entranceAnchors(W, D, customModel);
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
      if (Math.abs(x - northX) > W * 0.25) {
        out.push({ p: [x, size + 2.2, z], s: [size, size * 1.12, size] });
      }
    }
    return out;
  }, [W, D, northX]);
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
      <mesh rotation-x={-Math.PI / 2} position={[southX - W * 0.32, 0.02, southZ + 6]} receiveShadow>
        <planeGeometry args={[W * 0.28, 7]} />
        <meshStandardMaterial color="#6f8457" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[southX + W * 0.32, 0.02, southZ + 6]} receiveShadow>
        <planeGeometry args={[W * 0.28, 7]} />
        <meshStandardMaterial color="#6f8457" />
      </mesh>
      {/* front approach to the main entrance */}
      <mesh rotation-x={-Math.PI / 2} position={[southX, 0.025, southZ + 10]} receiveShadow>
        <planeGeometry args={[12, 20]} />
        <meshStandardMaterial color="#c2beb4" roughness={0.94} />
      </mesh>
      {/* separate rear approach to the sisters' entrance */}
      <mesh rotation-x={-Math.PI / 2} position={[northX, 0.03, northZ - 4]} receiveShadow>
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
      <mesh castShadow position={[0, h * 0.29, 0]}>
        <boxGeometry args={[2.4, h * 0.58, 2.4]} />
        <meshStandardMaterial color={STONE} roughness={0.85} />
      </mesh>
      {[0, Math.PI / 2].map((rotation) => (
        <group key={rotation} rotation-y={rotation}>
          <mesh position={[0, h * 0.41, -1.21]}>
            <planeGeometry args={[1.05, h * 0.19]} />
            <meshStandardMaterial color="#466585" side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, h * 0.505, -1.21]} scale={[1, 1.6, 1]}>
            <circleGeometry args={[0.525, 24, 0, Math.PI]} />
            <meshStandardMaterial color="#466585" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <mesh castShadow position={[0, h * 0.58, 0]}>
        <boxGeometry args={[2.75, 0.48, 2.75]} />
        <meshStandardMaterial color={BAND} />
      </mesh>
      <mesh castShadow position={[0, h * 0.79, 0]} rotation-y={Math.PI / 4}>
        <cylinderGeometry args={[1.05, 1.52, h * 0.42, 4]} />
        <meshStandardMaterial color={STONE} />
      </mesh>
      <mesh castShadow position={[0, h, 0]}>
        <boxGeometry args={[2.15, 0.38, 2.15]} />
        <meshStandardMaterial color={BAND} />
      </mesh>
      <mesh castShadow position={[0, h + 1, 0]} rotation-y={Math.PI / 4}>
        <coneGeometry args={[1.65, 1.75, 4]} />
        <meshStandardMaterial color="#c9d2dc" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

function footprintShape(points: FootprintPoint[], width: number, depth: number) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x * width, -z * depth);
    else shape.lineTo(x * width, -z * depth);
  });
  shape.closePath();
  return shape;
}

function EntrancePortal({
  point, width, height, north,
}: {
  point: FootprintPoint;
  width: number;
  height: number;
  north: boolean;
}) {
  const frame = width * 0.16;
  const opening = width - 2 * frame;
  const glazedWidth = north ? opening * 0.62 : opening;
  const doorHeight = height * (north ? 0.40 : 0.43);
  const blue = north ? "#466585" : TILE;
  const bowedHeader = useMemo(() => {
    const shape = new THREE.Shape();
    const bow = width * 0.14;
    shape.moveTo(-width / 2, 0.24);
    shape.lineTo(-width / 2, -0.46);
    shape.quadraticCurveTo(0, -0.46 - bow, width / 2, -0.46);
    shape.lineTo(width / 2, 0.24);
    shape.quadraticCurveTo(0, 0.24 - bow, -width / 2, 0.24);
    shape.closePath();
    return shape;
  }, [width]);
  return (
    <group position={[point[0], 0, point[1]]} rotation-y={north ? Math.PI : 0}>
      {/* Blue rectangular surround with stone returns and a recessed glazed entry. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (width - frame) / 2, 0, 0]}>
          <mesh position={[0, height / 2, north ? 0.19 : 0.26]} castShadow>
            <boxGeometry args={[frame, height, north ? 0.76 : 0.92]} />
            <meshStandardMaterial color={blue} roughness={0.62} />
          </mesh>
          <mesh position={[-side * frame * 0.38, height * 0.39, 0.42]} castShadow>
            <boxGeometry args={[frame * 0.26, height * 0.78, 0.74]} />
            <meshStandardMaterial color={STONE_DARK} />
          </mesh>
        </group>
      ))}
      {north ? (
        <>
          <mesh position={[0, height * 0.82, 0]} rotation-x={-Math.PI / 2} castShadow>
            <extrudeGeometry args={[bowedHeader, { depth: height * 0.18, bevelEnabled: false }]} />
            <meshStandardMaterial color={blue} roughness={0.62} />
          </mesh>
          <mesh position={[0, height, 0]} rotation-x={-Math.PI / 2} castShadow>
            <extrudeGeometry args={[bowedHeader, { depth: 0.16, bevelEnabled: false }]} />
            <meshStandardMaterial color="#e3d5bf" />
          </mesh>
        </>
      ) : (
        <mesh position={[0, height * 0.91, 0.26]} castShadow>
          <boxGeometry args={[width, height * 0.18, 0.92]} />
          <meshStandardMaterial color={blue} roughness={0.62} />
        </mesh>
      )}
      <mesh position={[0, (height * 0.82 + doorHeight) / 2, -0.42]} castShadow>
        <boxGeometry args={[opening, height * 0.82 - doorHeight, 0.35]} />
        <meshStandardMaterial color={STONE} />
      </mesh>
      <mesh position={[0, height * 0.68, -0.18]}>
        <boxGeometry args={[opening * 0.88, height * 0.12, 0.42]} />
        <meshStandardMaterial color="#c49e62" emissive={north ? "#8b642e" : "#513816"} emissiveIntensity={0.42} />
      </mesh>
      <mesh position={[0, height * 0.55, -0.14]} castShadow>
        <boxGeometry args={[opening, 0.24, 0.72]} />
        <meshStandardMaterial color={STONE_DARK} />
      </mesh>
      {north && [-1, 1].map((side) => (
        <mesh key={side} position={[side * (opening + glazedWidth) / 4, doorHeight / 2, -0.42]}>
          <boxGeometry args={[(opening - glazedWidth) / 2, doorHeight, 0.35]} />
          <meshStandardMaterial color={STONE} />
        </mesh>
      ))}
      <mesh position={[0, doorHeight / 2, -0.48]}>
        <boxGeometry args={[glazedWidth, doorHeight, 0.16]} />
        <meshStandardMaterial color="#4f717c" metalness={0.28} roughness={0.28} />
      </mesh>
      {[-0.5, -0.25, 0, 0.25, 0.5].map((offset) => (
        <mesh key={offset} position={[glazedWidth * offset, doorHeight / 2, -0.36]}>
          <boxGeometry args={[0.1, doorHeight, 0.13]} />
          <meshStandardMaterial color="#ded5bd" metalness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, doorHeight * 0.79, -0.36]}>
        <boxGeometry args={[glazedWidth, 0.1, 0.13]} />
        <meshStandardMaterial color="#ded5bd" metalness={0.35} />
      </mesh>
      {!north && (
        <mesh position={[0, height + 0.08, 0.2]} castShadow>
          <boxGeometry args={[width + 0.48, 0.18, 1.1]} />
          <meshStandardMaterial color="#e3d5bf" />
        </mesh>
      )}
    </group>
  );
}

function ExteriorWall({
  start, end, height, entry,
}: {
  start: FootprintPoint;
  end: FootprintPoint;
  height: number;
  entry?: { point: FootprintPoint; width: number; height: number };
}) {
  const dx = end[0] - start[0];
  const dz = end[1] - start[1];
  const length = Math.hypot(dx, dz);
  const center = entry ? ((entry.point[0] - start[0]) * dx + (entry.point[1] - start[1]) * dz) / length : 0;
  const ranges = entry ? [[0, center - entry.width / 2], [center + entry.width / 2, length]] : [[0, length]];

  return (
    <group position={[start[0], 0, start[1]]} rotation-y={Math.atan2(-dz, dx)}>
      {ranges.map(([from, to]) => {
        const span = to - from;
        const bays = span < 3 ? 0 : Math.max(1, Math.round(span / 4));
        const bayWidth = span / (bays || 1);
        return (
          <group key={from} position={[from, 0, 0]}>
            <mesh position={[span / 2, height / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[span + 0.08, height, 0.38]} />
              <meshStandardMaterial color={STONE} roughness={0.9} />
            </mesh>
            <mesh position={[span / 2, height * 0.9, -0.23]}>
              <boxGeometry args={[span, height * 0.15, 0.14]} />
              <meshStandardMaterial color={BAND} />
            </mesh>
            {Array.from({ length: bays }, (_, index) => (
              <group key={index} position={[(index + 0.5) * bayWidth, 0, -0.22]}>
                <mesh position={[0, height * 0.9, -0.12]}>
                  <boxGeometry args={[bayWidth * 0.74, height * 0.09, 0.06]} />
                  <meshStandardMaterial color="#786044" />
                </mesh>
                {[0.31, 0.66].map((row) => (
                  <group key={row} position={[0, height * row, 0]}>
                    <mesh position={[0, 0, -0.03]}>
                      <boxGeometry args={[bayWidth * 0.57, height * 0.23, 0.11]} />
                      <meshStandardMaterial color="#695e4d" />
                    </mesh>
                    <mesh position={[0, 0, -0.09]}>
                      <boxGeometry args={[bayWidth * 0.49, height * 0.205, 0.05]} />
                      <meshStandardMaterial color="#68848b" metalness={0.28} roughness={0.24} />
                    </mesh>
                    <mesh position={[0, 0, -0.13]}>
                      <boxGeometry args={[0.08, height * 0.205, 0.08]} />
                      <meshStandardMaterial color="#d9cbb3" />
                    </mesh>
                  </group>
                ))}
              </group>
            ))}
          </group>
        );
      })}
      {entry && height > entry.height && (
        <mesh position={[center, (height + entry.height) / 2, 0]} castShadow>
          <boxGeometry args={[entry.width, height - entry.height, 0.38]} />
          <meshStandardMaterial color={STONE} />
        </mesh>
      )}
    </group>
  );
}

function Exterior({ W, D, H, shell, roof }: { W: number; D: number; H: number; shell: number; roof: number }) {
  const { north, south } = entranceAnchors(W, D);
  const sections = useMemo(() => roofSections.map((section) => ({
    ...section,
    height: section.height * H,
    shape: footprintShape(section.outline, W, D),
    edges: section.outline.map(([x, z], index) => {
      const [nextX, nextZ] = section.outline[(index + 1) % section.outline.length]!;
      const start: FootprintPoint = [x * W, z * D];
      const end: FootprintPoint = [nextX * W, nextZ * D];
      return { start, end, key: [start.join(","), end.join(",")].sort().join("|") };
    }),
  })), [W, D, H]);
  const edgeCounts = new Map<string, number>();
  const parapets = new Map<string, { start: FootprintPoint; end: FootprintPoint; height: number }>();
  for (const { height, edges } of sections) {
    for (const { key, start, end } of edges) {
      edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      if (height > (parapets.get(key)?.height ?? 0)) parapets.set(key, { start, end, height });
    }
  }
  const southEntry = { point: south, width: W * 0.15, height: H * 1.02 };
  const northEntry = { point: north, width: W * 0.12, height: H * 0.94 };
  const skylights = Array.from({ length: 16 }, (_, index) => ({
    p: [(-0.45 + (index % 4) * 0.084) * W, H + 0.18, (-0.145 + Math.floor(index / 4) * 0.084) * D] as Vec3T,
    s: [W * 0.02, 0.32, D * 0.02] as Vec3T,
  }));
  const mechanical = [
    [-0.37, 0.12, 1], [-0.21, -0.06, 1], [-0.25, 0.34, 0.98], [0.11, 0.27, 1.02],
    [0.36, 0.28, 1.02], [0.32, 0.42, 1.02], [0.32, -0.04, 1.04], [0.46, -0.13, 1.04],
  ].map(([x, z, level]) => ({ p: [x * W, H * level + 0.65, z * D] as Vec3T, s: [W * 0.036, 1.1, D * 0.027] as Vec3T }));

  return (
    <group>
      <FadeGroup factor={shell} hideAtZero={false}>
        {sections.flatMap(({ height, edges }) => edges.filter(({ key }) => edgeCounts.get(key) === 1).map((edge) => {
          const { start, end, key } = edge;
          const entry = [southEntry, northEntry].find(({ point }) =>
            point[1] === start[1] && point[1] === end[1] &&
            point[0] > Math.min(start[0], end[0]) && point[0] < Math.max(start[0], end[0]),
          );
          return <ExteriorWall key={key} start={start} end={end} height={height} entry={entry} />;
        }))}
        <EntrancePortal {...southEntry} north={false} />
        <EntrancePortal {...northEntry} north />
        <Arcade x0={south[0] - W * 0.22} x1={south[0] - W * 0.085} z={south[1] + 3.2} h={H * 0.48} />
        <Arcade x0={south[0] + W * 0.085} x1={south[0] + W * 0.22} z={south[1] + 3.2} h={H * 0.48} />
        <group position={[north[0], 0, north[1]]} rotation-y={Math.PI}>
          <Arcade x0={-W * 0.17} x1={-W * 0.07} z={2.1} h={H * 0.42} />
        </group>
        <Minaret p={[north[0] + W * 0.20, 0, north[1] + D * 0.045]} h={H * 1.65} />
      </FadeGroup>
      <FadeGroup factor={roof} lift={14}>
        {sections.map(({ key, shape, height }) => (
          <mesh key={key} position={[0, height, 0]} rotation-x={-Math.PI / 2} receiveShadow castShadow>
            <shapeGeometry args={[shape]} />
            <meshStandardMaterial color={ROOF} roughness={0.94} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {Array.from(parapets, ([key, { start, end, height }]) => (
          <mesh
            key={key}
            position={[(start[0] + end[0]) / 2, height + 0.17, (start[1] + end[1]) / 2]}
            rotation-y={Math.atan2(start[1] - end[1], end[0] - start[0])}
            castShadow
          >
            <boxGeometry args={[Math.hypot(end[0] - start[0], end[1] - start[1]), 0.66, 0.28]} />
            <meshStandardMaterial color="#ded6c5" />
          </mesh>
        ))}
        <Instances items={mechanical} geom="box" color="#8b9794" metal={0.3} rough={0.6} cast />
        <Instances items={skylights} geom="box" color="#55779d" metal={0.4} rough={0.3} />
        <Dome p={[south[0], southEntry.height, south[1] - D * 0.055]} r={W * 0.042} />
        <Dome p={[W * 0.39, H * 1.04, 0]} r={W * 0.057} />
        <Dome p={[north[0], H * 1.02, north[1] + D * 0.074]} r={W * 0.033} />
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
  showContext,
  hideGalleryOutline,
  portals,
  gymPortals,
}: {
  room: Room;
  state: "idle" | "hover" | "selected" | "dim";
  onHover: (k: string | null) => void;
  onSelect: (k: string) => void;
  gymRoom?: Room;
  renderGym: boolean;
  showContext: boolean;
  hideGalleryOutline: boolean;
  portals: RoomPortal[];
  gymPortals: RoomPortal[];
}) {
  const [x, y, z] = room.position as Vec3T;
  const [w, h, d] = room.size as Vec3T;
  const fitout = !room.openToBelow ? roomFitout(room.key) : undefined;
  const focused = state === "selected";
  const overlook = room.key === "sisters-prayer-l2" && Boolean(fitout);
  const detailedPrayerRoom = ["side-room-l1", "annex-east-l1"].includes(room.key) || fitout?.kind === "sisters-prayer";
  const gymArea = room.key === "gym" || room.key === "gym-gallery";
  const detailedRoom = room.key === "wudu" || room.key === "prayer-hall" || detailedPrayerRoom || gymArea || Boolean(fitout);
  const op = hideGalleryOutline ? 0
    : fitout ? (state === "hover" ? 0.24 : focused ? 0 : 0.045)
      : focused ? (detailedRoom ? 0.16 : 0.62) : state === "hover" ? 0.5 : state === "dim" ? 0.08 : 0.26;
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
          {!hideGalleryOutline && [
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
          {!hideGalleryOutline && (
            <mesh position={[0, -h / 2, 0]} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[Math.max(0, Math.min(w, d) / 2 - 1.2), Math.min(w, d) / 2, 4, 1, Math.PI / 4]} />
              <meshStandardMaterial color={room.color} transparent opacity={0.4} side={THREE.DoubleSide} />
            </mesh>
          )}
          {!hideGalleryOutline && state !== "dim" && (
            <lineSegments geometry={voidEdges}>
              <lineBasicMaterial color={edgeColor} transparent opacity={0.7} />
            </lineSegments>
          )}
        </>
      ) : (
        <mesh {...handlers}>
          <boxGeometry args={[w * 0.97, h * 0.96, d * 0.97]} />
          <meshStandardMaterial ref={matRef} color={room.color} transparent opacity={op} depthWrite={false} roughness={0.6} emissive={room.color} emissiveIntensity={focused ? (detailedRoom ? 0.05 : 0.45) : state === "hover" ? 0.25 : 0.05} />
          {state !== "dim" && !(focused && fitout) && <Edges color={edgeColor} threshold={15} />}
        </mesh>
      )}
      {!room.openToBelow && !fitout && (
        <mesh position={[0, -h / 2 + 0.03, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w * 0.95, d * 0.95]} />
          <meshStandardMaterial color={room.color} transparent opacity={state === "dim" ? 0.15 : 0.55} />
        </mesh>
      )}
      {room.key === "wudu" && state !== "dim" && <WuduRoom w={w} h={h} d={d} />}
      {room.key === "prayer-hall" && (state !== "dim" || showContext) && (
        <group position={[0, h / 2, 0]}>
          <PrayerHallInterior w={w} h={h * 1.9} d={d} />
        </group>
      )}
      {detailedPrayerRoom && (state !== "dim" || showContext) && (
        <PrayerRoomInterior
          w={w}
          h={h}
          d={d}
          sisters={fitout?.kind === "sisters-prayer"}
          overlook={overlook}
          annexDoorSide={room.key === "side-room-l1" ? 1 : room.key === "annex-east-l1" ? -1 : undefined}
        />
      )}
      {overlook && (state !== "dim" || showContext) && (
        <GlazedPartition w={w * 0.975} h={h * 0.95} y={0} z={-d / 2 + 0.08} />
      )}
      {fitout && "rotation" in fitout && (state !== "dim" || showContext) && (
        <HallInterior w={w} h={h} d={d} focused={focused || showContext} fitout={fitout} portals={portals} />
      )}
      {(fitout?.kind === "classroom" || fitout?.kind === "office" || fitout?.kind === "support") && state !== "dim" && (
        <FurnishedRoom w={w} h={h} d={d} focused={focused} kind={fitout.kind} />
      )}
      {gymArea && renderGym && (state !== "dim" || showContext) && gymRoom && (() => {
        const [gx, , gz] = gymRoom.position as Vec3T;
        const [, gh] = gymRoom.size as Vec3T;
        const gymHeight = gh * 1.9;
        return (
          <group position={[gx - x, gymHeight / 2 - y, gz - z]}>
            <GymInterior w={gymRoom.size[0]} h={gymHeight} d={gymRoom.size[2]} portals={gymPortals} />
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
  if (mode === "exterior") {
    return {
      key: `ext-${Date.now()}`,
      position: [-W * 0.82, H * 1.82, D * 1.42],
      target: [-W * 0.1, H * 0.35, 0],
    };
  }
  const f = scene.floors.find((x) => x.level === level) ?? scene.floors[0];
  const y = f ? f.elevation : 0;
  return { key: `int-${level}-${Date.now()}`, position: [W * 0.45, y + H * 3.4, D * 1.05], target: [0, y, 0] };
}

export function roomGoal(room: Room, scene?: Scene): CameraGoal {
  const [x, y, z] = room.position as Vec3T;
  const [w, h, d] = room.size as Vec3T;
  const furnished = furnishedRoomView(room);
  if (furnished) return { key: `room-${room.key}-${Date.now()}`, ...furnished, lift: 0 };
  if (room.key === "wudu") {
    return {
      key: `room-${room.key}-${Date.now()}`,
      position: [x + w * 0.15, y + 1.35, z + d * 0.2],
      target: [x, y - h * 0.06, z],
      fov: 46,
      lift: 0,
    };
  }
  if (room.key === "prayer-hall") {
    return { key: `room-${room.key}-${Date.now()}`, ...prayerHallView(room) };
  }
  if (room.key === "hall-gallery") {
    const mainHall = scene?.rooms.find(({ key }) => key === "prayer-hall");
    if (mainHall) return { key: `room-${room.key}-${Date.now()}`, ...prayerHallCeilingView(mainHall) };
  }
  if (room.key === "gym" || room.key === "gym-gallery") {
    const gymHeight = room.key === "gym" ? h * 1.9 : Math.max(h * 1.9, 9.2);
    const centerY = gymHeight / 2;
    return {
      key: `room-${room.key}-${Date.now()}`,
      position: [x, centerY + 2.8, z + d * 0.34],
      target: [x, centerY, z],
      lift: 0,
    };
  }
  if (["side-room-l1", "annex-east-l1"].includes(room.key)) {
    const connectionSide = room.key === "side-room-l1" ? 1 : -1;
    return {
      key: `room-${room.key}-${Date.now()}`,
      position: [x - connectionSide * w * 0.24, y + 1.6, z + d * 0.22],
      target: [x + connectionSide * w * 0.47, y + 0.6, z],
      lift: 0,
    };
  }
  const r = Math.max(w, d, h);
  return { key: `room-${room.key}-${Date.now()}`, position: [x + w * 0.24, y + h * 0.22, z + d * 0.3], target: [x, y - h / 4, z] };
}

type SlabPanel = { x0: number; x1: number; z0: number; z1: number };

function floorPanels(w: number, d: number, voids: Room[]) {
  let panels: SlabPanel[] = [{ x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }];
  for (const room of voids) {
    const [x, , z] = room.position;
    const [width, , depth] = room.size;
    panels = panels.flatMap((panel) => {
      const x0 = Math.max(panel.x0, x - width / 2);
      const x1 = Math.min(panel.x1, x + width / 2);
      const z0 = Math.max(panel.z0, z - depth / 2);
      const z1 = Math.min(panel.z1, z + depth / 2);
      if (x1 <= x0 || z1 <= z0) return [panel];
      return [
        { ...panel, x1: x0 },
        { ...panel, x0: x1 },
        { x0, x1, z0: panel.z0, z1: z0 },
        { x0, x1, z0: z1, z1: panel.z1 },
      ].filter((part) => part.x1 > part.x0 && part.z1 > part.z0);
    });
  }
  return panels;
}

function Stage(p: MosqueSceneProps) {
  const { scene, mode, roofOff, floorLevel, selectedRoom, hoveredRoom } = p;
  const { W, D, H } = sceneDims(scene);
  const levelOf = useMemo(() => Object.fromEntries(scene.floors.map((f) => [f.key, f.level])), [scene.floors]);
  const showRooms = mode === "interior" || roofOff;
  const viewingOverlook = selectedRoom === "sisters-prayer-l2";
  const viewingCeiling = selectedRoom === "hall-gallery";
  const connectedHalls = connectedHallKeys(selectedRoom);
  const portalsByRoom = useMemo(() => new Map(scene.rooms.map((room) => [room.key, roomPortals(room, scene)])), [scene]);
  const gymRoom = scene.rooms.find(({ key }) => key === "gym");
  const gymPortals = portalsByRoom.get("gym") ?? [];
  const floorSlabs = useMemo(() => scene.floors.filter((floor) => floor.elevation > 0.1).map((floor) => ({
    floor,
    panels: floorPanels(W - 0.8, D - 0.8, scene.rooms.filter((room) => room.floorKey === floor.key && room.openToBelow)),
  })), [scene.floors, scene.rooms, W, D]);
  const visibleRoom = (r: Room) => floorLevel == null || (levelOf[r.floorKey] ?? 1) <= floorLevel;
  const shell = mode === "interior" ? 0.025 : 1;
  const roof = roofOff || mode === "interior" ? 0 : 1;
  const modelUrl = assetUrl(scene.modelUrl);
  const { north, south } = entranceAnchors(W, D, Boolean(modelUrl));
  const cameraGoal = mode === "interior" ? rotateLayoutGoal(p.goal) : p.goal;
  const layoutHotspots = p.showHotspots === false
    ? []
    : scene.hotspots.filter((hotspot) => {
        if (!hotspot.roomKey) return false;
        const room = scene.rooms.find((candidate) => candidate.key === hotspot.roomKey);
        if (!room) return false;
        if (mode === "interior" && selectedRoom === hotspot.roomKey) return false;
        return showRooms && visibleRoom(room);
      });
  const worldHotspots = p.showHotspots === false
    ? []
    : scene.hotspots.filter((hotspot) => !hotspot.roomKey || !scene.rooms.some((room) => room.key === hotspot.roomKey));
  const sistersEntranceHotspot = mode === "exterior" && p.showHotspots !== false
    ? scene.hotspots.find((hotspot) => hotspot.roomKey === "womens-entrance-l1")
    : undefined;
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
      <pointLight position={[south[0], 3, south[1] + 6]} intensity={40} distance={22} color="#ffc27a" />
      <Site W={W} D={D} customModel={Boolean(modelUrl)} />
      <Stairs position={[south[0], 0, south[1] + 2]} />
      {modelUrl ? (
        <Suspense fallback={null}>
          <GlbModel url={modelUrl} shell={shell} />
        </Suspense>
      ) : (
        <Exterior W={W} D={D} H={H} shell={shell} roof={roof} />
      )}
      <group rotation-y={-Math.PI / 2}>
        <FadeGroup factor={mode === "interior" ? 1 : 0}>
          {floorSlabs
            .filter(({ floor }) => floorLevel == null || floor.level <= floorLevel)
            .flatMap(({ floor, panels }) => panels.map(({ x0, x1, z0, z1 }) => (
              <mesh key={`${floor.key}-${x0}-${z0}`} position={[(x0 + x1) / 2, floor.elevation - 0.1, (z0 + z1) / 2]} receiveShadow>
                <boxGeometry args={[x1 - x0, 0.2, z1 - z0]} />
                <meshStandardMaterial color="#efe4cf" transparent opacity={0.22} />
              </mesh>
            )))}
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
              gymRoom={gymRoom}
              renderGym={selectedRoom === "gym-gallery" ? r.key === "gym-gallery" : r.key === "gym"}
              showContext={((viewingOverlook || viewingCeiling) && r.key === "prayer-hall") || connectedHalls?.includes(r.key) === true}
              hideGalleryOutline={(viewingOverlook || viewingCeiling) && r.key === "hall-gallery"}
              portals={portalsByRoom.get(r.key) ?? []}
              gymPortals={gymPortals}
              state={selectedRoom === r.key ? "selected" : hoveredRoom === r.key ? "hover" : selectedRoom ? "dim" : "idle"}
              onHover={(k) => p.interactive !== false && p.onHoverRoom?.(k)}
              onSelect={(k) => p.interactive !== false && p.onSelectRoom?.(k)}
            />
          ))}
        {layoutHotspots.map((h) => (
          <HotspotMarker
            key={h.id}
            h={h}
            onClick={(x) => p.onHotspot?.(x)}
            onHover={(x) => p.onHoverHotspot?.(x)}
          />
        ))}
      </group>
      {worldHotspots.map((h) => (
        <HotspotMarker
          key={h.id}
          h={h}
          onClick={(x) => p.onHotspot?.(x)}
          onHover={(x) => p.onHoverHotspot?.(x)}
        />
      ))}
      {sistersEntranceHotspot && (
        <HotspotMarker
          key={`${sistersEntranceHotspot.id}-exterior`}
          h={{ ...sistersEntranceHotspot, position: [north[0], 0.7, north[1] - 3.8] }}
          onClick={(x) => p.onHotspot?.(x)}
          onHover={(x) => p.onHoverHotspot?.(x)}
        />
      )}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        autoRotate={!!p.autoRotate}
        autoRotateSpeed={0.45}
        maxPolarAngle={viewingCeiling ? Math.PI * 0.81 : Math.PI / 2.08}
        minDistance={mode === "interior" && (viewingCeiling || (selectedRoom && roomFitout(selectedRoom))) ? 0.65 : 8}
        maxDistance={220}
        enabled={p.interactive !== false}
      />
      <CameraRig goal={cameraGoal ?? null} instant={!!p.reducedMotion} />
    </>
  );
}

export default function MosqueScene(props: MosqueSceneProps) {
  const rawInit = props.goal ?? defaultGoal(props.scene, props.mode);
  const init = props.mode === "interior" ? rotateLayoutGoal(rawInit) ?? rawInit : rawInit;
  const { W, D } = sceneDims(props.scene);
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [init.position[0] * 1.5, init.position[1] * 1.8, init.position[2] * 1.5], fov: DEFAULT_FOV, near: 0.5, far: Math.max(W, D) * 12 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onPointerMissed={() => props.onHoverRoom?.(null)}
    >
      <Stage {...props} />
    </Canvas>
  );
}
