import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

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

function CalligraphyPlaque({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  const strokes = useMemo(() => {
    const paths: [number, number][][] = [
      [[-0.58, -0.02], [-0.4, 0.14], [-0.25, -0.08], [-0.08, 0.06], [0.08, -0.05], [0.25, 0.16], [0.43, -0.01], [0.58, 0.12]],
      [[-0.5, -0.22], [-0.3, -0.17], [-0.1, -0.27], [0.13, -0.18], [0.34, -0.25], [0.52, -0.08]],
      [[-0.16, 0.34], [-0.12, 0.2], [-0.13, 0.08]],
      [[0.2, 0.36], [0.24, 0.2], [0.22, 0.08]],
      [[0.42, 0.36], [0.46, 0.2], [0.44, 0.08]],
    ];
    return paths.map((path) =>
      new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(x, y, 0.06))),
    );
  }, []);

  return (
    <group position={position} scale={scale}>
      <mesh>
        <circleGeometry args={[0.8, 40]} />
        <meshStandardMaterial color="#d9c89f" roughness={0.72} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <ringGeometry args={[0.72, 0.78, 40]} />
        <meshStandardMaterial color="#284a6a" metalness={0.25} roughness={0.48} side={THREE.DoubleSide} />
      </mesh>
      {strokes.map((curve, index) => (
        <mesh key={`calligraphy-stroke-${index}`}>
          <tubeGeometry args={[curve, 24, 0.035, 6, false]} />
          <meshStandardMaterial color="#243e5a" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

export function PrayerHallInterior({ w, h, d }: { w: number; h: number; d: number }) {
  const floorY = -h / 2 + 0.08;
  const ceilingY = h / 2 - 0.2;
  const carpetRows = Math.max(6, Math.floor(d / 1.65));
  const carpetBands = useMemo(() => {
    const items: Part[] = [];
    for (let row = 0; row <= carpetRows; row++) {
      const z = -d * 0.43 + (row / carpetRows) * d * 0.86;
      items.push({ p: [0, floorY + 0.065, z], s: [w * 0.88, 0.018, 0.055] });
      items.push({ p: [0, floorY + 0.064, z + 0.09], s: [w * 0.88, 0.012, 0.022] });
    }
    return items;
  }, [carpetRows, d, floorY, w]);
  const ceilingLights = useMemo(() => {
    const items: Part[] = [];
    for (const x of [-w * 0.34, -w * 0.16, w * 0.16, w * 0.34]) {
      for (const z of [-d * 0.32, d * 0.32]) {
        if (Math.hypot(x, z) < 4.8) continue;
        items.push({ p: [x, ceilingY - 0.17, z], s: [2.1, 0.06, 0.36] });
      }
    }
    return items;
  }, [ceilingY, d, w]);
  const windowPositions = useMemo(
    () => [-0.34, -0.12, 0.12, 0.34].map((ratio) => ratio * d),
    [d],
  );
  const rowMarks = useMemo(
    () =>
      Array.from({ length: carpetRows + 1 }, (_, row) => ({
        x: 0,
        z: -d * 0.43 + (row / carpetRows) * d * 0.86,
      })),
    [carpetRows, d],
  );

  return (
    <group>
      <ambientLight intensity={0.3} color="#fffdf7" />
      {/* blue-green carpet with repeating prayer-row borders */}
      <mesh position={[0, floorY, 0]} receiveShadow>
        <boxGeometry args={[w * 0.96, 0.12, d * 0.96]} />
        <meshStandardMaterial color="#0b4e89" roughness={0.9} />
      </mesh>
      <mesh position={[0, floorY + 0.068, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w * 0.92, d * 0.92]} />
        <meshStandardMaterial color="#12629d" roughness={0.92} />
      </mesh>
      <Instances items={carpetBands} color="#d8c89d" roughness={0.82} />
      {rowMarks.map(({ x, z }, index) => (
        <mesh key={`carpet-motif-${index}`} position={[x, floorY + 0.078, z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.16, 0.2, 8]} />
          <meshStandardMaterial color="#ddc992" roughness={0.8} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* tall pale walls with blue-tinted windows along both sides */}
      <mesh position={[-w / 2 + 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.24, h, d]} />
        <meshStandardMaterial color="#eeeae2" roughness={0.9} />
      </mesh>
      <mesh position={[w / 2 - 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.24, h, d]} />
        <meshStandardMaterial color="#eeeae2" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0, -d / 2 + 0.12]} receiveShadow>
        <boxGeometry args={[w, h, 0.24]} />
        <meshStandardMaterial color="#f0ede6" roughness={0.9} />
      </mesh>
      {[-1, 1].flatMap((side) =>
        windowPositions.map((z, index) => (
          <group key={`hall-window-${side}-${index}`} position={[side * (w / 2 - 0.26), 0.05, z]}>
            <mesh>
              <boxGeometry args={[0.08, h * 0.5, Math.min(2.15, d * 0.16)]} />
              <meshStandardMaterial color="#b8d5dc" emissive="#739eaa" emissiveIntensity={0.12} metalness={0.16} roughness={0.26} />
            </mesh>
            <mesh position={[side * 0.055, 0, 0]}>
              <boxGeometry args={[0.12, 0.12, Math.min(2.35, d * 0.18)]} />
              <meshStandardMaterial color="#f6f3ed" roughness={0.8} />
            </mesh>
            <mesh position={[side * 0.055, 0, 0]}>
              <boxGeometry args={[0.12, h * 0.5 + 0.12, 0.1]} />
              <meshStandardMaterial color="#f6f3ed" roughness={0.8} />
            </mesh>
          </group>
        )),
      )}

      {/* qibla niche and a simple arched mihrab surround */}
      <mesh position={[0, -h * 0.13, -d / 2 + 0.28]}>
        <boxGeometry args={[2.45, Math.min(3.4, h * 0.72), 0.1]} />
        <meshStandardMaterial color="#264c75" roughness={0.75} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`mihrab-pier-${side}`} position={[side * 1.38, -h * 0.12, -d / 2 + 0.22]}>
          <boxGeometry args={[0.18, h * 0.72, 0.24]} />
          <meshStandardMaterial color="#d8c7a8" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.72, -d / 2 + 0.24]}>
        <torusGeometry args={[1.38, 0.14, 10, 32, Math.PI]} />
        <meshStandardMaterial color="#d7c291" metalness={0.24} roughness={0.56} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[1.7, -h * 0.28, -d / 2 + 0.5]} castShadow>
        <boxGeometry args={[1.05, 0.55, 1.0]} />
        <meshStandardMaterial color="#76573c" roughness={0.82} />
      </mesh>
      <mesh position={[1.7, -h * 0.07, -d / 2 + 0.5]} castShadow>
        <boxGeometry args={[1.05, 0.48, 0.78]} />
        <meshStandardMaterial color="#876443" roughness={0.82} />
      </mesh>
      <CalligraphyPlaque position={[0, h * 0.38, -d / 2 + 0.38]} scale={Math.min(1, w / 24)} />
      {[-1, 1].map((side) => (
        <group key={`prayer-time-display-${side}`} position={[side * w * 0.34, 1.55, -d / 2 + 0.32]}>
          <mesh>
            <boxGeometry args={[1.35, 1.95, 0.12]} />
            <meshStandardMaterial color="#172a40" roughness={0.5} />
          </mesh>
          {[-0.55, -0.22, 0.11, 0.44].map((line, index) => (
            <mesh key={`display-line-${index}`} position={[0, line, 0.08]}>
              <boxGeometry args={[0.96 - index * 0.08, 0.045, 0.025]} />
              <meshStandardMaterial color={index === 0 ? "#d6c291" : "#9ac4d4"} emissive="#75a7bd" emissiveIntensity={0.15} />
            </mesh>
          ))}
        </group>
      ))}

      {/* coffered white ceiling divided around an octagonal glazed lantern */}
      {[
        [-w / 4 - 2, ceilingY, 0, Math.max(0.2, w / 2 - 4), 0.24, d * 0.94],
        [w / 4 + 2, ceilingY, 0, Math.max(0.2, w / 2 - 4), 0.24, d * 0.94],
        [0, ceilingY, -d / 4 - 2, 8, 0.24, Math.max(0.2, d / 2 - 4)],
        [0, ceilingY, d / 4 + 2, 8, 0.24, Math.max(0.2, d / 2 - 4)],
      ].map((panel, index) => (
        <mesh key={`ceiling-panel-${index}`} position={[panel[0], panel[1], panel[2]]}>
          <boxGeometry args={[panel[3], panel[4], panel[5]]} />
          <meshStandardMaterial color="#f5f3ee" roughness={0.86} />
        </mesh>
      ))}
      <mesh position={[0, ceilingY - 0.12, 0]}>
        <boxGeometry args={[8.4, 0.32, 8.4]} />
        <meshStandardMaterial color="#ddd9d0" roughness={0.84} />
      </mesh>
      <mesh position={[0, ceilingY - 0.34, 0]}>
        <boxGeometry args={[7.85, 0.18, 7.85]} />
        <meshStandardMaterial color="#f4f1eb" roughness={0.8} />
      </mesh>
      <mesh position={[0, ceilingY - 0.42, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[3.55, 12]} />
        <meshBasicMaterial color="#c9e3e5" transparent opacity={0.88} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, ceilingY - 0.38, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[3.58, 0.16, 10, 32]} />
        <meshBasicMaterial color="#e4dfd3" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, ceilingY - 0.37, 0]}>
        <sphereGeometry args={[3.48, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color="#d9eff0" transparent opacity={0.28} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {Array.from({ length: 12 }, (_, index) => {
        const angle = (index / 12) * Math.PI * 2;
        return (
          <mesh
            key={`lantern-spoke-${index}`}
            position={[Math.cos(angle) * 1.8, ceilingY - 0.3, Math.sin(angle) * 1.8]}
            rotation-y={angle}
          >
            <boxGeometry args={[0.045, 0.045, 3.55]} />
            <meshStandardMaterial color="#dfe7e2" metalness={0.3} roughness={0.45} />
          </mesh>
        );
      })}
      <Instances items={ceilingLights} color="#fff5d7" emissive="#fff0c2" roughness={0.3} />

      {/* one large central fan and three smaller ceiling fans */}
      <CeilingFan x={0} z={0} y={ceilingY - 0.56} radius={3.45} blades={8} />
      <CeilingFan x={-w * 0.3} z={d * 0.22} y={ceilingY - 0.48} radius={1.9} blades={6} />
      <CeilingFan x={w * 0.3} z={d * 0.22} y={ceilingY - 0.48} radius={1.9} blades={6} />
      <CeilingFan x={0} z={-d * 0.3} y={ceilingY - 0.48} radius={1.8} blades={6} />
    </group>
  );
}

