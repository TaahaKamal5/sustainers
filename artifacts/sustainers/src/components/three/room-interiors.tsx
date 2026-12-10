import { useMemo } from "react";
import * as THREE from "three";
import type { RoomFitout } from "./room-fitout";
import type { RoomPortal } from "./iaa-interior-layout";

type Vec = [number, number, number];
type InteriorProps = { w: number; h: number; d: number; focused: boolean };
const plaster = "#e7e1d5";
const tile = "#eeebe5";
const trim = "#777572";
const wood = "#77503d";
const metal = "#b3b8b7";
const glass = "#b9d7db";

function Block({ at, size, color, roughness = 0.75, lit = false }: {
  at: Vec; size: Vec; color: string; roughness?: number; lit?: boolean;
}) {
  return (
    <mesh position={at} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} emissive={lit ? color : "#000000"} emissiveIntensity={lit ? 0.65 : 0} />
    </mesh>
  );
}

function TileGrid({ w, d, y, color }: { w: number; d: number; y: number; color: string }) {
  const vertices = useMemo(() => {
    const nx = Math.min(38, Math.max(2, Math.round(w / 0.7)));
    const nz = Math.min(38, Math.max(2, Math.round(d / 0.7)));
    const points: number[] = [];
    for (let i = 1; i < nx; i++) {
      const x = (i / nx - 0.5) * w;
      points.push(x, 0, -d / 2, x, 0, d / 2);
    }
    for (let i = 1; i < nz; i++) {
      const z = (i / nz - 0.5) * d;
      points.push(-w / 2, 0, z, w / 2, 0, z);
    }
    return new Float32Array(points);
  }, [w, d]);
  return (
    <lineSegments position={[0, y, 0]}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[vertices, 3]} /></bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={0.55} />
    </lineSegments>
  );
}

type Opening = Pick<RoomPortal, "offset" | "width" | "height">;

export function InteriorWall({ width, height, depth, opening, color }: {
  width: number; height: number; depth: number; opening?: Opening; color: string;
}) {
  if (!opening) return <Block at={[0, height / 2, 0]} size={[width, height, depth]} color={color} />;
  const left = Math.max(-width / 2, opening.offset - opening.width / 2);
  const right = Math.min(width / 2, opening.offset + opening.width / 2);
  return (
    <>
      {[[-width / 2, left], [right, width / 2]].map(([from, to]) => to > from && (
        <Block key={from} at={[(from + to) / 2, height / 2, 0]} size={[to - from, height, depth]} color={color} />
      ))}
      {height > opening.height && (
        <Block at={[(left + right) / 2, (height + opening.height) / 2, 0]}
          size={[right - left, height - opening.height, depth]} color={color} />
      )}
    </>
  );
}

function RoomShell({ w, h, d, focused, passage = false, sideOpenings = [] }: InteriorProps & {
  passage?: boolean; sideOpenings?: RoomPortal[];
}) {
  const floor = -h / 2 + 0.09;
  const ceiling = h / 2 - 0.13;
  const height = focused ? h - 0.24 : Math.min(0.52, h * 0.18);
  const lightCount = Math.max(2, Math.min(8, Math.round(d / 2.4)));
  return (
    <>
      <Block at={[0, floor - 0.03, 0]} size={[w * 0.99, 0.06, d * 0.99]} color={tile} roughness={0.24} />
      <TileGrid w={w * 0.98} d={d * 0.98} y={floor + 0.004} color="#a39e95" />
      {[-1, 1].map((side) => {
        const opening = sideOpenings.find((candidate) => candidate.side === side);
        return (
        <group key={side}>
          <group position={[side * w * 0.48, floor, 0]} rotation-y={-Math.PI / 2}>
            <InteriorWall width={d * 0.98} height={height} depth={w * 0.026} opening={opening} color={plaster} />
          </group>
          <group position={[side * w * 0.462, floor, 0]} rotation-y={-Math.PI / 2}>
            <InteriorWall width={d * 0.98} height={0.16} depth={0.05} opening={opening} color={trim} />
          </group>
          {passage && <Block at={[side * w * 0.42, floor + 0.009, 0]} size={[w * 0.043, 0.008, d * 0.98]} color={trim} roughness={0.28} />}
          {!passage && <Block at={[0, floor + height / 2, side * d * 0.48]} size={[w * 0.98, height, d * 0.026]} color={plaster} />}
        </group>
      ); })}
      {focused && (
        <>
          <pointLight position={[0, ceiling - 0.65, 0]} color="#fff5e3" intensity={26} distance={Math.max(w, d)} />
          <Block at={[0, ceiling, 0]} size={[w * 0.97, 0.12, d * 0.98]} color={plaster} />
          <Block at={[0, ceiling - 0.075, 0]} size={[w * 0.68, 0.035, d * 0.97]} color="#f5f2eb" />
          <TileGrid w={w * 0.68} d={d * 0.96} y={ceiling - 0.095} color="#a9a49b" />
          {Array.from({ length: lightCount }, (_, i) => (
            <Block key={i} at={[0, ceiling - 0.114, d * ((i + 0.5) / lightCount - 0.5)]}
              size={[Math.min(2, w * 0.32), 0.033, Math.min(0.88, d * 0.09)]} color="#fff9e9" lit />
          ))}
        </>
      )}
    </>
  );
}

