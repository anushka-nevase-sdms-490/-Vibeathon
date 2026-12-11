import { Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls, RoundedBox } from "@react-three/drei";
import { Vector3 } from "three";
import type { Mesh } from "three";
import type { Suggestion, Table } from "./types";
import { hhmm, minsBetween } from "./api";

/** Real 3D model of the dining room (Three.js). Room is 10 x 6 units; tables use the same x/y % as the 2D plan. */
const W = 10, D = 6;
const pos = (t: Table): [number, number] => [(t.x / 100) * W - W / 2, (t.y / 100) * D - D / 2];
const STATUS_COL: Record<Table["view"], string> = { free: "#16a34a", soon: "#f59e0b", seated: "#dc2626", cleaning: "#94a3b8" };
const WOOD = "#c8a27a", WOOD_DARK = "#8b6a4a", CLOTH = "#fbfaf6";

function size(cap: number): { w: number; d: number; round: boolean } {
  if (cap <= 2) return { w: 0.62, d: 0.62, round: true };
  if (cap <= 4) return { w: 0.95, d: 0.68, round: false };
  if (cap <= 6) return { w: 1.25, d: 0.7, round: false };
  return { w: 1.6, d: 0.74, round: false };
}

/** Chair positions around a table, in table-local coords. */
function chairs(cap: number, w: number, d: number, round: boolean): { x: number; z: number; r: number }[] {
  if (round) return [{ x: 0, z: -d / 2 - 0.22, r: 0 }, { x: 0, z: d / 2 + 0.22, r: Math.PI }];
  const per = Math.ceil(cap / 2);
  const out: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < per; i++) {
    const x = -w / 2 + (w / per) * (i + 0.5);
    out.push({ x, z: -d / 2 - 0.22, r: 0 });
    if (out.length < cap) out.push({ x, z: d / 2 + 0.22, r: Math.PI });
  }
  return out.slice(0, cap);
}

function Chair({ x, z, r, taken }: { x: number; z: number; r: number; taken: boolean }) {
  return (
    <group position={[x, 0, z]} rotation={[0, r, 0]}>
      <mesh position={[0, 0.24, 0]} castShadow><boxGeometry args={[0.26, 0.05, 0.26]} /><meshStandardMaterial color={taken ? "#b91c1c" : "#e7e2da"} /></mesh>
      <mesh position={[0, 0.42, -0.12]} castShadow><boxGeometry args={[0.26, 0.32, 0.04]} /><meshStandardMaterial color={taken ? "#991b1b" : "#d6cfc4"} /></mesh>
      {[[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.11, lz]}><cylinderGeometry args={[0.015, 0.015, 0.22]} /><meshStandardMaterial color={WOOD_DARK} /></mesh>
      ))}
      {/* a seated guest: simple figure so the room looks alive */}
      {taken && (
        <group position={[0, 0.27, 0.02]}>
          <mesh position={[0, 0.2, 0]} castShadow><capsuleGeometry args={[0.09, 0.18, 4, 12]} /><meshStandardMaterial color="#334155" /></mesh>
          <mesh position={[0, 0.46, 0]} castShadow><sphereGeometry args={[0.08, 16, 16]} /><meshStandardMaterial color="#e0b08a" /></mesh>
        </group>
      )}
    </group>
  );
}

/** Glowing ring on the floor for "Who's next" suggestions. */
function PulseRing({ r }: { r: number }) {
  const m = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!m.current) return;
    const k = 1 + 0.12 * Math.sin(clock.elapsedTime * 3);
    m.current.scale.set(k, k, 1);
  });
  return (
    <mesh ref={m} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
      <ringGeometry args={[r, r + 0.07, 48]} /><meshBasicMaterial color="#0f766e" transparent opacity={0.85} />
    </mesh>
  );
}

