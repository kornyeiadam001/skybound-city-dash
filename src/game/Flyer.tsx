import { useMemo, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const SKIN = "#f6c9a0";
const HOODIE = "#2a6bf0";
const HOODIE_DARK = "#1c4fc0";
const JEANS = "#3d5c9c";
const CAP = "#e8372c";
const HAIR = "#f2c14e";
const WHITE = "#f8f8f8";
const X: [number, number, number] = [Math.PI / 2, 0, 0]; // lays a capsule along the flight direction
const Z: [number, number, number] = [0, 0, Math.PI / 2]; // lays a capsule sideways

type V3 = [number, number, number];
const O: V3 = [0, 0, 0];
const ONE: V3 = [1, 1, 1];
function Part({ p = O, r = O, s = ONE, c, rough = 0.7, children }: { p?: V3; r?: V3; s?: V3; c: string; rough?: number; children: ReactNode }) {
  return (
    <mesh position={p} rotation={r} scale={s} castShadow>
      {children}
      <meshStandardMaterial color={c} roughness={rough} />
    </mesh>
  );
}

// A cartoon kid flying head first: cap, hoodie, jeans and sneakers, seen mostly from behind and above.
export function Flyer({ wingL, wingR }: { wingL: RefObject<THREE.Group | null>; wingR: RefObject<THREE.Group | null> }) {
  return (
    <>
      {/* hoodie, hem, hood and hips */}
      <Part r={X} s={[1.3, 1, 0.9]} c={HOODIE}><capsuleGeometry args={[0.38, 0.6, 8, 20]} /></Part>
      <Part p={[0, 0, 0.5]} r={X} s={[1.32, 1, 0.92]} c={WHITE}><cylinderGeometry args={[0.38, 0.38, 0.12, 20]} /></Part>
      <Part p={[0, 0.2, -0.55]} s={[1.25, 0.6, 1]} c={HOODIE_DARK}><sphereGeometry args={[0.32, 20, 14]} /></Part>
      <Part p={[0, -0.02, 0.68]} r={X} s={[1.2, 1, 0.85]} c={JEANS}><capsuleGeometry args={[0.34, 0.15, 6, 16]} /></Part>

      {/* big head with a cap, blond hair and ears */}
      <Part p={[0, 0.16, -1.05]} c={SKIN} rough={0.55}><sphereGeometry args={[0.46, 28, 20]} /></Part>
      <Part p={[0, 0.12, -0.96]} s={[1.04, 0.96, 1]} c={HAIR} rough={0.8}><sphereGeometry args={[0.47, 24, 18]} /></Part>
      <Part p={[0, 0.2, -1.03]} r={[0.3, 0, 0]} c={CAP} rough={0.6}><sphereGeometry args={[0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} /></Part>
      <Part p={[0, 0.3, -1.5]} r={[-0.25, 0, 0]} s={[1, 1, 1.25]} c="#c22a22" rough={0.6}><cylinderGeometry args={[0.32, 0.32, 0.05, 24]} /></Part>
      <Part p={[0, 0.69, -0.9]} c={WHITE}><sphereGeometry args={[0.06, 10, 8]} /></Part>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Part p={[s * 0.45, 0.1, -1.05]} c={SKIN}><sphereGeometry args={[0.09, 10, 8]} /></Part>
          <Part p={[s * 0.17, 0.2, -1.46]} c="#1d2330" rough={0.3}><sphereGeometry args={[0.06, 10, 8]} /></Part>
          {/* arm: sleeve, cuff, forearm, hand */}
          <Part p={[s * 0.72, 0.02, -0.42]} r={Z} c={HOODIE}><capsuleGeometry args={[0.15, 0.5, 6, 14]} /></Part>
          <Part p={[s * 1.06, 0.02, -0.42]} r={Z} c={WHITE}><cylinderGeometry args={[0.16, 0.16, 0.1, 14]} /></Part>
          <Part p={[s * 1.25, 0.02, -0.44]} r={Z} c={SKIN}><capsuleGeometry args={[0.1, 0.25, 6, 12]} /></Part>
          <Part p={[s * 1.5, 0.02, -0.46]} c={SKIN}><sphereGeometry args={[0.15, 14, 10]} /></Part>
          {/* leg: jeans, turned-up cuff, sneaker with a white sole */}
          <Part p={[s * 0.22, -0.04, 1.08]} r={X} c={JEANS}><capsuleGeometry args={[0.18, 0.7, 6, 14]} /></Part>
          <Part p={[s * 0.22, -0.04, 1.5]} r={X} c="#8fb0e6"><cylinderGeometry args={[0.2, 0.2, 0.12, 14]} /></Part>
          <Part p={[s * 0.22, -0.02, 1.78]} r={X} s={[1, 1, 0.85]} c={CAP} rough={0.5}><capsuleGeometry args={[0.19, 0.3, 6, 14]} /></Part>
          <Part p={[s * 0.22, 0.15, 1.8]} c={WHITE} rough={0.5}><boxGeometry args={[0.38, 0.09, 0.7]} /></Part>
        </group>
      ))}
      <group ref={wingL} position={[-0.25, 0.32, -0.3]}><Wing dir={-1} /></group>
      <group ref={wingR} position={[0.25, 0.32, -0.3]}><Wing dir={1} /></group>
    </>
  );
}

function Wing({ dir }: { dir: number }) {
  // Long flight feathers fan from pointing back (near the body) to pointing out (at the tip),
  // with a shorter second row on top. All feathers of a wing are merged into one shape.
  const feathers = useMemo(() => {
    const base = new THREE.SphereGeometry(1, 12, 8);
    const o = new THREE.Object3D();
    const pivot = new THREE.Matrix4();
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const len = 1 + Math.sin(t * Math.PI * 0.8) * 1.2;
      pivot.makeRotationY(dir * t * 1.3).setPosition(dir * (0.15 + t * 2), -0.02, 0);
      for (const [y, z, sx, sy, sz] of [
        [0, len / 2, 0.2, 0.035, len / 2],
        [0.06, len * 0.28, 0.22, 0.04, len * 0.3],
      ] as const) {
        o.position.set(0, y, z);
        o.scale.set(sx, sy, sz);
        o.updateMatrix();
        parts.push(base.clone().applyMatrix4(o.matrix).applyMatrix4(pivot));
      }
    }
    return mergeGeometries(parts);
  }, [dir]);
  return (
    <>
      <mesh position={[dir * 1.1, 0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.13, 2, 6, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={0.65} />
      </mesh>
      <mesh geometry={feathers} castShadow>
        <meshStandardMaterial color="#fbfcfe" roughness={0.65} />
      </mesh>
    </>
  );
}
