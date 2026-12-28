import { Environment } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Suspense, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import sky from "@/assets/sky.hdr.asset.json";
import { Flyer } from "./Flyer";
import { COINS_PER_GROUP, COIN_STEP, SPAN, step, type Game } from "./rules";

// Tints 0-3 are stone and brick fronts, 4-5 are glass towers.
const TINTS = ["#ffd166", "#ef7b5a", "#5cc6b6", "#7fb0f5", "#d6e6f7", "#cdeee8"].map((c) => new THREE.Color(c));
const CONCRETE = new THREE.Color("#a3a8b0");
const CAR_COLORS = ["#e23b3b", "#f5c518", "#f4f4f4", "#2f7de0", "#3bb273", "#f08a24"].map((c) => new THREE.Color(c));
const CAR_GLASS = new THREE.Color("#1c2530");
const LEAVES = ["#4f9d3a", "#62b14a", "#3f8a35"].map((c) => new THREE.Color(c));
const TRIM = new THREE.Color("#f6f0e4");
const BRICK = new THREE.Color("#a04c3a");
const ROOFS = ["#c8553d", "#56627c", "#8a4b3a"].map((c) => new THREE.Color(c));
const SUN = new THREE.Vector3(35, 70, 30);
const TILE = 12; // world units covered by one facade texture
const TREES = 40;
const CARS = 24;
const LANES = [-10.5, -3.5, 3.5, 10.5];
const wrap = (z: number) => ((((z + 300) % SPAN) + SPAN) % SPAN) - 300;

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}
function texture(c: HTMLCanvasElement, color: boolean) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function speckle(x: CanvasRenderingContext2D, size: number, n: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * alpha})`;
    x.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
}

// Each facade is two images: the colors, and a surface map (green = roughness, blue = metalness)
// that makes the glass mirror the sky while the wall stays matt.
function stoneFacade() {
  const N = 1024;
  const C = 256; // one floor with one window
  const [c, x] = canvas(N);
  const [sc, s] = canvas(N);
  x.fillStyle = "#ffffff";
  x.fillRect(0, 0, N, N);
  speckle(x, N, 6000, 0.05);
  x.fillStyle = "rgba(0,0,0,0.07)"; // plaster courses
  for (let y = 0; y < N; y += 32) x.fillRect(0, y, N, 2);
  s.fillStyle = "rgb(0,225,0)";
  s.fillRect(0, 0, N, N);
  // Draws on the colors and on the surface map. Red in the surface map means
  // "keep your own color": the wall takes the building's tint, the details do not.
  const box = (fill: string | CanvasGradient, surf: string, px: number, py: number, w: number, h: number, r: number | number[] = 0) => {
    for (const [ctx, f] of [[x, fill], [s, surf]] as const) {
      ctx.fillStyle = f;
      ctx.beginPath();
      ctx.roundRect(px, py, w, h, r);
      ctx.fill();
    }
  };
  const shade = (px: number, py: number, w: number, h: number) => {
    x.fillStyle = "rgba(0,0,0,0.22)";
    x.fillRect(px, py, w, h);
  };
  const WHITE = "#fbf6ea";
  const TRIM_S = "rgb(255,210,0)";
  const PAINT_S = "rgb(255,170,0)";
  const GLASS_S = "rgb(255,40,140)";
  const SHUTTERS = ["#2f7d6b", "#c8553d", "#3b5ba9", "#7a4a2b"];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const px = i * C;
      const py = j * C;
      box(WHITE, TRIM_S, px, py, C, 12); // floor band
      shade(px, py + 12, C, 6);
      const arch = (i + j) % 2 === 0;
      box(WHITE, TRIM_S, px + 70, py + 48, 116, 168, arch ? [46, 46, 0, 0] : 4);
      const g = x.createLinearGradient(0, py + 58, 0, py + 206);
      g.addColorStop(0, "#a6e0ff");
      g.addColorStop(1, "#2f86d8");
      box(g, GLASS_S, px + 80, py + 58, 96, 148, arch ? [38, 38, 0, 0] : 2);
      x.fillStyle = "rgba(255,255,255,0.4)"; // glint
      x.beginPath();
      x.moveTo(px + 86, py + 160);
      x.lineTo(px + 132, py + 72);
      x.lineTo(px + 152, py + 72);
      x.lineTo(px + 86, py + 196);
      x.fill();
      box(WHITE, TRIM_S, px + 125, py + 58, 6, 148);
      box(WHITE, TRIM_S, px + 80, py + 128, 96, 6);
      if (i % 2) {
        for (const sx of [36, 190]) {
          box(SHUTTERS[j]!, PAINT_S, px + sx, py + 56, 30, 158, 3);
          for (let k = 0; k < 10; k++) shade(px + sx + 3, py + 66 + k * 15, 24, 3);
        }
      } else if (j % 2) {
        box("#3f9d4a", PAINT_S, px + 70, py + 198, 116, 20, 9); // flower box
        for (let k = 0; k < 7; k++) box(k % 2 ? "#ff5a7a" : "#ffd23f", PAINT_S, px + 76 + k * 15, py + 196, 10, 10, 5);
      }
      box(WHITE, TRIM_S, px + 60, py + 216, 136, 12, 3); // sill
      shade(px + 62, py + 228, 132, 6);
    }
  return [texture(c, true), texture(sc, false)] as const;
}
function glassFacade() {
  const [c, x] = canvas(512);
  const [sc, s] = canvas(512);
  s.fillStyle = "rgb(0,120,110)";
  s.fillRect(0, 0, 512, 512);
  x.fillStyle = "#e9eef4";
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const g = x.createLinearGradient(0, j * 64, 0, j * 64 + 64);
      const k = Math.random() * 30;
      g.addColorStop(0, `rgb(${95 + k},${150 + k},${205 + k})`);
      g.addColorStop(1, `rgb(${40 + k},${85 + k},${140 + k})`);
      x.fillStyle = g;
      x.fillRect(i * 64 + 3, j * 64 + 4, 58, 56);
      x.fillStyle = "rgba(255,255,255,0.28)"; // glint
      x.beginPath();
      x.moveTo(i * 64 + 6, j * 64 + 44);
      x.lineTo(i * 64 + 34, j * 64 + 6);
      x.lineTo(i * 64 + 46, j * 64 + 6);
      x.lineTo(i * 64 + 6, j * 64 + 58);
      x.fill();
      s.fillStyle = "rgb(0,14,240)";
      s.fillRect(i * 64 + 3, j * 64 + 4, 58, 56);
    }
  return [texture(c, true), texture(sc, false)] as const;
}
function roadTexture() {
  const [c, x] = canvas(256);
  x.fillStyle = "#3f434c";
  x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 4000, 0.12);
  x.fillStyle = "#b9bcc4"; // kerbs
  x.fillRect(0, 0, 10, 256);
  x.fillRect(246, 0, 10, 256);
  x.fillStyle = "#f2c94c"; // double centre line
  x.fillRect(123, 0, 3, 256);
  x.fillRect(130, 0, 3, 256);
  x.fillStyle = "#eef0f3"; // lane dashes
  x.fillRect(66, 30, 4, 110);
  x.fillRect(186, 30, 4, 110);
  const t = texture(c, true);
  t.repeat.set(1, 25);
  return t;
}
function pavementTexture() {
  const [c, x] = canvas(128);
  x.fillStyle = "#a4a8b0";
  x.fillRect(0, 0, 128, 128);
  speckle(x, 128, 1500, 0.1);
  x.strokeStyle = "rgba(0,0,0,0.18)";
  x.strokeRect(0.5, 0.5, 64, 64);
  x.strokeRect(64.5, 64.5, 64, 64);
  const t = texture(c, true);
  t.repeat.set(100, 116);
  return t;
}

function awningTexture() {
  const [c, x] = canvas(64);
  x.fillStyle = "#fbf6ea";
  x.fillRect(0, 0, 64, 64);
  x.fillStyle = "#e23b3b";
  x.fillRect(0, 0, 64, 32);
  const t = texture(c, true);
  t.repeat.set(1, 5);
  return t;
}
// A pitched roof: 1 wide, 1 high, 1 long, ridge along the street.
function roofGeometry() {
  const A = [-0.5, 0, 0.5], B = [0.5, 0, 0.5], C = [0, 1, 0.5], D = [-0.5, 0, -0.5], E = [0.5, 0, -0.5], F = [0, 1, -0.5];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([A, B, C, E, D, F, D, A, C, D, C, F, B, E, F, B, F, C].flat(), 3));
  g.computeVertexNormals();
  return g;
}

const SIGN_ASPECT = 2.4;
function signTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024 / SIGN_ASPECT;
  const x = c.getContext("2d")!;
  const bg = x.createLinearGradient(0, 0, 0, c.height);
  bg.addColorStop(0, "#0d2a6b");
  bg.addColorStop(1, "#071538");
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = "#ffffff";
  x.lineWidth = 8;
  x.strokeRect(8, 8, c.width - 16, c.height - 16);
  x.textBaseline = "middle";
  x.textAlign = "center";
  // Two lines, the name shrunk if needed so it always fits the panel.
  let size = 200;
  do x.font = `900 ${size}px system-ui, Arial, sans-serif`;
  while (x.measureText("KORNYEI").width > c.width - 90 && (size -= 6) > 60);
  x.fillStyle = "#ffffff";
  x.fillText("KORNYEI", c.width / 2, c.height * 0.36);
  x.font = "700 118px system-ui, Arial, sans-serif";
  x.fillStyle = "#7fd4ff";
  x.fillText("Tech Inc", c.width / 2, c.height * 0.76);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function facadeMaterial([map, surface]: readonly [THREE.Texture, THREE.Texture]) {
  const m = new THREE.MeshStandardMaterial({ map, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1 });
  // Tile the windows by each building's real size instead of stretching them.
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      "#include <uv_vertex>",
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec2 tuv = uv * vec2(abs(normal.x) > 0.5 ? isc.z : isc.x, isc.y) / ${TILE.toFixed(1)};
        #ifdef USE_MAP
          vMapUv = tuv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = tuv;
        #endif
        #ifdef USE_METALNESSMAP
          vMetalnessMapUv = tuv;
        #endif
      #endif`,
    );
    // Red in the surface map keeps a detail's own color instead of the building's tint.
    s.fragmentShader = s.fragmentShader.replace(
      "#include <color_fragment>",
      `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        #ifdef USE_ROUGHNESSMAP
          diffuseColor *= mix(vColor, vec4(1.0), texture2D(roughnessMap, vRoughnessMapUv).r);
        #else
          diffuseColor *= vColor;
        #endif
      #endif`,
    );
  };
  return m;
}

