import React, { Suspense, useRef, useMemo, useEffect } from "react";
import { Canvas, useLoader, useFrame } from "@react-three/fiber";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { layout, items, ghosts, maps } from "../../../packages/shared/src/data";
import type { State } from "../../server/src/game";
export const files =
  "vend microwave tv toaster speaker arcade robot piano fridge sofa desk bed locker shelf bin vacuum racer drone fan balloon chair washer clock mirror camera pc printer lamp extinguisher traffic spark blaze shade mint manor mall school factory void".split(
    " ",
  );
export const motions =
  "Idle Move Attack Special Ultimate Hit Possess Release Break Victory Defeat".split(
    " ",
  );
export const url = (i: number) => "/art/" + files[i] + ".glb";
export const asset = (id: number) => (id < 0 ? 29 - id : id);
export function Icon({ id }: { id: number }) {
  return (
    <img
      className="portrait"
      draggable={false}
      alt=""
      src={"/portraits/" + files[id] + ".png"}
    />
  );
}
export const tints =
  "ff3b55 ff9c31 a890ff ffcc46 f367ff 50ddff ff8655 ff6388 75dafa ff74a2 e59c5e 5befa1 89caff f4aa45 9df537 76e2f5 ff8435 1decee 78ffee ff73be f9ac52 4adfff f4d789 c2eaff ffff9b 42ec9c e4eeff ffe83d b1e6fd ff4052 57ffff ff763c b464fa 4cffbc"
    .split(" ")
    .map((c) => "#" + c);