export function PrayerRoomInterior({ w, h, d }: { w: number; h: number; d: number }) {
  const floorY = -h / 2 + 0.08;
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
        <meshStandardMaterial color="#0b4e89" roughness={0.9} />
      </mesh>
      <mesh position={[0, floorY + 0.068, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w * 0.92, d * 0.92]} />
        <meshStandardMaterial color="#12629d" roughness={0.93} />
      </mesh>
      <Instances items={rowLines} color="#d8c89d" roughness={0.82} />

      <mesh position={[-w / 2 + 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.24, h, d]} />
        <meshStandardMaterial color="#eeeae2" roughness={0.9} />
      </mesh>
      <mesh position={[w / 2 - 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.24, h, d]} />
        <meshStandardMaterial color="#eeeae2" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0, -d / 2 + 0.12]} receiveShadow>
        <boxGeometry args={[w, h, 0.24]} />
        <meshStandardMaterial color="#f1eee7" roughness={0.9} />
      </mesh>
      {[-1, 1].flatMap((side) =>
        windowZ.map((z, index) => (
          <group key={`prayer-room-window-${side}-${index}`} position={[side * (w / 2 - 0.27), 0.1, z]}>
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
      <mesh position={[0, 0, -d / 2 + 0.26]}>
        <boxGeometry args={[Math.min(2, w * 0.28), Math.min(3, h * 0.68), 0.1]} />
        <meshStandardMaterial color="#244f79" roughness={0.72} />
      </mesh>
      <CalligraphyPlaque position={[0, Math.min(h * 0.34, 1.8), -d / 2 + 0.34]} scale={Math.min(0.72, w / 20)} />

      {lights.map((light, index) => (
        <mesh key={`prayer-room-light-${index}`} position={light.p}>
          <boxGeometry args={light.s} />
          <meshStandardMaterial color="#fff7dc" emissive="#fff1c4" emissiveIntensity={0.55} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}
