import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import Quality from "./Quality";
import Glow from "./Glow";
import { markHeroReady } from "../lib/ready";

const CORE_TEAL = new THREE.Color("#5eead4").multiplyScalar(1.55);
const NODE_VIOLET = new THREE.Color("#a78bfa").multiplyScalar(1.65);

/**
 * Architectural kinetic prism with delicate gimbal rings and orbiting data nodes.
 * Responds smoothly to pointer movement without visual clutter.
 */
function KineticCore() {
  const outer = useRef();
  const inner = useRef();
  const nucleus = useRef();
  const ringA = useRef();
  const ringB = useRef();

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const { x, y } = state.pointer;

    if (outer.current) {
      outer.current.rotation.y = THREE.MathUtils.damp(outer.current.rotation.y, t * 0.14 + x * 0.45, 3, dt);
      outer.current.rotation.x = THREE.MathUtils.damp(outer.current.rotation.x, t * 0.08 - y * 0.35, 3, dt);
    }
    if (inner.current) {
      inner.current.rotation.y = THREE.MathUtils.damp(inner.current.rotation.y, -t * 0.2 + x * 0.3, 3, dt);
      inner.current.rotation.z = Math.sin(t * 0.35) * 0.12;
    }
    if (nucleus.current) {
      nucleus.current.rotation.y = t * 0.5;
      const s = 0.96 + Math.sin(t * 2) * 0.06;
      nucleus.current.scale.setScalar(s);
    }
    if (ringA.current) {
      ringA.current.rotation.z = t * 0.22;
    }
    if (ringB.current) {
      ringB.current.rotation.z = -t * 0.16;
    }
  });

  return (
    <group>
      <Glow color="#5eead4" position={[0, 0, -1.2]} size={5.8} opacity={0.16} />
      <Glow color="#a78bfa" position={[0.4, -0.3, -1.4]} size={4.4} opacity={0.12} />

      <Float speed={1.5} rotationIntensity={0.08} floatIntensity={0.35}>
        <group ref={outer}>
          {/* Outer precision geodesic wireframe */}
          <mesh>
            <icosahedronGeometry args={[1.42, 1]} />
            <meshBasicMaterial color="#5eead4" wireframe transparent opacity={0.2} />
          </mesh>

          {/* Inner smoked-glass core */}
          <mesh ref={inner}>
            <icosahedronGeometry args={[0.96, 0]} />
            <meshStandardMaterial color="#0e1424" roughness={0.14} metalness={0.86} envMapIntensity={1.25} />
          </mesh>

          {/* Subtle luminous heart */}
          <mesh ref={nucleus}>
            <octahedronGeometry args={[0.34, 0]} />
            <meshBasicMaterial color={CORE_TEAL} wireframe transparent opacity={0.75} toneMapped={false} />
          </mesh>
        </group>
      </Float>

      {/* Primary telemetry gimbal ring */}
      <group rotation={[0.58, 0.28, 0]}>
        <group ref={ringA}>
          <mesh>
            <torusGeometry args={[2.05, 0.008, 8, 180]} />
            <meshBasicMaterial color="#5eead4" transparent opacity={0.42} />
          </mesh>
          <mesh position={[2.05, 0, 0]}>
            <sphereGeometry args={[0.048, 16, 16]} />
            <meshBasicMaterial color={CORE_TEAL} toneMapped={false} />
          </mesh>
          <mesh position={[-2.05, 0, 0]}>
            <sphereGeometry args={[0.032, 12, 12]} />
            <meshBasicMaterial color="#cbd5e1" />
          </mesh>
        </group>
      </group>

      {/* Secondary orthogonal gimbal ring */}
      <group rotation={[-0.62, -0.42, 0.35]}>
        <group ref={ringB}>
          <mesh>
            <torusGeometry args={[2.48, 0.006, 8, 180]} />
            <meshBasicMaterial color="#a78bfa" transparent opacity={0.3} />
          </mesh>
          <mesh position={[0, 2.48, 0]}>
            <sphereGeometry args={[0.044, 16, 16]} />
            <meshBasicMaterial color={NODE_VIOLET} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Signals the loader once the first hero frames have rendered. */
function ReadySignal() {
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current === 3) markHeroReady();
  });
  return null;
}

function Rig() {
  const { camera, pointer } = useThree();
  useFrame((_, dt) => {
    camera.position.x = THREE.MathUtils.damp(camera.position.x, pointer.x * 0.35, 2.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 0.15 + pointer.y * 0.22, 2.2, dt);
    camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function HeroScene({ mobile }) {
  return (
    <>
      <color attach="background" args={["#07090f"]} />
      <ambientLight intensity={0.28} />
      <directionalLight position={[4, 5, 5]} intensity={1.4} color="#f8fafc" />
      <pointLight position={[-4, 1.5, 2]} intensity={24} color="#5eead4" />
      <pointLight position={[4, -1.5, 2]} intensity={22} color="#a78bfa" />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={1.8} position={[0, 4, 4]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={2.6} color="#5eead4" position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={2.4} color="#a78bfa" position={[5, 0, 2]} rotation-y={-Math.PI / 2} scale={[4, 6, 1]} />
      </Environment>

      <group position={mobile ? [0, 0.35, -0.5] : [1.45, 0.1, -0.3]} scale={mobile ? 0.62 : 0.92}>
        <KineticCore />
      </group>

      <Sparkles count={28} scale={[11, 6, 4]} size={1.6} speed={0.25} color="#99f6e4" opacity={0.42} />
      <Rig />
      <Quality />
      <ReadySignal />
    </>
  );
}