function Table3D({ t, sug, selected, onSelect }: { t: Table; sug?: Suggestion; selected: boolean; onSelect: (id: number) => void }) {
  const [hover, setHover] = useState(false);
  const [x, z] = pos(t);
  const { w, d, round } = size(t.capacity);
  const col = STATUS_COL[t.view];
  const seated = t.view === "seated" ? (t.seated_size ?? 0) : 0;
  const lift = selected ? 0.08 : hover ? 0.04 : 0;
  return (
    <group position={[x, lift, z]}>
      {/* status glow on the floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        {round ? <circleGeometry args={[w / 2 + 0.32, 40]} /> : <planeGeometry args={[w + 0.62, d + 0.62]} />}
        <meshBasicMaterial color={col} transparent opacity={selected ? 0.35 : 0.18} />
      </mesh>
      {sug && <PulseRing r={Math.max(w, d) / 2 + 0.42} />}
      {/* table top + leg */}
      <group onClick={(e) => { e.stopPropagation(); onSelect(t.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}>
        {round ? (
          <mesh position={[0, 0.5, 0]} castShadow receiveShadow><cylinderGeometry args={[w / 2, w / 2, 0.05, 40]} /><meshStandardMaterial color={t.view === "cleaning" ? "#cbd5e1" : CLOTH} /></mesh>
        ) : (
          <RoundedBox args={[w, 0.05, d]} radius={0.02} position={[0, 0.5, 0]} castShadow receiveShadow><meshStandardMaterial color={t.view === "cleaning" ? "#cbd5e1" : CLOTH} /></RoundedBox>
        )}
        {/* coloured status edge under the cloth */}
        <mesh position={[0, 0.465, 0]}>{round ? <cylinderGeometry args={[w / 2 + 0.02, w / 2 + 0.02, 0.025, 40]} /> : <boxGeometry args={[w + 0.04, 0.025, d + 0.04]} />}<meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.25} /></mesh>
        <mesh position={[0, 0.24, 0]} castShadow><cylinderGeometry args={[0.04, 0.06, 0.46]} /><meshStandardMaterial color={WOOD_DARK} /></mesh>
        <mesh position={[0, 0.01, 0]}><cylinderGeometry args={[0.18, 0.18, 0.02, 24]} /><meshStandardMaterial color={WOOD_DARK} /></mesh>
        {/* centrepiece: candle (lit when seated) */}
        <mesh position={[0, 0.56, 0]}><cylinderGeometry args={[0.025, 0.025, 0.08, 12]} /><meshStandardMaterial color="#fff7e6" /></mesh>
        {seated > 0 && <pointLight position={[0, 0.66, 0]} intensity={0.35} distance={1.2} color="#ffb347" />}
        {seated > 0 && <mesh position={[0, 0.62, 0]}><sphereGeometry args={[0.018, 8, 8]} /><meshBasicMaterial color="#ffcf6b" /></mesh>}
      </group>
      {chairs(t.capacity, w, d, round).map((c, i) => <Chair key={i} {...c} taken={i < seated} />)}
    </group>
  );
}

/** Fit the room to the container on load/resize: wide boxes show the full 10m width, tall ones zoom less. */
function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const dist = aspect > 2.2 ? 8.6 : aspect > 1.6 ? 9.4 : aspect > 1.2 ? 10.8 : 13;
    camera.position.set(0, dist * 0.86, dist * 0.52); // ~60° looking down: whole room visible, still clearly 3D
    camera.lookAt(0, 0, 0.3);
  }, [camera, size.width, size.height]);
  return null;
}

