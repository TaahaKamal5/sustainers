import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GlazedPartition } from "./room-interiors";

type Vec3 = [number, number, number];
type Part = { p: Vec3; s: Vec3; r?: number };

function Instances({
  items,
  color,
  emissive,
  metalness = 0,
  roughness = 0.7,
}: {
  items: Part[];
  color: string;
  emissive?: string;
  metalness?: number;
  roughness?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const object = new THREE.Object3D();
    items.forEach((item, index) => {
      object.position.set(...item.p);
      object.scale.set(...item.s);
      object.rotation.set(0, item.r ?? 0, 0);
      object.updateMatrix();
      mesh.setMatrixAt(index, object.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial
        color={color}
        emissive={emissive ?? "#000000"}
        emissiveIntensity={emissive ? 1.1 : 0}
        metalness={metalness}
        roughness={roughness}
      />
    </instancedMesh>
  );
}

function CeilingFan({ x, z, y, radius, blades = 8 }: { x: number; z: number; y: number; radius: number; blades?: number }) {
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.09, 0.13, 0.5, 12]} />
        <meshStandardMaterial color="#31383d" metalness={0.65} roughness={0.32} />
      </mesh>
      <mesh position={[0, -0.08, 0]}>
        <sphereGeometry args={[0.27, 16, 12]} />
        <meshStandardMaterial color="#252b30" metalness={0.55} roughness={0.3} />
      </mesh>
      {Array.from({ length: blades }, (_, index) => {
        const angle = (index / blades) * Math.PI * 2;
        return (
          <mesh
            key={index}
            position={[Math.sin(angle) * radius * 0.52, -0.1, Math.cos(angle) * radius * 0.52]}
            rotation-y={angle}
            castShadow
          >
            <boxGeometry args={[0.22, 0.08, radius]} />
            <meshStandardMaterial color="#252b30" metalness={0.48} roughness={0.34} />
          </mesh>
        );
      })}
    </group>
  );
}

function HallPiece({ at, size, color, glow = 0 }: { at: Vec3; size: Vec3; color: string; glow?: number }) {
  return (
    <mesh position={at} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.83} emissive={color} emissiveIntensity={glow} />
    </mesh>
  );
}

function makeCarpet(w: number, d: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#187b91";
  ctx.fillRect(0, 0, 256, 256);
  let seed = 617;
  for (let i = 0; i < 9000; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = seed % 256;
    seed = (seed * 16807) % 2147483647;
    const y = seed % 256;
    ctx.fillStyle = i % 2 ? "#0f496044" : "#7fbdc436";
    ctx.fillRect(x, y, 1 + i % 3, 1 + i % 2);
  }
  ctx.fillStyle = "#e2c7ac";
  ctx.fillRect(0, 17, 256, 42);
  ctx.fillStyle = "#263951";
  ctx.fillRect(0, 21, 256, 34);
  ctx.strokeStyle = "#dbc8bd";
  ctx.lineWidth = 1.5;
  for (let x = 0; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 38); ctx.lineTo(x + 16, 23); ctx.lineTo(x + 32, 38);
    ctx.lineTo(x + 16, 53); ctx.closePath(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 16, 38, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#a76c77";
    ctx.fillRect(x + 14, 36, 4, 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(Math.max(4, Math.round(w / 2.8)), Math.max(5, Math.round(d / 1.35)));
  texture.anisotropy = 8;
  return texture;
}

function HallWindow({ w, h }: { w: number; h: number }) {
  return (
    <>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color="#c7e4eb" emissive="#a2c8d5" emissiveIntensity={0.48} metalness={0.15}
          roughness={0.25} transparent opacity={0.75} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {[-0.5, 0, 0.5].map((x) => <HallPiece key={x} at={[x * w, 0, 0.035]} size={[0.065, h, 0.08]} color="#e5e0d7" />)}
      {[-0.5, -0.04, 0.22, 0.5].map((y) => <HallPiece key={y} at={[0, y * h, 0.035]} size={[w, 0.065, 0.08]} color="#e5e0d7" />)}
    </>
  );
}

function PrayerDisplay({ at, width, schedule }: { at: Vec3; width: number; schedule: boolean }) {
  return (
    <group position={at}>
      <HallPiece at={[0, 0, 0]} size={[width, width * 1.66, 0.10]} color="#24282d" />
      <HallPiece at={[0, 0, 0.063]} size={[width * 0.9, width * 1.52, 0.02]} color={schedule ? "#28312f" : "#315d8e"} glow={0.32} />
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i} position={[0, width * (0.42 - i * 0.21), 0.082]}>
          <HallPiece at={[-width * 0.18, 0, 0]} size={[width * 0.28, 0.045, 0.01]} color={schedule ? "#86b16a" : "#aec9e0"} glow={0.4} />
          <HallPiece at={[width * 0.19, 0, 0]} size={[width * 0.2, 0.055, 0.01]} color={schedule ? "#d9756b" : "#e3e8ed"} glow={0.4} />
        </group>
      ))}
    </group>
  );
}

