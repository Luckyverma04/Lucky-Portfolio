import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import Quality from "./Quality";
import Glow from "./Glow";

const LINES = [
  ["await", " queue.addBulk(", "jobs", ");"],
  ["const", " script = ", "await", " gemini.run(log);"],
  ["router", ".post(", "'/api/enquiry'", ", auth);"],
  ["const", " score = ", "await", " embed(a, b);"],
  ["prisma", ".campaign.findMany({ ", "active", " })"],
  ["export", " default ", "function", " Studio() {"],
];
const COLORS = ["#a78bfa", "#e2e8f0", "#5eead4", "#cbd5e1"];

function codeTexture(seed) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 300;
  const x = c.getContext("2d");
  x.fillStyle = "rgba(10, 14, 24, 0.92)";
  x.beginPath();
  x.roundRect(0, 0, 512, 300, 22);
  x.fill();
  x.strokeStyle = "rgba(94, 234, 212, 0.38)";
  x.lineWidth = 2;
  x.stroke();

  ["#64748b", "#94a3b8", "#5eead4"].forEach((col, i) => {
    x.fillStyle = col;
    x.beginPath();
    x.arc(28 + i * 20, 26, 5, 0, Math.PI * 2);
    x.fill();
  });

  x.font = "500 20px ui-monospace, Menlo, monospace";
  for (let i = 0; i < 5; i++) {
    const parts = LINES[(i + seed) % LINES.length];
    let px = 26;
    x.fillStyle = "rgba(148, 163, 184, 0.42)";
    x.fillText(String(i + 1), px, 78 + i * 42);
    px += 30;
    parts.forEach((p, k) => {
      x.fillStyle = COLORS[k % COLORS.length];
      x.fillText(p, px, 78 + i * 42);
      px += x.measureText(p).width;
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function CodePanel({ seed, ...props }) {
  const tex = useMemo(() => codeTexture(seed), [seed]);
  return (
    <Float speed={1.3} floatIntensity={0.35} rotationIntensity={0.12}>
      <mesh {...props}>
        <planeGeometry args={[1.75, 1.02]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </Float>
  );
}

/** Three-tier isometric systems architecture stack: Client, API/Queues, Data/AI. */
function ArchitectureStack() {
  const group = useRef();
  const pulses = [useRef(), useRef(), useRef()];

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const { x, y } = state.pointer;
    if (group.current) {
      group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, 0.52 + x * 0.25, 3, dt);
      group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, 0.14 - y * 0.15, 3, dt);
    }
    pulses.forEach((ref, i) => {
      if (!ref.current) return;
      const cycle = ((t * 0.55 + i * 0.33) % 1) * 2.1 - 1.05;
      ref.current.position.y = cycle;
    });
  });

  const layers = [
    { y: 1.05, color: "#131b2e", edge: "#5eead4", w: 2.5, d: 1.65 },
    { y: 0, color: "#101626", edge: "#a78bfa", w: 2.75, d: 1.85 },
    { y: -1.05, color: "#0b101c", edge: "#5eead4", w: 3.0, d: 2.05 },
  ];

  const pillars = [
    [-0.95, -0.55],
    [0.95, -0.55],
    [0, 0.62],
  ];

  return (
    <group ref={group} position={[0, 0.1, 0]}>
      <Glow color="#5eead4" position={[0, 0.4, -0.6]} size={5.2} opacity={0.14} />
      <Glow color="#a78bfa" position={[0, -0.6, -0.6]} size={4.8} opacity={0.12} />

      {layers.map((l, idx) => (
        <group key={idx} position={[0, l.y, 0]}>
          <RoundedBox args={[l.w, 0.12, l.d]} radius={0.04} smoothness={4}>
            <meshStandardMaterial color={l.color} roughness={0.28} metalness={0.65} />
          </RoundedBox>
          {/* Subtle glowing edge rail */}
          <mesh position={[0, 0.062, l.d / 2 - 0.04]}>
            <boxGeometry args={[l.w - 0.18, 0.018, 0.02]} />
            <meshBasicMaterial color={l.edge} transparent opacity={0.8} />
          </mesh>
          {/* Micro status dots on each tier */}
          {[-0.4, -0.25, -0.1].map((dx, k) => (
            <mesh key={k} position={[l.w / 2 - 0.35 + dx, 0.068, l.d / 2 - 0.22]}>
              <sphereGeometry args={[0.025, 12, 12]} />
              <meshBasicMaterial color={k === 0 ? l.edge : "#64748b"} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Vertical data conduits + traveling signal packets */}
      {pillars.map(([px, pz], i) => (
        <group key={i} position={[px, 0, pz]}>
          <mesh>
            <cylinderGeometry args={[0.015, 0.015, 2.15, 12]} />
            <meshBasicMaterial color="#5eead4" transparent opacity={0.28} />
          </mesh>
          <mesh ref={pulses[i]}>
            <sphereGeometry args={[0.05, 14, 14]} />
            <meshBasicMaterial color={i === 1 ? "#a78bfa" : "#5eead4"} toneMapped={false} />
          </mesh>
        </group>
      ))}

      <CodePanel seed={0} position={[-1.85, 1.45, -0.6]} rotation={[0, 0.35, 0]} />
      <CodePanel seed={3} position={[1.9, -0.15, -0.75]} rotation={[0, -0.4, 0]} scale={0.9} />
    </group>
  );
}

function Rig() {
  const { camera, pointer } = useThree();
  useFrame((_, dt) => {
    camera.position.x = THREE.MathUtils.damp(camera.position.x, 5.4 + pointer.x * 0.65, 2.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 2.2 + pointer.y * 0.35, 2.2, dt);
    camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function DeskScene() {
  return (
    <>
      <color attach="background" args={["#07090f"]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 6, 4]} intensity={1.35} />
      <pointLight position={[-3, 1.5, 2]} intensity={20} color="#5eead4" />
      <pointLight position={[3, -1, 2]} intensity={18} color="#a78bfa" />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={1.8} position={[0, 4, 4]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={2.4} color="#5eead4" position={[-5, 0, 0]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#a78bfa" position={[5, 0, 0]} rotation-y={-Math.PI / 2} scale={[4, 6, 1]} />
      </Environment>
      <ArchitectureStack />
      <Rig />
      <Quality />
    </>
  );
}