export function Doll({
  i,
  awake = true,
  clip = "Idle",
  opacity = 1,
  loop = true,
}: {
  i: number;
  awake?: boolean;
  clip?: string;
  opacity?: number;
  loop?: boolean;
}) {
  const gl = useLoader(GLTFLoader, url(i));
  const rig = useMemo(() => {
    const scene = gl.scene.clone();
    const mats = new Map<T.Material, T.MeshStandardMaterial>();
    scene.traverse((n) => {
      if (n instanceof T.Mesh) {
        const m = n.material as T.MeshStandardMaterial;
        if (!mats.has(m)) mats.set(m, m.clone());
        n.material = mats.get(m);
      }
    });
    const mixer = new T.AnimationMixer(scene);
    const actions = Object.fromEntries(
      gl.animations.map((c) => [c.name, mixer.clipAction(c)]),
    );
    return { scene, mixer, actions, mats };
  }, [gl]);
  const prev = useRef<T.AnimationAction | null>(null);
  useEffect(
    () => () => {
      rig.mixer.stopAllAction();
      rig.mixer.uncacheRoot(rig.scene);
      rig.mats.forEach((m) => m.dispose());
    },
    [rig],
  );
  React.useLayoutEffect(() => {
    for (const key of ["Spirit", "Aura"])
      rig.scene.getObjectByName(key)!.visible = awake || i >= 30;
    for (const [src, m] of rig.mats) {
      m.opacity = src.opacity * opacity;
      m.transparent = src.transparent || opacity < 1;
      m.depthWrite = opacity > 0.6;
      m.needsUpdate = true;
    }
  }, [rig, awake, opacity]);
  useEffect(() => {
    const next = rig.actions[clip] || rig.actions.Idle;
    if (prev.current && prev.current !== next) prev.current.fadeOut(0.074);
    next.reset().setLoop(loop ? T.LoopRepeat : T.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.fadeIn(0.055).play();
    prev.current = next;
    if (location.search.includes("audit"))
      window.dispatchEvent(
        new CustomEvent("panic-motion", { detail: { i, clip, awake } }),
      );
  }, [rig, clip, loop]);
  useFrame((_, dt) => {
    rig.mixer.update(Math.min(dt, 0.07) * (awake || i >= 30 ? 1 : 0.47));
  });
  return <primitive object={rig.scene} dispose={null} />;
}
export function Model({
  id,
  eyes = false,
  clip,
  opacity,
  loop,
}: {
  id: number;
  eyes?: boolean;
  clip?: string;
  opacity?: number;
  loop?: boolean;
}) {
  return (
    <Suspense fallback={null}>
      <Doll
        i={asset(id)}
        awake={eyes}
        clip={clip}
        opacity={opacity}
        loop={loop}
      />
    </Suspense>
  );
}
export const scenery = ["#241738", "#121c3c", "#0d2333", "#27172e", "#100f32"];
export function Deck({
  i,
  walls,
  focus,
  match,
}: {
  i: number;
  match?: State;
  walls?: State["walls"];
  focus?: { x: number; z: number };
}) {
  const gl = useLoader(GLTFLoader, url(34 + i));
  const nodes = useMemo(
    () =>
      ["Shell", "Motion", "Barricade", "Crate", "Vault", "Relic"].map(
        (n) => gl.scene.getObjectByName(n) as T.Mesh,
      ),
    [gl],
  );
  const [shell, lights, , , vault, relic] = nodes;
  const ref = useRef<T.Mesh>(null!);
  const base = useMemo(
    () => layout(i).map(([x, z, w, l, h]) => ({ x, z, w, l, h, time: 0 })),
    [i],
  );
  useFrame(({ clock }) => {
    ref.current.scale.y = 0.76 + Math.sin(clock.elapsedTime * 2.7) * 0.24;
  });
  return (
    <group dispose={null}>
      <mesh geometry={shell.geometry} material={shell.material} />
      <mesh ref={ref} geometry={lights.geometry} material={lights.material} />
      {match?.o.mode === 2 &&
        match.chests.map((p, j) => (
          <mesh
            key={"vault" + j}
            position={[p.x, 0, p.z]}
            geometry={vault.geometry}
            material={vault.material}
          />
        ))}
      {match?.souls.map((p, j) => (
        <mesh
          key={"soul" + j}
          position={[p.x, 0.17 * Math.sin(match.tick * 0.135 + j), p.z]}
          rotation-y={0.27 * Math.sin(match.tick * 0.08 + j)}
          geometry={relic.geometry}
          material={relic.material}
        />
      ))}
      {(walls || base).map((w, j) => {
        if (w.h < 0) return null;
        const mod = nodes[w.h > 0 && !w.time ? 3 : 2];
        const low =
          focus &&
          w.z > focus.z &&
          w.z - focus.z < 2.9 &&
          Math.abs(w.x - focus.x) < w.w / 2 + 1;
        return (
          <mesh
            key={j}
            geometry={mod.geometry}
            material={mod.material}
            position={[w.x, 0, w.z]}
            scale={[Math.max(w.l, w.w), low ? 0.48 : 1.31, Math.min(w.l, w.w)]}
            rotation-y={w.l > w.w ? Math.PI / 2 : 0}
          />
        );
      })}
    </group>
  );
}
export function RigLights({ map = 0 }: { map?: number }) {
  return (
    <>
      <hemisphereLight
        color={["#ffeffc", "#e3faff", "#e5fff7", "#ffecd9", "#e4e0ff"][map]}
        groundColor="#ac91dc"
        intensity={1.58}
      />
      <directionalLight
        position={[-4, 8, 5]}
        intensity={2.05}
        color="#fff1dd"
      />
      <directionalLight
        position={[4, 3, -5]}
        color={["#ae8cff", "#36efff", "#77ffc3", "#ff9d53", "#8855ff"][map]}
        intensity={2.12}
      />
    </>
  );
}
export function Viewer() {
  const [i, select] = React.useState(30),
    [clip, set] = React.useState("Idle"),
    [angle, rotate] = React.useState(0.24),
    [zoom, scale] = React.useState(1),
    [awake, wake] = React.useState(true),
    [play, run] = React.useState(false),
    [battle, B] = React.useState(false);
  const isMap = i >= 34,
    names = [...items.map((o) => o.name), ...ghosts, ...maps];
  const last = useRef(0);
  const [all, toggle] = React.useState(false);
  function Cam() {
    useFrame(({ camera, size, clock }) => {
      camera.position.set(
        0,
        isMap ? 34 : battle ? 25 : 2.65,
        isMap ? 22 : battle ? 16 : 7,
      );
      camera.lookAt(0, isMap ? 0 : 1, 0);
      camera.zoom =
        (battle && !isMap
          ? Math.min(innerWidth / 20, innerHeight / 14)
          : Math.min(
              size.width / (isMap ? 51 : 3.9),
              size.height / (isMap ? 41 : 3.6),
            )) * zoom;
      camera.updateProjectionMatrix();
      camera.rotation.z = 0;
    });
    return null;
  }
  return (
    <div className="atelier">
      <header>
        <a href="/">‹ HOME</a>
        <strong>PANIC　/　ASSET STUDIO</strong>
        <button onClick={() => toggle(!all)}>{all ? "3D" : "一覧"}</button>
        <span>{i + 1} / 39</span>
      </header>
      <aside className={all ? "sheet" : ""}>
        {names.map((name, k) => (
          <button
            key={k}
            className={k === i ? "sel" : ""}
            onClick={() => {
              toggle(false);
              run(false);
              B(false);
              select(k);
              scale(1);
              rotate(k >= 34 ? 0 : 0.24);
              set("Idle");
              wake(true);
            }}
          >
            <Icon id={k} />
            {name}
          </button>
        ))}
      </aside>
      <section
        className="stage"
        onWheel={(e) =>
          scale(Math.min(3, Math.max(0.35, zoom - e.deltaY * 0.001)))
        }
        onPointerDown={(e) => {
          last.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            rotate(angle + (e.clientX - last.current) * 0.015);
            last.current = e.clientX;
          }
        }}
      >
        <h2>{names[i]}</h2>
        <Canvas
          orthographic
          dpr={[1, 1.5]}
          frameloop={play || all ? "never" : "always"}
        >
          <Cam />
          <RigLights map={isMap ? i - 34 : 0} />
          <group rotation-y={angle}>
            <Suspense fallback={null}>
              {isMap ? (
                <Deck i={i - 34} />
              ) : (
                <Doll i={i} awake={awake} clip={clip} />
              )}
            </Suspense>
          </group>
        </Canvas>
      </section>
      <footer>
        <div>
          <label>
            回転
            <input
              type="range"
              min={-6.29}
              max={6.29}
              step={0.01}
              value={angle}
              onChange={(e) => rotate(+e.target.value)}
            />
          </label>
          <label>
            ズーム
            <input
              type="range"
              min={0.35}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(e) => scale(+e.target.value)}
            />
          </label>
          {i < 30 && (
            <button onClick={() => wake(!awake)}>
              {awake ? "憑依中" : "通常"}
            </button>
          )}
          {!isMap && (
            <button
              onClick={() => {
                B(!battle);
                scale(1);
              }}
            >
              {battle ? "近接" : "試合距離"}
            </button>
          )}
          <button onClick={() => run(!play)}>
            {play ? "再生" : "一時停止"}
          </button>
        </div>
        {!isMap &&
          motions.map((c) => (
            <button
              className={c === clip ? "sel" : ""}
              key={c}
              onClick={() => {
                set(c);
                run(false);
              }}
            >
              {c}
            </button>
          ))}
      </footer>
    </div>
  );
}