interface Props {
  game: RefObject<Game>;
  playing: RefObject<boolean>;
  keys: RefObject<{ x: number; y: number }>;
  onFrame: (g: Game) => void;
  onReady: () => void;
}

export function Scene({ game, playing, keys, onFrame, onReady }: Props) {
  const stone = useRef<THREE.InstancedMesh>(null);
  const glass = useRef<THREE.InstancedMesh>(null);
  const extras = useRef<THREE.InstancedMesh>(null);
  const roofs = useRef<THREE.InstancedMesh>(null);
  const awnings = useRef<THREE.InstancedMesh>(null);
  const coins = useRef<THREE.InstancedMesh>(null);
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const cars = useRef<THREE.InstancedMesh>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const player = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const signs = useRef<(THREE.Group | null)[]>([]);
  const signMap = useMemo(signTexture, []);
  const ready = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  const count = game.current.buildings.length;
  const coinCount = game.current.coins.length * COINS_PER_GROUP;

  const boxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const roofGeo = useMemo(roofGeometry, []);
  const awning = useMemo(awningTexture, []);
  const road = useMemo(roadTexture, []);
  const pavement = useMemo(pavementTexture, []);
  const stoneMat = useMemo(() => facadeMaterial(stoneFacade()), []);
  const glassMat = useMemo(() => facadeMaterial(glassFacade()), []);

  const put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
  };

  useLayoutEffect(() => {
    // Every instanced mesh needs its color buffer before the first draw.
    for (const r of [stone, glass, extras, roofs, crowns, cars]) {
      const m = r.current;
      if (m) for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, CONCRETE);
    }
    const cm = cars.current;
    const lm = crowns.current;
    if (cm) for (let i = 0; i < CARS; i++) {
      cm.setColorAt(i * 2, CAR_COLORS[(i * 5) % 6]!);
      cm.setColorAt(i * 2 + 1, CAR_GLASS);
    }
    if (lm) for (let i = 0; i < TREES; i++) lm.setColorAt(i, LEAVES[i % 3]!);
  }, []);

  useFrame((state, delta) => {
    const g = game.current;
    const dt = Math.min(delta, 0.05);
    if (playing.current) step(g, dt, keys.current.x, keys.current.y);
    road.offset.y = (g.dist / 28) % 1;
    const t = state.clock.elapsedTime;
    dummy.rotation.set(0, 0, 0);

    const sm = stone.current;
    const gm = glass.current;
    const em = extras.current;
    const rm = roofs.current;
    const am = awnings.current;
    if (sm && gm && em && rm && am) {
      let si = 0;
      let gi = 0;
      let ri = 0;
      let ai = 0;
      g.buildings.forEach((b, i) => {
        const tint = TINTS[b.tint] ?? TINTS[0]!;
        const isGlass = b.tint >= 4;
        const pitched = !isGlass && !b.obstacle; // street houses get a tiled roof and a chimney
        const m = isGlass ? gm : sm;
        const n = isGlass ? gi++ : si++;
        put(m, n, b.x, 0, b.z, b.w, b.h, b.d);
        m.setColorAt(n, tint);
        const e = i * 4;
        // cornice, rooftop room or chimney, shop-front base, antenna
        put(em, e, b.x, b.h, b.z, b.w + 0.9, b.obstacle ? 0.4 : 0.9, b.d + 0.9);
        em.setColorAt(e, isGlass ? CONCRETE : TRIM);
        const r = ((i * 37) % 10) / 10 - 0.5;
        const roofH = b.w * 0.32;
        if (pitched) {
          put(rm, ri, b.x, b.h + 0.9, b.z, b.w + 1.2, roofH, b.d + 1.2);
          rm.setColorAt(ri++, ROOFS[i % 3]!);
          put(em, e + 1, b.x + b.w * 0.25, b.h + 0.9, b.z + r * b.d * 0.5, 1.4, roofH * 0.5 + 2.2, 1.4);
          em.setColorAt(e + 1, BRICK);
        } else {
          const room = b.obstacle ? 0 : 1;
          put(em, e + 1, b.x + r * b.w * 0.3, b.h + 0.9, b.z - r * b.d * 0.3, b.w * 0.42 * room, 2.2 + (i % 3), b.d * 0.42 * room);
          em.setColorAt(e + 1, CONCRETE);
        }
        put(em, e + 2, b.x, 0, b.z, b.w + 0.45, 4.2, b.d + 0.45);
        em.setColorAt(e + 2, col.copy(tint).multiplyScalar(0.5));
        const mast = b.h > 60 ? 0.35 : 0;
        put(em, e + 3, b.x, b.h + 0.4, b.z, mast, 16, mast);
        // striped awning over the shop front of the houses next to the street
        if (pitched && b.slot === 0) {
          dummy.rotation.z = b.side * 0.4;
          put(am, ai++, b.x - b.side * (b.w / 2 + 1.1), 4.3, b.z, 2.6, 0.14, b.d * 0.8);
          dummy.rotation.z = 0;
        }
      });
      sm.count = si;
      gm.count = gi;
      rm.count = ri;
      am.count = ai;
      for (const m of [sm, gm, em, rm, am]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }

    // Company signs on the face the player flies toward, at two heights so one is always in view.
    let sn = 0;
    for (const b of g.buildings) {
      if (!b.brand) continue;
      const grp = signs.current[sn++];
      if (!grp) continue;
      grp.position.set(b.x, 0, b.z + b.d / 2 + 0.08);
      const fw = b.w - 0.6;
      grp.children.forEach((m, k) => {
        m.position.y = k ? 13 : 33;
        m.scale.set(fw, fw / SIGN_ASPECT, 1);
      });
    }

    const tm = trunks.current;
    const lm = crowns.current;
    if (tm && lm) {
      for (let i = 0; i < TREES; i++) {
        const x = (i % 2 ? 1 : -1) * 14.9;
        const z = wrap(Math.floor(i / 2) * 16 + 8 - 300 + g.dist);
        const s = 1 + ((i * 13) % 5) * 0.08;
        put(tm, i, x, 1.5, z, 1, 1, 1);
        put(lm, i, x, 4.1 * s, z, 1.5 * s, 1.7 * s, 1.5 * s);
      }
      tm.instanceMatrix.needsUpdate = true;
      lm.instanceMatrix.needsUpdate = true;
    }
    const km = cars.current;
    if (km) {
      for (let i = 0; i < CARS; i++) {
        // Cars sit in the gaps between tower rows, so none ends up inside a tower.
        const x = LANES[(i * 7 + (i >> 4) * 2 + 3) % 4]!;
        const z = wrap(-100 + (i % 16) * 20 + g.dist);
        put(km, i * 2, x, 0.65, z, 2, 0.9, 4.4);
        put(km, i * 2 + 1, x, 1.4, z + 0.2, 1.7, 0.7, 2.2);
      }
      km.instanceMatrix.needsUpdate = true;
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
    const flap = Math.sin(t * 6) * 0.3;
    if (wingL.current) wingL.current.rotation.z = -0.12 - flap;
    if (wingR.current) wingR.current.rotation.z = 0.12 + flap;

    // The sun and its shadow area travel with the player.
    const s = sun.current;
    if (s) {
      s.position.set(g.px + SUN.x, 20 + SUN.y, -40 + SUN.z);
      s.target.position.set(g.px, 20, -40);
      s.target.updateMatrixWorld();
    }
    const camera = state.camera;
    camera.position.set(g.px * 0.8, g.py + 3.6, 10);
    camera.lookAt(g.px * 0.9, g.py - 1.5, -25);
    onFrame(g);
    // Ready once the sky is in and a frame has drawn with it.
    if (ready.current < 2 && state.scene.environment && ++ready.current === 2) onReady();
  });

  return (
    <>
      <Suspense fallback={null}>
        <Environment files={sky.url} background environmentIntensity={0.55} />
      </Suspense>
      <fog attach="fog" args={["#b0b9cb", 130, 310]} />
      <directionalLight
        ref={sun}
        intensity={3.2}
        color="#fff0d2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-normalBias={0.08}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-near={1}
        shadow-camera-far={260}
      />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -150]} receiveShadow>
        <planeGeometry args={[600, 700]} />
        <meshStandardMaterial map={pavement} roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -150]} receiveShadow>
        <planeGeometry args={[28, 700]} />
        <meshStandardMaterial map={road} roughness={0.85} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>

      <instancedMesh ref={stone} args={[boxGeo, stoneMat, count]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={glass} args={[boxGeo, glassMat, count]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={extras} args={[boxGeo, undefined, count * 4]} frustumCulled={false} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={roofs} args={[roofGeo, undefined, count]} frustumCulled={false} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={awnings} args={[undefined, undefined, count]} frustumCulled={false} castShadow>
        <boxGeometry />
        <meshStandardMaterial map={awning} roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, TREES]} frustumCulled={false}>
        <cylinderGeometry args={[0.22, 0.3, 3, 8]} />
        <meshStandardMaterial color="#6b4a32" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, TREES]} frustumCulled={false} castShadow>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={cars} args={[undefined, undefined, CARS * 2]} frustumCulled={false} castShadow>
        <boxGeometry />
        <meshStandardMaterial roughness={0.3} metalness={0.35} />
      </instancedMesh>
      <instancedMesh ref={coins} args={[undefined, undefined, coinCount]} frustumCulled={false}>
        <cylinderGeometry args={[0.75, 0.75, 0.18, 24]} />
        <meshStandardMaterial color="#ffc93c" metalness={1} roughness={0.22} emissive="#ff9a00" emissiveIntensity={0.9} />
      </instancedMesh>

      {[0, 1, 2].map((i) => (
        <group key={i} ref={(el) => void (signs.current[i] = el)}>
          {[0, 1].map((j) => (
            <mesh key={j}>
              <planeGeometry />
              <meshStandardMaterial map={signMap} emissiveMap={signMap} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.5} />
            </mesh>
          ))}
        </group>
      ))}

      <group ref={player}>
        <Flyer wingL={wingL} wingR={wingR} />
      </group>

      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur luminanceThreshold={1} intensity={0.45} />
        <HueSaturation saturation={0.2} />
        <BrightnessContrast contrast={0.08} />
        <Vignette darkness={0.35} offset={0.3} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  );
}