/** Labels are plain DOM over the canvas; each frame we project their 3D anchor to screen pixels. */
type Label = { key: string; at: [number, number, number]; node: ReactNode };
function LabelSync({ labels, layer }: { labels: Label[]; layer: RefObject<HTMLDivElement | null> }) {
  const v = useRef(new Vector3());
  useFrame(({ camera, size }) => {
    const el = layer.current; if (!el) return;
    labels.forEach((l, i) => {
      const n = el.children[i] as HTMLElement | undefined; if (!n) return;
      v.current.set(...l.at).project(camera);
      const x = ((v.current.x + 1) / 2) * size.width, y = ((1 - v.current.y) / 2) * size.height;
      n.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      n.style.opacity = v.current.z < 1 ? "1" : "0";
    });
  });
  return null;
}
const Tag = ({ children, dark }: { children: ReactNode; dark?: boolean }) => (
  <span className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest ${dark ? "bg-gray-800/80 text-white" : "text-gray-500"}`}>{children}</span>
);

function Room() {
  const wall = "#ece7df";
  return (
    <group>
      {/* floors: wood main, light blue window bay, green patio deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[W, D]} /><meshStandardMaterial color="#e9dcc8" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-W / 2 + 1.05, 0.002, 0]} receiveShadow><planeGeometry args={[2, D - 0.2]} /><meshStandardMaterial color="#dbe9f4" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[W / 2 - 1.05, 0.002, 0]} receiveShadow><planeGeometry args={[2, D - 0.2]} /><meshStandardMaterial color="#cfe6cf" /></mesh>
      {/* walls: back + left (glass windows) + right half-height patio rail */}
      <mesh position={[0, 0.6, -D / 2 - 0.05]} receiveShadow castShadow><boxGeometry args={[W + 0.2, 1.2, 0.1]} /><meshStandardMaterial color={wall} /></mesh>
      <mesh position={[-W / 2 - 0.05, 0.6, 0]} receiveShadow><boxGeometry args={[0.1, 1.2, D]} /><meshStandardMaterial color={wall} /></mesh>
      {[-2, -0.6, 0.8, 2.2].map((zz) => (
        <mesh key={zz} position={[-W / 2 + 0.01, 0.65, zz]}><boxGeometry args={[0.02, 0.7, 1]} /><meshStandardMaterial color="#9cc9e8" transparent opacity={0.7} metalness={0.3} roughness={0.1} /></mesh>
      ))}
      <mesh position={[W / 2 + 0.03, 0.25, 0]}><boxGeometry args={[0.06, 0.5, D]} /><meshStandardMaterial color="#86a886" /></mesh>
      {/* patio plants */}
      {[-2.5, 0, 2.5].map((zz) => (
        <group key={zz} position={[W / 2 - 0.25, 0, zz]}>
          <mesh position={[0, 0.15, 0]} castShadow><cylinderGeometry args={[0.14, 0.11, 0.3, 16]} /><meshStandardMaterial color="#a16207" /></mesh>
          <mesh position={[0, 0.48, 0]} castShadow><sphereGeometry args={[0.24, 16, 16]} /><meshStandardMaterial color="#15803d" /></mesh>
        </group>
      ))}
      {/* kitchen block at the back */}
      <mesh position={[0, 0.45, -D / 2 + 0.3]} castShadow receiveShadow><boxGeometry args={[2.2, 0.9, 0.5]} /><meshStandardMaterial color="#d4d4d8" metalness={0.4} roughness={0.4} /></mesh>
      {/* bar counter + stools at the front */}
      <RoundedBox args={[3, 0.55, 0.32]} radius={0.06} position={[-0.5, 0.28, D / 2 - 0.75]} castShadow receiveShadow><meshStandardMaterial color={WOOD} /></RoundedBox>
      {[-1.7, -1.1, -0.5, 0.1, 0.7].map((xx) => (
        <mesh key={xx} position={[xx, 0.2, D / 2 - 0.4]} castShadow><cylinderGeometry args={[0.1, 0.06, 0.4, 16]} /><meshStandardMaterial color="#1f2937" /></mesh>
      ))}
      {/* entrance mat */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.2, 0.004, D / 2 - 0.2]}><planeGeometry args={[1.4, 0.35]} /><meshStandardMaterial color="#0f766e" /></mesh>
    </group>
  );
}

export default function FloorPlan3D({ tables, suggestions, selected, onSelect, now }: {
  tables: Table[]; suggestions: Suggestion[]; selected: number | null; onSelect: (id: number) => void; now: string;
}) {
  const sug = new Map(suggestions.map((s) => [s.tableId, s]));
  const layer = useRef<HTMLDivElement>(null);
  const labels: Label[] = [
    { key: "kitchen", at: [0, 1.05, -D / 2 + 0.3], node: <Tag dark>Kitchen</Tag> },
    { key: "bar", at: [-0.5, 0.75, D / 2 - 0.75], node: <Tag dark>Bar</Tag> },
    { key: "door", at: [2.2, 0.12, D / 2 - 0.2], node: <Tag dark>Entrance</Tag> },
    { key: "zw", at: [-W / 2 + 1.05, 0.05, -D / 2 + 0.55], node: <Tag>Window</Tag> },
    { key: "zm", at: [0, 0.05, -D / 2 + 0.9], node: <Tag>Main dining</Tag> },
    { key: "zp", at: [W / 2 - 1.05, 0.05, -D / 2 + 0.55], node: <Tag>Patio</Tag> },
    ...tables.map((t): Label => {
      const [x, z] = pos(t); const s = sug.get(t.id); const col = STATUS_COL[t.view];
      const left = t.view === "seated" && t.seated_until ? minsBetween(t.seated_until, now) : null;
      const sub = t.view === "seated" ? (left! < 0 ? `${-left!}m over` : `${left}m left`)
        : t.view === "soon" && t.nextBooking ? `${hhmm(t.nextBooking.start_at)} · ${t.nextBooking.party_size}p`
        : t.view === "cleaning" ? "Resetting" : `${t.capacity} seats`;
      return { key: `t${t.id}`, at: [x, 0.95, z], node: (
        <span className="flex flex-col items-center gap-0.5">
          {s && <span className="whitespace-nowrap rounded-full bg-emerald px-2 py-0.5 text-[10px] font-semibold text-white shadow">★ Next: {s.name.split(" ")[0]}</span>}
          <span className={`whitespace-nowrap rounded-md bg-white/95 px-2 py-0.5 text-center shadow-md ring-1 ${selected === t.id ? "ring-2 ring-emerald" : "ring-black/5"}`}>
            <span className="block text-[12px] font-bold leading-tight text-gray-900">{t.name}</span>
            <span className="block text-[10px] font-semibold leading-tight" style={{ color: col }}>{sub}</span>
          </span>
        </span>) };
    }),
  ];
  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl" style={{ background: "radial-gradient(80% 70% at 50% 40%, #4a3020, #1a100b)" }}>
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ position: [0, 6.4, 6.1], fov: 42 }}
        fallback={<p className="p-6 text-sm text-muted">3D needs WebGL. Switch to 2D.</p>}>
        <Suspense fallback={null}>
          <ambientLight intensity={0.65} />
          <hemisphereLight args={["#ffffff", "#d6c7b0", 0.5]} />
          <directionalLight castShadow position={[4, 9, 5]} intensity={1.2} shadow-mapSize={[1024, 1024]}>
            <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 0.1, 30]} />
          </directionalLight>
          <Room />
          {tables.map((t) => <Table3D key={t.id} t={t} sug={sug.get(t.id)} selected={selected === t.id} onSelect={onSelect} />)}
          <ContactShadows position={[0, 0.001, 0]} opacity={0.25} scale={14} blur={2.4} far={3} />
          <LabelSync labels={labels} layer={layer} />
          <FitCamera />
          <OrbitControls makeDefault enablePan={false} minDistance={3.5} maxDistance={16} minPolarAngle={0.25} maxPolarAngle={1.2} target={[0, 0, 0.3]} />
        </Suspense>
      </Canvas>
      <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {labels.map((l) => <div key={l.key} className="absolute left-0 top-0 will-change-transform" style={{ opacity: 0 }}>{l.node}</div>)}
      </div>
      <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-white/80 px-2 py-1 text-[11px] text-muted shadow-sm">Drag to rotate · scroll to zoom · click a table</div>
    </div>
  );
}
