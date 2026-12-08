import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

type Vec3 = [number, number, number];
type Part = { p: Vec3; s: Vec3; r?: number };

function Instances({
  items,
  color,
  roughness = 0.72,
  metalness = 0,
}: {
  items: Part[];
  color: string;
  roughness?: number;
  metalness?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const helper = new THREE.Object3D();
    items.forEach((item, index) => {
      helper.position.set(...item.p);
      helper.scale.set(...item.s);
      helper.rotation.set(0, item.r ?? 0, 0);
      helper.updateMatrix();
      mesh.setMatrixAt(index, helper.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [items]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </instancedMesh>
  );
}

function GymFan({ position, radius }: { position: Vec3; radius: number }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.06, 0.1, 0.6, 10]} />
        <meshStandardMaterial color="#525c61" metalness={0.72} roughness={0.35} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.2, 12, 8]} />
        <meshStandardMaterial color="#424a4f" metalness={0.62} roughness={0.35} />
      </mesh>
      {Array.from({ length: 6 }, (_, index) => {
        const angle = (index / 6) * Math.PI * 2;
        return (
          <mesh key={index} position={[Math.sin(angle) * radius * 0.48, 0, Math.cos(angle) * radius * 0.48]} rotation-y={angle}>
            <boxGeometry args={[0.17, 0.055, radius]} />
            <meshStandardMaterial color="#4b555b" metalness={0.5} roughness={0.4} />
          </mesh>
        );
      })}
    </group>
  );
}

function BasketballGoal({ end, floorY, courtLength }: { end: -1 | 1; floorY: number; courtLength: number }) {
  const boardY = floorY + 3.22;
  const boardZ = end * (courtLength / 2 + 1.55);
  const rimY = floorY + 2.62;
  const rimZ = boardZ - end * 0.82;
  const netLines = useMemo(
    () =>
      Array.from({ length: 10 }, (_, index) => {
        const angle = (index / 10) * Math.PI * 2;
        return {
          p: [Math.cos(angle) * 0.48, rimY - 0.39, rimZ + Math.sin(angle) * 0.48] as Vec3,
          s: [0.022, 0.74, 0.022] as Vec3,
          r: Math.cos(angle) * 0.1,
        };
      }),
    [rimY, rimZ],
  );

  return (
    <group>
      <mesh position={[0, boardY, boardZ]} castShadow>
        <boxGeometry args={[3.1, 1.82, 0.12]} />
        <meshStandardMaterial color="#f1f1ec" roughness={0.48} metalness={0.04} />
      </mesh>
      <mesh position={[0, boardY, boardZ + end * 0.075]}>
        <boxGeometry args={[1.15, 0.72, 0.025]} />
        <meshStandardMaterial color="#748089" roughness={0.66} />
      </mesh>
      <mesh position={[0, rimY, rimZ]} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[0.72, 0.045, 8, 24]} />
        <meshStandardMaterial color="#d9793d" metalness={0.28} roughness={0.42} />
      </mesh>
      <Instances items={netLines} color="#e8e7df" roughness={0.84} />
      <mesh position={[0, boardY + 1.12, boardZ + end * 0.02]}>
        <boxGeometry args={[0.12, 2.25, 0.12]} />
        <meshStandardMaterial color="#67727a" metalness={0.46} roughness={0.5} />
      </mesh>
      <mesh position={[0, boardY + 2.1, boardZ + end * 0.9]} rotation-x={Math.PI / 2}>
        <boxGeometry args={[0.12, Math.abs(boardZ - end * (courtLength / 2)) + 1.8, 0.12]} />
        <meshStandardMaterial color="#67727a" metalness={0.42} roughness={0.52} />
      </mesh>
    </group>
  );
}