export function GlazedPartition({ w, h, y, z, doors = false }: {
  w: number; h: number; y: number; z: number; doors?: boolean;
}) {
  const count = doors ? 4 : Math.max(3, Math.min(12, Math.round(w / 1.6)));
  const bar = Math.min(0.08, w / 52);
  const railLevels = doors ? [-0.5, 0.27, 0.5] : [-0.5, -0.24, 0.21, 0.5];
  return (
    <group position={[0, y, z]}>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color={glass} metalness={0.12} roughness={0.21} transparent opacity={doors ? 0.28 : 0.15} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {Array.from({ length: count + 1 }, (_, i) => (
        <Block key={i} at={[w * (i / count - 0.5), 0, 0]} size={[bar, h, bar]} color={metal} />
      ))}
      {railLevels.map((level) => (
        <Block key={level} at={[0, level * h, 0]} size={[w, bar, bar]} color={metal} />
      ))}
      {doors && [-1, 1].map((side) => (
        <Block key={side} at={[side * w * 0.055, -h * 0.12, -0.075]} size={[bar, h * 0.11, 0.045]} color="#e3ded2" />
      ))}
    </group>
  );
}

function SideDoor({ at, width, height, double = false }: { at: Vec; width: number; height: number; double?: boolean }) {
  return (
    <group position={at}>
      <Block at={[0, height / 2, 0]} size={[width + 0.1, height + 0.08, 0.08]} color="#41382f" />
      {(double ? [-1, 1] : [0]).map((side) => {
        const panel = double ? width / 2 : width;
        return (
          <group key={side} position={[side * width / 4, 0, 0]}>
            <Block at={[0, height / 2, 0.048]} size={[panel - 0.04, height, 0.038]} color={wood} />
            <Block at={[-panel * 0.11, height * 0.70, 0.075]} size={[panel * 0.34, height * 0.27, 0.025]} color="#516263" roughness={0.25} />
            <Block at={[panel * 0.30, height * 0.46, 0.08]} size={[panel * 0.15, 0.04, 0.045]} color={metal} />
          </group>
        );
      })}
    </group>
  );
}

function Screen({ at, width }: { at: Vec; width: number }) {
  return (
    <group position={at}>
      <Block at={[0, 0, 0]} size={[width, width * 0.57, 0.08]} color="#222626" />
      <Block at={[0, 0, 0.045]} size={[width * 0.93, width * 0.51, 0.022]} color="#376c9b" lit />
      {[-0.13, -0.05, 0.13].map((y) => (
        <Block key={y} at={[0, width * y, 0.06]} size={[width * 0.73, width * 0.022, 0.01]} color="#a4cce8" />
      ))}
    </group>
  );
}