function QiblaWall({ w, h, d, floor }: { w: number; h: number; d: number; floor: number }) {
  const z = -d / 2 + 0.12;
  const plaster = "#f4eee1";
  const niche = w * 0.255;
  const openingHeight = h * 0.36;
  const bayWidth = w * 0.142;
  const bayHeight = h * 0.53;
  const bays = [
    { x: -w * 0.362, width: bayWidth, bottom: h * 0.035, top: h * 0.035 + bayHeight },
    { x: 0, width: niche, bottom: 0, top: openingHeight },
    { x: w * 0.352, width: bayWidth, bottom: h * 0.035, top: h * 0.035 + bayHeight },
  ];
  const spans = [-w / 2, ...bays.flatMap(({ x, width }) => [x - width / 2, x + width / 2]), w / 2];
  const nicheDepth = d * 0.085;
  return (
    <group position={[0, floor, z]}>
      {Array.from({ length: spans.length / 2 }, (_, i) => {
        const [left, right] = spans.slice(i * 2, i * 2 + 2);
        return <HallPiece key={i} at={[(left + right) / 2, h / 2, 0]} size={[right - left, h, 0.24]} color={plaster} glow={0.12} />;
      })}
      {bays.map(({ x, width, bottom, top }) => (
        <group key={x}>
          <HallPiece at={[x, (h + top) / 2, 0]} size={[width, h - top, 0.24]} color={plaster} glow={0.12} />
          {bottom > 0 && (
            <>
              <HallPiece at={[x, bottom / 2, 0]} size={[width, bottom, 0.24]} color={plaster} />
              <group position={[x, (top + bottom) / 2, 0.04]}><HallWindow w={width} h={top - bottom} /></group>
            </>
          )}
        </group>
      ))}
      <HallPiece at={[0, openingHeight / 2, -nicheDepth]} size={[niche, openingHeight, 0.16]} color="#d8cfbe" />
      <HallPiece at={[0, openingHeight, -nicheDepth / 2]} size={[niche, 0.11, nicheDepth]} color="#e6decf" />
      {[-1, 1].map((side) => (
        <HallPiece key={side} at={[side * niche / 2, openingHeight / 2, -nicheDepth / 2]} size={[0.14, openingHeight, nicheDepth]} color="#ddd4c5" />
      ))}
      <HallPiece at={[0, -0.036, -nicheDepth / 2]} size={[niche, 0.075, nicheDepth]} color="#166278" />
      <mesh position={[0, h * 0.55, 0.14]}>
        <circleGeometry args={[h * 0.052, 40]} />
        <meshStandardMaterial color="#45545a" />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[0, h * 0.55, 0.155]} rotation-z={i * Math.PI / 4}>
          <torusGeometry args={[h * 0.038, h * 0.002, 6, 20, Math.PI * 1.46]} />
          <meshStandardMaterial color="#a09a87" />
        </mesh>
      ))}
      <PrayerDisplay at={[-w * 0.23, h * 0.345, 0.18]} width={w * 0.055} schedule={false} />
      <PrayerDisplay at={[w * 0.203, h * 0.345, 0.18]} width={w * 0.047} schedule />
      <group position={[niche * 0.43, 0, d * 0.055]}>
        <HallPiece at={[0, 0.055, 0]} size={[0.74, 0.11, 0.62]} color="#634139" />
        <HallPiece at={[0, 0.58, 0]} size={[0.60, 1.07, 0.50]} color="#805444" />
        <HallPiece at={[0, 1.12, 0]} size={[0.74, 0.09, 0.64]} color="#624339" />
      </group>
      {Array.from({ length: 4 }, (_, i) => (
        <group key={i} position={[w * (0.22 + i * 0.045), 0, d * 0.083]}>
          <HallPiece at={[0, 0.41, 0]} size={[0.46, 0.075, 0.43]} color="#57686d" />
          <HallPiece at={[0, 0.70, -0.19]} size={[0.46, 0.4, 0.065]} color="#57686d" />
          {[-1, 1].map((side) => <HallPiece key={side} at={[side * 0.18, 0.19, 0]} size={[0.042, 0.38, 0.37]} color="#505358" />)}
        </group>
      ))}
    </group>
  );
}