export function GymInterior({ w, h, d }: { w: number; h: number; d: number }) {
  const floorY = -h / 2 + 0.08;
  const ceilingY = h / 2 - 0.15;
  const courtWidth = Math.min(w * 0.78, 15);
  const courtLength = Math.min(d * 0.72, 28);
  const plankCount = Math.max(18, Math.floor(d / 0.42));

  const planks = useMemo(() => {
    const items: Part[] = [];
    for (let index = 0; index < plankCount; index++) {
      const z = -d * 0.46 + ((index + 0.5) / plankCount) * d * 0.92;
      items.push({ p: [0, floorY + 0.075, z], s: [w * 0.94, 0.015, d * 0.92 / plankCount - 0.018] });
    }
    return items;
  }, [d, floorY, plankCount, w]);
  const courtLines = useMemo(() => {
    const items: Part[] = [];
    const y = floorY + 0.092;
    const side = courtWidth / 2;
    const end = courtLength / 2;
    const line = 0.055;
    items.push(
      { p: [0, y, -end], s: [courtWidth, 0.018, line] },
      { p: [0, y, end], s: [courtWidth, 0.018, line] },
      { p: [-side, y, 0], s: [line, 0.018, courtLength] },
      { p: [side, y, 0], s: [line, 0.018, courtLength] },
      { p: [0, y, 0], s: [courtWidth, 0.018, line] },
    );
    for (const endSign of [-1, 1]) {
      const keyDepth = Math.min(5.8, courtLength * 0.22);
      const keyWidth = Math.min(4.9, courtWidth * 0.38);
      const keyZ = endSign * (end - keyDepth / 2);
      items.push(
        { p: [-keyWidth / 2, y, keyZ], s: [line, 0.018, keyDepth] },
        { p: [keyWidth / 2, y, keyZ], s: [line, 0.018, keyDepth] },
        { p: [0, y, endSign * (end - keyDepth)], s: [keyWidth, 0.018, line] },
      );
    }
    return items;
  }, [courtLength, courtWidth, floorY]);
  const wallPads = useMemo(() => {
    const padHeight = 1.95;
    const padY = floorY + padHeight / 2;
    return [
      { p: [0, padY, -d / 2 + 0.17] as Vec3, s: [w, padHeight, 0.34] as Vec3 },
      { p: [0, padY, d / 2 - 0.17] as Vec3, s: [w, padHeight, 0.34] as Vec3 },
      { p: [-w / 2 + 0.17, padY, 0] as Vec3, s: [0.34, padHeight, d] as Vec3 },
      { p: [w / 2 - 0.17, padY, 0] as Vec3, s: [0.34, padHeight, d] as Vec3 },
    ];
  }, [d, floorY, h, w]);
  const acousticPanels = useMemo(() => {
    const items: Part[] = [];
    const y = floorY + 4.0;
    const panelWidth = Math.min(2.45, w / 7);
    for (let x = -w / 2 + panelWidth; x < w / 2 - panelWidth * 0.5; x += panelWidth * 1.45) {
      items.push(
        { p: [x, y, -d / 2 + 0.17], s: [panelWidth, 3.1, 0.08] },
        { p: [x, y, d / 2 - 0.17], s: [panelWidth, 3.1, 0.08] },
      );
    }
    return items;
  }, [d, floorY, h, w]);
  const windows = useMemo(() => {
    const items: Part[] = [];
    const windowY = floorY + Math.min(6.2, h * 0.68);
    const paneWidth = Math.min(2.45, w / 8);
    for (let x = -w / 2 + paneWidth * 0.75; x < w / 2 - paneWidth * 0.5; x += paneWidth * 1.45) {
      items.push(
        { p: [x, windowY, -d / 2 + 0.13], s: [paneWidth, 1.45, 0.08] },
        { p: [x, windowY, d / 2 - 0.13], s: [paneWidth, 1.45, 0.08] },
      );
    }
    for (const side of [-1, 1]) {
      for (const z of [-d * 0.3, 0, d * 0.3]) {
        items.push({ p: [side * (w / 2 - 0.13), windowY, z], s: [0.08, 1.45, 2.1] });
      }
    }
    return items;
  }, [d, floorY, h, w]);
  const trusses = useMemo(() => {
    const items: Part[] = [];
    for (let z = -d * 0.42; z <= d * 0.42; z += 4.5) {
      items.push({ p: [0, ceilingY - 0.42, z], s: [w * 0.98, 0.12, 0.16] });
      items.push(
        { p: [-w * 0.28, ceilingY - 0.76, z], s: [0.12, 0.95, 0.14], r: -0.48 },
        { p: [w * 0.28, ceilingY - 0.76, z], s: [0.12, 0.95, 0.14], r: 0.48 },
      );
    }
    return items;
  }, [ceilingY, d, w]);
  const lights = useMemo(() => {
    const items: Part[] = [];
    for (const x of [-w * 0.32, 0, w * 0.32]) {
      for (const z of [-d * 0.28, d * 0.02, d * 0.3]) {
        items.push({ p: [x, ceilingY - 0.25, z], s: [1.5, 0.06, 0.24] });
      }
    }
    return items;
  }, [ceilingY, d, w]);

  return (
    <group>
      <ambientLight intensity={0.3} color="#f5f4ef" />
      {/* polished hardwood with individual plank seams */}
      <mesh position={[0, floorY, 0]} receiveShadow>
        <boxGeometry args={[w * 0.98, 0.14, d * 0.98]} />
        <meshStandardMaterial color="#805032" roughness={0.3} metalness={0.05} />
      </mesh>
      <mesh position={[0, floorY + 0.067, 0]} receiveShadow>
        <boxGeometry args={[w * 0.95, 0.025, d * 0.95]} />
        <meshStandardMaterial color="#a8754f" roughness={0.26} metalness={0.06} />
      </mesh>
      <Instances items={planks} color="#845638" roughness={0.33} />
      <Instances items={courtLines} color="#e8e6dc" roughness={0.48} />
      <mesh position={[0, floorY + 0.1, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[2.05, 0.045, 8, 36]} />
        <meshStandardMaterial color="#e8e6dc" roughness={0.48} />
      </mesh>

      {/* tall white walls with dark impact padding around the lower perimeter */}
      <mesh position={[0, 0, -d / 2 + 0.12]} receiveShadow>
        <boxGeometry args={[w, h, 0.24]} />
        <meshStandardMaterial color="#ecebe6" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0, d / 2 - 0.12]} receiveShadow>
        <boxGeometry args={[w, h, 0.24]} />
        <meshStandardMaterial color="#ecebe6" roughness={0.88} />
      </mesh>
      <mesh position={[-w / 2 + 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.24, h, d]} />
        <meshStandardMaterial color="#ecebe6" roughness={0.88} />
      </mesh>
      <mesh position={[w / 2 - 0.12, 0, 0]} receiveShadow>
        <boxGeometry args={[0.24, h, d]} />
        <meshStandardMaterial color="#ecebe6" roughness={0.88} />
      </mesh>
      <Instances items={wallPads} color="#444a52" roughness={0.88} />
      <Instances items={acousticPanels} color="#deded9" roughness={0.9} />
      <Instances items={windows} color="#c9e0e5" roughness={0.24} metalness={0.12} />

      {/* white roof deck, exposed trusses, suspended fans and bright fixtures */}
      <mesh position={[0, ceilingY, 0]} receiveShadow>
        <boxGeometry args={[w, 0.22, d]} />
        <meshStandardMaterial color="#deded8" roughness={0.86} />
      </mesh>
      <Instances items={trusses} color="#f1f0ea" roughness={0.78} />
      <Instances items={lights} color="#fff5d8" roughness={0.3} />
      <GymFan position={[-w * 0.25, ceilingY - 0.82, -d * 0.12]} radius={1.35} />
      <GymFan position={[w * 0.2, ceilingY - 0.82, d * 0.22]} radius={1.35} />

      <BasketballGoal end={-1} floorY={floorY} courtLength={courtLength} />
      <BasketballGoal end={1} floorY={floorY} courtLength={courtLength} />
    </group>
  );
}
