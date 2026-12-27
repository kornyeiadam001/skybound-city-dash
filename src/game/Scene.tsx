import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { COINS_PER_GROUP, COIN_STEP, step, type Game } from "./rules";

const TINTS = ["#ecd9b0", "#dba488", "#c98f70", "#f2e6cc", "#bcc8d8", "#d9c5a2"].map((c) => new THREE.Color(c));
const SKIN = "#f2c29b";
const SUIT = "#2f63e0";

function facadeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  x.fillStyle = "#ffffff";
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      x.fillStyle = Math.random() < 0.25 ? "#9fc4e8" : "#5d7fa6";
      x.fillRect(i * 64 + 14, j * 64 + 12, 36, 40);
      x.fillStyle = "rgba(255,255,255,0.35)";
      x.fillRect(i * 64 + 14, j * 64 + 12, 36, 6);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roadTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#4a4f5c";
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = "#8d919c";
  x.fillRect(0, 0, 14, 128);
  x.fillRect(114, 0, 14, 128);
  x.fillStyle = "#f4d35e";
  x.fillRect(61, 20, 6, 70);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 25);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Props {
  game: RefObject<Game>;
  playing: RefObject<boolean>;
  keys: RefObject<{ x: number; y: number }>;
  onFrame: (g: Game) => void;
  onReady: () => void;
}