function HallCeiling({ w, d, y }: { w: number; d: number; y: number }) {
  const radius = Math.min(w, d) * 0.26;
  const [deck, trim] = useMemo(() => {
    const ceiling = new THREE.Shape().moveTo(-w / 2, -d / 2).lineTo(w / 2, -d / 2)
      .lineTo(w / 2, d / 2).lineTo(-w / 2, d / 2).closePath();
    const octagon = new THREE.Path();
    const frame = new THREE.Shape();
    for (let i = 0; i <= 8; i++) {
      const angle = (i + 0.5) * Math.PI / 4;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (i === 0) { octagon.moveTo(x, z); frame.moveTo(x, z); }
      else { octagon.lineTo(x, z); frame.lineTo(x, z); }
    }
    ceiling.holes.push(octagon);
    frame.holes.push(new THREE.Path().absarc(0, 0, radius * 0.79, 0, Math.PI * 2, true));
    return [ceiling, frame];
  }, [d, radius, w]);
  const panels = useMemo(() => {
    const grid: Part[] = [];
    const lights: Part[] = [];
    for (let column = -4; column <= 4; column++) {
      for (let row = -3; row <= 3; row++) {
        const x = (column / 9) * w;
        const z = (row / 7) * d;
        if (Math.hypot(x, z) < radius * 1.24) continue;
        grid.push({ p: [x, y - 0.026, z], s: [w / 9 - 0.035, 0.046, d / 7 - 0.035] });
        if ((row + column + 8) % 3 === 0) lights.push({ p: [x, y - 0.065, z], s: [w * 0.074, 0.04, d * 0.062] });
      }
    }
    return { grid, lights };
  }, [d, radius, w, y]);
  return (
    <>
      <mesh position={[0, y, 0]} rotation-x={-Math.PI / 2}>
        <shapeGeometry args={[deck]} />
        <meshStandardMaterial color="#b0aca0" emissive="#afaa9c" emissiveIntensity={0.24} side={THREE.DoubleSide} />
      </mesh>
      <Instances items={panels.grid} color="#eeeae0" emissive="#777568" />
      <Instances items={panels.lights} color="#fff9e8" emissive="#fff6e2" />
      <mesh position={[0, y - 0.35, 0]} rotation-x={-Math.PI / 2}>
        <extrudeGeometry args={[trim, { depth: 0.36, bevelEnabled: false, curveSegments: 36 }]} />
        <meshStandardMaterial color="#e9ddc6" emissive="#9f9275" emissiveIntensity={0.44} />
      </mesh>
      <mesh position={[0, y + 0.12, 0]}>
        <cylinderGeometry args={[radius * 0.65, radius * 0.8, 0.95, 64, 1, true]} />
        <meshStandardMaterial color="#eee6c0" emissive="#d9d39a" emissiveIntensity={0.48} side={THREE.DoubleSide} />
      </mesh>
      <group position={[0, y + 0.58, 0]} scale={[1, 0.38, 1]}>
        <mesh>
          <sphereGeometry args={[radius * 0.66, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshBasicMaterial color="#d0ede6" side={THREE.DoubleSide} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[radius * 0.656, 3, 16, i * Math.PI / 6, 0.027, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#88b6ac" side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      <CeilingFan x={0} z={0} y={y - 0.91} radius={radius * 0.81} />
      <CeilingFan x={-w * 0.32} z={d * 0.22} y={y - 0.64} radius={radius * 0.50} blades={6} />
      <CeilingFan x={w * 0.32} z={d * 0.22} y={y - 0.64} radius={radius * 0.50} blades={6} />
      <CeilingFan x={w * 0.29} z={-d * 0.24} y={y - 0.72} radius={radius * 0.40} blades={6} />
      {[-0.37, -0.23, -0.09, 0.09, 0.23, 0.37].map((x, i) => {
        const drop = 0.85 + (i % 3) * 0.24;
        return (
          <group key={x} position={[x * w, y, -d * 0.35]}>
            <HallPiece at={[0, -drop / 2, 0]} size={[0.023, drop, 0.023]} color="#929084" />
            <mesh position={[0, -drop, 0]}>
              <sphereGeometry args={[0.14, 12, 8]} />
              <meshStandardMaterial color="#fff3d5" emissive="#fff3d5" emissiveIntensity={0.58} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

function PrayerCarpet({ w, d, floor }: { w: number; d: number; floor: number }) {
  const carpet = useMemo(() => makeCarpet(w, d), [w, d]);
  useEffect(() => () => carpet?.dispose(), [carpet]);
  return (
    <mesh position={[0, floor, 0]} rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={carpet ? "#ffffff" : "#187b91"} map={carpet} roughness={0.91} />
    </mesh>
  );
}

export function PrayerHallInterior({ w, h, d }: { w: number; h: number; d: number }) {
  const floor = -h / 2 + 0.15;
  const annexDoorWidth = Math.min(3.4, d * 0.22);
  const annexDoorHeight = Math.min(2.7, h * 0.38);
  const sideWallSegment = (d - annexDoorWidth) / 2;
  return (
    <group>
      <ambientLight intensity={0.48} color="#fff9ed" />
      <HallPiece at={[0, floor - 0.055, 0]} size={[w * 0.985, 0.10, d * 0.98]} color="#16657a" />
      <PrayerCarpet w={w * 0.985} d={d * 0.98} floor={floor} />
      <QiblaWall w={w} h={h * 0.98} d={d} floor={floor} />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (w / 2 - 0.11), 0, 0]} rotation-y={-side * Math.PI / 2}>
          {[-1, 1].map((end) => (
            <HallPiece key={`annex-door-wall-${end}`} at={[end * (d + annexDoorWidth) / 4, 0, 0]}
              size={[sideWallSegment, h, 0.20]} color="#eee9df" glow={0.11} />
          ))}
          <HallPiece
            at={[0, (h / 2 + floor + annexDoorHeight) / 2, 0]}
            size={[annexDoorWidth, h - 0.15 - annexDoorHeight, 0.20]}
            color="#eee9df"
            glow={0.11}
          />
          {[-0.32, 0.32].map((offset) => (
            <group key={offset} position={[offset * d, h * 0.23, 0.12]}>
              <HallWindow w={d * 0.19} h={h * 0.21} />
            </group>
          ))}
          <HallPiece at={[0, floor + 0.065, 0.12]} size={[d, 0.13, 0.05]} color="#777570" />
          <group position={[0, floor + annexDoorHeight / 2, 0]} rotation-y={0}>
            <GlazedPartition w={annexDoorWidth} h={annexDoorHeight} y={0} z={0} doors />
          </group>
        </group>
      ))}
      <HallCeiling w={w} d={d} y={h / 2 - 0.20} />
    </group>
  );
}

export function PrayerRoomInterior({ w, h, d, sisters = false, overlook = false, annexDoorSide }: {
  w: number; h: number; d: number; sisters?: boolean; overlook?: boolean; annexDoorSide?: -1 | 1;
}) {
  const floorY = -h / 2 + 0.08;
  const annexDoorWidth = Math.min(3.4, d * 0.4);
  const annexDoorHeight = Math.min(2.7, h * 0.68);
  const annexWallSegment = (d - annexDoorWidth) / 2;
  const rowCount = Math.max(4, Math.floor(d / 1.65));
  const rowLines = useMemo(() => {
    const items: Part[] = [];
    for (let row = 0; row <= rowCount; row++) {
      const z = -d * 0.42 + (row / rowCount) * d * 0.84;
      items.push({ p: [0, floorY + 0.07, z], s: [w * 0.88, 0.018, 0.055] });
      items.push({ p: [0, floorY + 0.068, z + 0.09], s: [w * 0.88, 0.012, 0.02] });
    }
    return items;
  }, [d, floorY, rowCount, w]);
  const windowZ = useMemo(() => [-0.3, 0.05, 0.34].map((ratio) => ratio * d), [d]);
  const lights = useMemo(
    () => [-0.28, 0, 0.28].map((ratio) => ({ p: [ratio * w, h / 2 - 0.18, 0] as Vec3, s: [Math.max(0.8, w * 0.12), 0.06, 0.26] as Vec3 })),
    [h, w],
  );

  return (
    <group>
      <mesh position={[0, floorY, 0]} receiveShadow>
        <boxGeometry args={[w * 0.96, 0.12, d * 0.96]} />
        <meshStandardMaterial color={sisters ? "#16657a" : "#0b4e89"} roughness={0.9} />
      </mesh>
      {sisters ? (
        <PrayerCarpet w={w * 0.96} d={d * 0.96} floor={floorY + 0.068} />
      ) : (
        <>
          <mesh position={[0, floorY + 0.068, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[w * 0.92, d * 0.92]} />
            <meshStandardMaterial color="#12629d" roughness={0.93} />
          </mesh>
          <Instances items={rowLines} color="#d8c89d" roughness={0.82} />
        </>
      )}

      {([-1, 1] as const).map((side) => side === annexDoorSide ? (
        <group key={`annex-wall-${side}`}>
          {[-1, 1].map((end) => (
            <mesh key={end} position={[side * (w / 2 - 0.12), 0, end * (d + annexDoorWidth) / 4]} receiveShadow>
              <boxGeometry args={[0.24, h, annexWallSegment]} />
              <meshStandardMaterial color="#eeeae2" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[side * (w / 2 - 0.12), (h / 2 + floorY + annexDoorHeight) / 2, 0]} receiveShadow>
            <boxGeometry args={[0.24, h - 0.08 - annexDoorHeight, annexDoorWidth]} />
            <meshStandardMaterial color="#eeeae2" roughness={0.9} />
          </mesh>
          <group position={[side * (w / 2 - 0.12), floorY + annexDoorHeight / 2, 0]} rotation-y={-side * Math.PI / 2}>
            <GlazedPartition w={annexDoorWidth} h={annexDoorHeight} y={0} z={0} doors />
          </group>
        </group>
      ) : (
        <mesh key={`annex-wall-${side}`} position={[side * (w / 2 - 0.12), 0, 0]} receiveShadow>
          <boxGeometry args={[0.24, h, d]} />
          <meshStandardMaterial color="#eeeae2" roughness={0.9} />
        </mesh>
      ))}
      {!overlook && (
        <mesh position={[0, 0, -d / 2 + 0.12]} receiveShadow>
          <boxGeometry args={[w, h, 0.24]} />
          <meshStandardMaterial color="#f1eee7" roughness={0.9} />
        </mesh>
      )}
      {[-1, 1].flatMap((side) =>
        windowZ.map((z, index) => (
          annexDoorSide === side && Math.abs(z) < annexDoorWidth / 2 + 0.4 ? null :
          <group key={`prayer-room-window-${side}-${index}`} position={[side * (w / 2 - 0.42), 0.1, z]}>
            <mesh>
              <boxGeometry args={[0.09, Math.min(h * 0.58, 2.6), Math.min(2, d * 0.24)]} />
              <meshStandardMaterial color="#b4d3df" emissive="#709eae" emissiveIntensity={0.12} metalness={0.16} roughness={0.25} />
            </mesh>
            <mesh position={[side * 0.07, 0, 0]}>
              <boxGeometry args={[0.12, Math.min(h * 0.58, 2.72), 0.1]} />
              <meshStandardMaterial color="#f7f3ea" roughness={0.78} />
            </mesh>
          </group>
        )),
      )}
      {!overlook && (
        <mesh position={[0, 0, -d / 2 + 0.26]}>
          <boxGeometry args={[Math.min(2, w * 0.28), Math.min(3, h * 0.68), 0.1]} />
          <meshStandardMaterial color={sisters ? "#3b4542" : "#244f79"} roughness={0.72} />
        </mesh>
      )}
      {lights.map((light, index) => (
        <mesh key={`prayer-room-light-${index}`} position={light.p}>
          <boxGeometry args={light.s} />
          <meshStandardMaterial color="#fff7dc" emissive="#fff1c4" emissiveIntensity={0.55} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}