function Cubbies({ at, width }: { at: Vec; width: number }) {
  const shelfHeight = 0.25;
  return (
    <group position={at}>
      <Block at={[0, 1.5 * shelfHeight, -0.12]} size={[width, shelfHeight * 3, 0.08]} color="#4b382d" />
      {[0, 1, 2, 3].map((i) => <Block key={i} at={[0, i * shelfHeight, 0.03]} size={[width, 0.045, 0.36]} color={wood} />)}
      {Array.from({ length: 6 }, (_, i) => (
        <Block key={i} at={[(i / 5 - 0.5) * width, 1.5 * shelfHeight, 0.03]} size={[0.04, shelfHeight * 3, 0.36]} color={wood} />
      ))}
    </group>
  );
}

function ArchHead({ w, h, z, floor }: { w: number; h: number; z: number; floor: number }) {
  const arch = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, h * 0.68);
    shape.quadraticCurveTo(0, h * 1.05, w / 2, h * 0.68);
    shape.lineTo(w / 2, h * 0.96);
    shape.lineTo(-w / 2, h * 0.96);
    shape.closePath();
    return shape;
  }, [w, h]);
  return (
    <mesh position={[0, floor, z]}>
      <extrudeGeometry args={[arch, { depth: 0.18, bevelEnabled: false }]} />
      <meshStandardMaterial color={plaster} />
    </mesh>
  );
}

function FoyerStairs({ w, h, d, floor }: { w: number; h: number; d: number; floor: number }) {
  const width = Math.min(1.3, w * 0.17);
  const run = Math.min(3.2, d * 0.37);
  const rise = Math.min(1.45, h * 0.35);
  const x = -w * 0.39;
  const z = d * 0.31;
  return (
    <group position={[x, floor, z]}>
      {Array.from({ length: 9 }, (_, i) => (
        <Block key={i} at={[0, (i + 1) * rise / 18, run * ((i + 0.5) / 9 - 0.5)]}
          size={[width, (i + 1) * rise / 9, run / 9 + 0.012]} color={i % 2 ? "#9a948b" : "#b5afa5"} />
      ))}
      <group position={[width / 2, rise / 2 + 0.36, 0]} rotation-y={-Math.PI / 2}>
        <group rotation-z={Math.atan2(rise, run)}>
          <GlazedPartition w={Math.hypot(rise, run)} h={0.7} y={0} z={0} />
        </group>
      </group>
    </group>
  );
}