export function Scene({ game, playing, keys, onFrame, onReady }: Props) {
  const { camera } = useThree();
  const buildings = useRef<THREE.InstancedMesh>(null);
  const coins = useRef<THREE.InstancedMesh>(null);
  const player = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const ready = useRef(false);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const count = game.current.buildings.length;
  const coinCount = game.current.coins.length * COINS_PER_GROUP;

  const boxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const road = useMemo(roadTexture, []);
  const facade = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ map: facadeTexture() });
    // Tile the windows by each building's real size instead of stretching them.
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        #ifdef USE_INSTANCING
          vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          float hs = abs(normal.x) > 0.5 ? isc.z : isc.x;
          vMapUv = abs(normal.y) > 0.5 ? vec2(0.02) : uv * vec2(hs, isc.y) / 12.0;
        #endif`,
      );
    };
    return m;
  }, []);

  useLayoutEffect(() => {
    const m = buildings.current;
    if (!m) return;
    for (let i = 0; i < count; i++) m.setColorAt(i, TINTS[0]!);
  }, [count]);

  useFrame((state, delta) => {
    const g = game.current;
    const dt = Math.min(delta, 0.05);
    if (playing.current) {
      step(g, dt, keys.current.x, keys.current.y);
      road.offset.y += (g.speed * dt) / 28;
    }
    const t = state.clock.elapsedTime;

    const bm = buildings.current;
    if (bm) {
      g.buildings.forEach((b, i) => {
        dummy.position.set(b.x, 0, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        bm.setMatrixAt(i, dummy.matrix);
        bm.setColorAt(i, TINTS[b.tint] ?? TINTS[0]!);
      });
      bm.instanceMatrix.needsUpdate = true;
      if (bm.instanceColor) bm.instanceColor.needsUpdate = true;
    }
    const cm = coins.current;
    if (cm) {
      let i = 0;
      for (const c of g.coins)
        for (let j = 0; j < COINS_PER_GROUP; j++) {
          dummy.position.set(c.x, c.y, c.z - j * COIN_STEP);
          dummy.rotation.set(Math.PI / 2, 0, t * 3 + j);
          dummy.scale.setScalar(c.taken[j] ? 0 : 1);
          dummy.updateMatrix();
          cm.setMatrixAt(i++, dummy.matrix);
        }
      cm.instanceMatrix.needsUpdate = true;
    }
    const p = player.current;
    if (p) {
      p.position.set(g.px, g.py + Math.sin(t * 3) * 0.12, 0);
      p.rotation.set((g.ty - g.py) * 0.04, 0, -g.bank);
    }
    const flap = Math.sin(t * 7) * 0.35;
    if (wingL.current) wingL.current.rotation.z = 0.15 + flap;
    if (wingR.current) wingR.current.rotation.z = -0.15 - flap;

    camera.position.set(g.px * 0.8, g.py + 3.6, 10);
    camera.lookAt(g.px * 0.9, g.py - 1.5, -25);
    onFrame(g);
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return (
    <>
      <fog attach="fog" args={["#c4e4ff", 110, 300]} />
      <hemisphereLight args={["#e6f4ff", "#8d7f6d", 1.7]} />
      <directionalLight position={[40, 70, 30]} intensity={2.4} color="#fff3d6" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -150]}>
        <planeGeometry args={[600, 700]} />
        <meshLambertMaterial color="#6f7684" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -150]}>
        <planeGeometry args={[28, 700]} />
        <meshLambertMaterial map={road} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>

      <instancedMesh ref={buildings} args={[boxGeo, facade, count]} frustumCulled={false} />
      <instancedMesh ref={coins} args={[undefined, undefined, coinCount]} frustumCulled={false}>
        <cylinderGeometry args={[0.75, 0.75, 0.18, 20]} />
        <meshLambertMaterial color="#ffc928" emissive="#b36b00" emissiveIntensity={0.6} />
      </instancedMesh>

      {[
        [-90, 95, -260, 1.2],
        [60, 110, -270, 1],
        [130, 80, -250, 0.8],
        [-20, 125, -280, 0.9],
        [-150, 70, -240, 0.7],
      ].map(([x, y, z, s], i) => (
        <mesh key={i} position={[x!, y!, z!]} scale={[38 * s!, 9 * s!, 14 * s!]}>
          <sphereGeometry args={[1, 16, 10]} />
          <meshBasicMaterial color="#ffffff" fog={false} />
        </mesh>
      ))}

      <group ref={player}>
        {/* body, flying head first toward the city */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.36, 0.7, 6, 14]} />
          <meshLambertMaterial color={SUIT} />
        </mesh>
        <mesh position={[0, 0.12, -0.95]}>
          <sphereGeometry args={[0.34, 18, 14]} />
          <meshLambertMaterial color={SKIN} />
        </mesh>
        <mesh position={[0, 0.24, -0.9]} scale={[1.05, 0.8, 1.05]}>
          <sphereGeometry args={[0.33, 18, 14]} />
          <meshLambertMaterial color="#6b3f22" />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * 0.85, 0.02, -0.45]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.12, 0.85, 4, 10]} />
              <meshLambertMaterial color={SUIT} />
            </mesh>
            <mesh position={[s * 1.42, 0.02, -0.45]}>
              <sphereGeometry args={[0.13, 10, 8]} />
              <meshLambertMaterial color={SKIN} />
            </mesh>
            <mesh position={[s * 0.2, -0.05, 0.95]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.16, 0.8, 4, 10]} />
              <meshLambertMaterial color={SUIT} />
            </mesh>
            <mesh position={[s * 0.2, -0.02, 1.6]} scale={[1, 1.5, 0.8]}>
              <sphereGeometry args={[0.2, 12, 10]} />
              <meshLambertMaterial color="#f4f4f4" />
            </mesh>
          </group>
        ))}
        <group ref={wingL} position={[-0.25, 0.3, -0.3]}>
          <Wing dir={-1} />
        </group>
        <group ref={wingR} position={[0.25, 0.3, -0.3]}>
          <Wing dir={1} />
        </group>
      </group>
    </>
  );
}

function Wing({ dir }: { dir: number }) {
  // Overlapping feathers that get shorter toward the tip.
  return (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[dir * (0.35 + i * 0.5), 0.02 * i, 0.12 + i * 0.05]} rotation={[0, dir * -0.25, 0]}>
          <boxGeometry args={[0.62, 0.05, 1.1 - i * 0.15]} />
          <meshLambertMaterial color={i % 2 ? "#eef2f7" : "#ffffff"} />
        </mesh>
      ))}
    </>
  );
}
