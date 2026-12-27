import { Canvas } from "@react-three/fiber";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Scene } from "@/game/Scene";
import { createGame, moveTarget, score, type Game } from "@/game/rules";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sky Flyer — fly through the city" },
      { name: "description", content: "A quick flying game: glide between skyscrapers, grab coins and beat your score." },
      { property: "og:title", content: "Sky Flyer — fly through the city" },
      { property: "og:description", content: "Glide between skyscrapers, grab coins and beat your score." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GamePage,
});

const DRAG = 0.07; // world units per pixel of finger movement
type Phase = "menu" | "play" | "over";

function GamePage() {
  const game = useRef<Game>(null as unknown as Game);
  if (!game.current) game.current = createGame();
  const playing = useRef(false);
  const keys = useRef({ x: 0, y: 0 });
  const [phase, setPhase] = useState<Phase>("menu");
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState({ score: 0, coins: 0 });
  const scoreEl = useRef<HTMLSpanElement>(null);
  const coinEl = useRef<HTMLSpanElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  const start = () => {
    game.current = createGame();
    playing.current = true;
    setPhase("play");
  };

  const onFrame = useCallback((g: Game) => {
    if (scoreEl.current) scoreEl.current.textContent = score(g).toLocaleString("en-US");
    if (coinEl.current) coinEl.current.textContent = String(g.coinCount);
    if (!g.alive && playing.current) {
      playing.current = false;
      setResult({ score: score(g), coins: g.coinCount });
      setPhase("over");
    }
  }, []);
  const onReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    const held = new Set<string>();
    const sync = () => {
      const h = (a: string, b: string) => (held.has(a) || held.has(b) ? 1 : 0);
      keys.current.x = h("ArrowRight", "d") - h("ArrowLeft", "a");
      keys.current.y = h("ArrowUp", "w") - h("ArrowDown", "s");
    };
    const down = (e: KeyboardEvent) => {
      held.add(e.key);
      sync();
    };
    const up = (e: KeyboardEvent) => {
      held.delete(e.key);
      sync();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  return (
    <main
      data-scene-ready={ready ? "" : undefined}
      className="bg-sky fixed inset-0 touch-none overflow-hidden select-none"
      onPointerDown={(e) => (last.current = { x: e.clientX, y: e.clientY })}
      onPointerMove={(e) => {
        if (!last.current || !playing.current) return;
        moveTarget(game.current, (e.clientX - last.current.x) * DRAG, -(e.clientY - last.current.y) * DRAG);
        last.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    >
      <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 68, near: 1, far: 320, position: [0, 24, 8] }}>
        <Scene game={game} playing={playing} keys={keys} onFrame={onFrame} onReady={onReady} />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] font-black tracking-wide text-hud-foreground">
        <span className="rounded-lg bg-hud/85 px-3 py-1.5 text-lg">SCORE</span>
        <span ref={scoreEl} className="min-w-24 rounded-lg bg-hud/85 px-3 py-1.5 text-center text-lg tabular-nums">
          0
        </span>
        <span className="flex items-center gap-2 rounded-lg bg-hud/85 px-3 py-1.5 text-lg tabular-nums">
          <span className="grid size-6 place-items-center rounded-full bg-coin text-sm text-coin-foreground">$</span>
          <span ref={coinEl}>0</span>
        </span>
      </div>

      {phase !== "play" && (
        <div className="absolute inset-0 flex flex-col items-center justify-end gap-4 bg-linear-to-t from-hud/70 to-transparent p-8 pb-16 text-center text-hud-foreground">
          {phase === "over" ? (
            <>
              <h1 className="text-5xl font-black drop-shadow-lg">Crash!</h1>
              <p className="text-xl font-bold">
                Score {result.score.toLocaleString("en-US")} · {result.coins} coins
              </p>
            </>
          ) : (
            <>
              <h1 className="text-6xl font-black drop-shadow-lg">Sky Flyer</h1>
              <p className="max-w-xs text-lg font-semibold">
                Drag your finger to fly. Dodge the towers, grab the coins.
              </p>
            </>
          )}
          <button
            onClick={start}
            className="rounded-2xl bg-coin px-10 py-4 text-2xl font-black text-coin-foreground shadow-xl transition-transform active:scale-95"
          >
            {phase === "over" ? "Fly again" : "Tap to fly"}
          </button>
        </div>
      )}
    </main>
  );
}