export function HallInterior({ w, h, d, focused, fitout, portals }: InteriorProps & {
  fitout: Extract<RoomFitout, { rotation: number }>;
  portals: RoomPortal[];
}) {
  const { kind, rotation, glazedEntry, foyer, officeHall, enclosedEnd } = fitout;
  const [width, length] = rotation ? [d, w] : [w, d];
  const floor = -h / 2 + 0.09;
  const doorCount = officeHall ? 3 : kind === "women" ? 1 : Math.max(1, Math.min(5, Math.floor(length / 2.8)));
  const doorSide = officeHall ? -1 : 1;
  const doorWidth = Math.min(1.65, length * 0.69 / doorCount);
  const doorHeight = Math.min(2.6, h * 0.68);
  const rearDoorWidth = width * 0.59;
  const sideOpenings = rotation ? portals.filter((portal) => portal.axis === "z").map((portal) => ({
    ...portal, side: (-Math.sign(rotation) * portal.side) as -1 | 1, offset: portal.offset * Math.sign(rotation),
  })) : portals.filter((portal) => portal.axis === "x");
  const foyerConnection = fitout.frameFoyerConnection ? portals.find((portal) => portal.axis === "x") : undefined;
  const connectionEnd = foyerConnection ? Math.sign(rotation) * foyerConnection.side : undefined;
  return (
    <group rotation-y={rotation}>
      <RoomShell w={width} h={h} d={length} focused={focused} passage sideOpenings={sideOpenings} />
      {focused && foyerConnection && connectionEnd !== undefined && (
        <group position={[0, floor, connectionEnd * length * 0.485]}>
          <InteriorWall width={width * 0.985} height={h - 0.24} depth={0.14} color={plaster}
            opening={{ ...foyerConnection, offset: -Math.sign(rotation) * foyerConnection.offset }} />
        </group>
      )}
      {focused && enclosedEnd && (
        <Block at={[0, floor + h * 0.46, length * 0.48]} size={[width * 0.97, h * 0.92, 0.19]} color={plaster} />
      )}
      {glazedEntry && (
        <>
          <GlazedPartition w={rearDoorWidth} h={h * 0.74} y={floor + h * 0.37} z={length * 0.475} doors />
          {focused && (
            <>
              {[-1, 1].map((side) => (
                <Block key={side} at={[side * (width + rearDoorWidth) / 4, floor + h * 0.46, length * 0.475]}
                  size={[(width - rearDoorWidth) / 2, h * 0.92, 0.15]} color={plaster} />
              ))}
              <Block at={[0, floor + h * 0.83, length * 0.475]} size={[rearDoorWidth, h * 0.18, 0.15]} color={plaster} />
            </>
          )}
        </>
      )}
      {focused && Array.from({ length: doorCount }, (_, i) => {
        const offset = length * ((i + 0.5) / doorCount - 0.5) * (officeHall ? 1 : 0.74);
        if (sideOpenings.some((opening) => opening.side === doorSide && Math.abs(offset - opening.offset) < (opening.width + doorWidth) / 2)) return null;
        return (
          <group key={i} position={[doorSide * width * 0.463, floor, offset]} rotation-y={-doorSide * Math.PI / 2}>
            <SideDoor at={[0, 0, 0]} width={doorWidth} height={doorHeight} double={kind === "women" || foyer === true} />
          </group>
        );
      })}
      {(kind === "upper" || kind === "men") && (
        <>
          {focused && (kind === "upper" ? [-1, 1] : [-1]).filter((end) => end !== connectionEnd).map((end) => {
            const opening = width * (foyer ? 0.69 : 0.84);
            const z = end * length * 0.445;
            return (
              <group key={end}>
                <ArchHead w={opening} h={h - 0.18} z={z} floor={floor} />
                {[-1, 1].map((side) => (
                  <Block key={side} at={[side * (width + opening) / 4, floor + h * 0.46, z + 0.09]}
                    size={[(width - opening) / 2, h * 0.92, 0.18]} color={plaster} />
                ))}
              </group>
            );
          })}
          <Block at={[0, floor + 0.012, -length * 0.35]} size={[width * 0.88, 0.01, 0.16]} color={trim} />
        </>
      )}
      <group position={[-width * 0.45, floor, -length * 0.16]} rotation-y={Math.PI / 2}>
        {focused && kind !== "upper" && <Screen at={[0, h * 0.6, 0]} width={Math.min(2.25, length * 0.25)} />}
        {focused && kind === "women" && <Screen at={[0.25, h * 0.41, 0]} width={Math.min(0.72, length * 0.14)} />}
        {kind !== "women" && <Cubbies at={[0, 0, 0.05]} width={Math.min(2.25, length * 0.30)} />}
      </group>
      {kind === "men" && foyer && (
        <group position={[-width * 0.40, floor, -length * 0.36]} rotation-y={Math.PI / 2}>
          <Block at={[0, 0.74, 0]} size={[Math.min(1.6, length * 0.14), 0.065, 0.46]} color="#f0ece2" />
          {[-1, 1].map((side) => (
            <Block key={side} at={[side * Math.min(0.56, length * 0.05), 0.34, 0]} size={[0.065, 0.68, 0.39]} color={trim} />
          ))}
        </group>
      )}
      {kind === "upper" && foyer && (
        <group position={[-width * 0.31, floor, length * 0.32]}>
          <Block at={[0, 0.25, 0]} size={[width * 0.26, 0.40, 0.62]} color="#29455a" />
          <Block at={[0, 0.52, 0.25]} size={[width * 0.26, 0.45, 0.18]} color="#29455a" />
        </group>
      )}
      {kind === "women" && foyer && (
        <>
          <FoyerStairs w={width} h={h} d={length} floor={floor} />
          <Block at={[width * 0.19, floor + 0.02, -length * 0.24]} size={[width * 0.38, 0.03, length * 0.24]} color="#34453b" />
          {[-0.12, 0, 0.12].map((stripe) => (
            <Block key={stripe} at={[width * (0.19 + stripe), floor + 0.038, -length * 0.24]} size={[0.045, 0.005, length * 0.24]} color="#bfad85" />
          ))}
          {[0.12, 0.17].map((radius) => (
            <mesh key={radius} position={[width * 0.16, floor + 0.015, length * 0.03]} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[width * (radius - 0.007), width * radius, 40]} />
              <meshStandardMaterial color="#756853" />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}

function Workstation({ at, width, depth, teacher = false }: { at: Vec; width: number; depth: number; teacher?: boolean }) {
  const chairColor = teacher ? "#323c44" : "#416277";
  const deskHeight = teacher ? 0.76 : 0.69;
  return (
    <group position={at}>
      <Block at={[0, deskHeight, 0]} size={[width, 0.065, depth]} color={teacher ? wood : "#cbbb9f"} />
      {[-1, 1].map((side) => (
        <Block key={side} at={[side * width * 0.40, deskHeight / 2, 0]} size={[teacher ? width * 0.12 : 0.055, deskHeight, depth * 0.78]} color={teacher ? wood : metal} />
      ))}
      <Block at={[0, 0.41, depth * 0.83]} size={[width * 0.54, 0.09, depth * 0.52]} color={chairColor} />
      <Block at={[0, 0.69, depth * 1.08]} size={[width * 0.54, 0.45, 0.075]} color={chairColor} />
      <Block at={[0, 0.19, depth * 0.83]} size={[0.1, 0.38, depth * 0.43]} color={metal} />
    </group>
  );
}

export function FurnishedRoom({ w, h, d, focused, kind }: InteriorProps & { kind: "classroom" | "office" | "support" }) {
  const floor = -h / 2 + 0.09;
  const office = kind === "office";
  const cols = Math.min(3, Math.max(2, Math.floor(w / 2.4)));
  const rows = Math.min(3, Math.max(1, Math.floor(d / 2.4)));
  return (
    <>
      <RoomShell w={w} h={h} d={d} focused={focused} />
      {kind === "support" ? (
        <>
          <Cubbies at={[0, floor, -d * 0.39]} width={Math.min(2.2, w * 0.62)} />
          <Block at={[w * 0.32, floor + 0.71, -d * 0.25]} size={[w * 0.23, 1.42, Math.min(d * 0.26, 0.6)]} color={wood} />
        </>
      ) : office ? (
        <>
          <Workstation at={[w * 0.09, floor, -d * 0.11]} width={Math.min(1.85, w * 0.5)} depth={Math.min(0.86, d * 0.22)} teacher />
          <Block at={[w * 0.16, floor + 1.02, -d * 0.12]} size={[Math.min(0.56, w * 0.18), 0.34, 0.08]} color="#2b3338" />
          <Block at={[w * 0.16, floor + 0.82, -d * 0.12]} size={[0.17, 0.10, 0.16]} color="#46535a" />
          <Block at={[w * 0.34, floor + 0.65, -d * 0.37]} size={[w * 0.22, 1.3, Math.min(0.55, d * 0.14)]} color={wood} />
          <Block at={[-w * 0.30, floor + 0.25, -d * 0.15]} size={[w * 0.20, 0.42, 0.55]} color="#3f5157" />
          <Block at={[-w * 0.30, floor + 0.54, -d * 0.15 - 0.25]} size={[w * 0.20, 0.46, 0.08]} color="#3f5157" />
        </>
      ) : (
        <>
          <Block at={[0, floor + h * 0.45, -d * 0.46]} size={[w * 0.64, h * 0.26, 0.06]} color={metal} />
          <Block at={[0, floor + h * 0.45, -d * 0.454]} size={[w * 0.62, h * 0.24, 0.035]} color="#f4f4ee" roughness={0.35} />
          <Workstation at={[w * 0.28, floor, -d * 0.30]} width={Math.min(1.2, w * 0.23)} depth={Math.min(0.61, d * 0.13)} teacher />
          {Array.from({ length: cols * rows }, (_, i) => (
            <Workstation key={i} at={[w * 0.73 * (((i % cols) + 0.5) / cols - 0.5), floor, d * (-0.16 + Math.floor(i / cols) * 0.49 / rows)]}
              width={Math.min(0.92, w * 0.62 / cols)} depth={Math.min(0.59, d * 0.25 / rows)} />
          ))}
        </>
      )}
    </>
  );
}
