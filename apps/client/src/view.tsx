import React, { useRef, useMemo, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { Model, Deck, RigLights, scenery } from "./art";
import { Effects, motion } from "./effects";
const ink = "#201939",
  gold = "#ffbd32";
import { dist, input } from "../../../packages/shared/src/data";
import type { State, Player } from "../../server/src/game";
export const ctl = {
  i: input(),
  pending: [] as { seq: number; x: number; z: number }[],
  prediction: { x: 0, z: 0 },
  fps: 0,
  settings: {
    quality: 1,
    fps: 60,
    scale: 1,
    fx: 1,
    shadow: true,
    shake: true,
    contrast: false,
  },
  focus: 0,
  near: -1,
  ping: 0,
  zoom: 1,
  camX: 0,
  camZ: 0,
};
export type Frame = State & { waiting: boolean };
const blue = () => (ctl.settings.contrast ? "#71baff" : "#46cfff"),
  red = () => (ctl.settings.contrast ? "#ffc125" : "#ff426d");
const ring = new T.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2);
const boundary = new T.RingGeometry(0.973, 1, 64).rotateX(-Math.PI / 2);
const sphere = new T.SphereGeometry(1, 10, 8),
  cube = new T.BoxGeometry();
function Preview({
  id,
  title,
  clip,
}: {
  id: number;
  title: boolean;
  clip: string;
}) {
  const ref = useRef<T.Group>(null!),
    prop = useRef<T.Group>(null!);
  useFrame(({ clock, camera }) => {
    let t = clock.elapsedTime;
    camera.position.set(0, 2.1, 8);
    camera.lookAt(0, 1, 0);
    ref.current.position.y =
      Math.sin(t * 2.6) * 0.063 + (id < 0 ? -0.03 : 0.104);
    ref.current.rotation.set(
      0.05,
      Math.sin(t) * 0.34 - 0.28,
      Math.sin(t * 2) * 0.09,
    );
    if (title) {
      const f = Math.pow(Math.max(0, Math.cos(t * 0.91 + 2.1)), 9);
      ref.current.scale.setScalar(1 - f * 0.94);
      ref.current.position.x = -f * 1.12;
      ref.current.position.y -= f * 0.4;
      prop.current.rotation.z = f * Math.sin(t * 26) * 0.19;
      prop.current.scale.setScalar(0.48 + f * 0.23);
    }
  });
  return (
    <>
      <group ref={ref}>
        <Model id={id} eyes={id >= 0} clip={clip} />
      </group>
      {title && (
        <>
          <group
            ref={prop}
            position={[-1.17, -0.39, 0.4]}
            rotation={[0, 0.4, 0]}
          >
            <Model id={0} eyes />
          </group>
          <group
            position={[1.08, -0.23, 0]}
            scale={0.55}
            rotation={[0, -0.48, 0.16]}
          >
            <Model id={2} eyes />
          </group>
        </>
      )}
    </>
  );
}
export function Showcase({
  id,
  title = false,
  clip = "Idle",
}: {
  id: number;
  title?: boolean;
  clip?: string;
}) {
  return (
    <Canvas orthographic dpr={[1, 1.6]}>
      <Resize />
      <ambientLight intensity={1.75} />
      <directionalLight position={[-4, 6, 5]} intensity={2.45} />
      <pointLight position={[2, 2, -2]} color="#e981ff" intensity={14} />
      <Preview id={id} title={title} clip={clip} />
    </Canvas>
  );
}
function Resize() {
  const { size, camera } = useThree();
  useEffect(() => {
    camera.zoom = Math.min(size.height / 3.5, size.width / 3.9);
    camera.updateProjectionMatrix();
  }, [size]);
  return null;
}
function Actor({
  p,
  me,
  team,
  win,
}: {
  p: Player;
  me: boolean;
  team: number;
  win: number;
}) {
  const ref = useRef<T.Group>(null!),
    inner = useRef<T.Group>(null!);
  const last = useRef({ x: p.x, z: p.z });
  const moving = Math.hypot(last.current.x - p.x, last.current.z - p.z) > 0.05;
  useEffect(() => {
    last.current = { x: p.x, z: p.z };
  }, [p.x, p.z]);
  const color = p.team === team ? blue() : red();
  useFrame(({ clock }, dt) => {
    let t = clock.elapsedTime,
      g = ref.current,
      s = inner.current,
      v = me ? ctl.i : undefined;
    const lookahead = Math.min(
        0.85,
        (ctl.pending.length * (p.obj < 0 ? 7 : 5)) / 30,
      ),
      x = p.x + (v ? ctl.prediction.x * lookahead : 0),
      z = p.z + (v ? ctl.prediction.z * lookahead : 0);
    const d = Math.hypot(g.position.x - x, g.position.z - z);
    g.position.lerp(
      new T.Vector3(x, p.fly || p.obj === 17 ? 0.95 : 0, z),
      d > 3 ? 1 : 1 - Math.exp(-dt * (me ? 24 : 16)),
    );
    s.rotation.y = p.spin
      ? t * 16
      : T.MathUtils.damp(
          s.rotation.y,
          p.swap > 17 && p.obj >= 0
            ? Math.sin(t * 48) * 0.35
            : (v?.a ?? p.a) * 0.56,
          14,
          dt,
        );
    s.rotation.z = p.hit
      ? Math.sin(t * 60) * 0.19
      : Math.sin(t * 12) * Math.min(d, 0.13);
    s.rotation.x = T.MathUtils.damp(
      s.rotation.x,
      -0.24 + Math.max(-0.18, Math.min(0.18, (z - g.position.z) * 0.42)),
      12,
      dt,
    );
    s.rotation.z += Math.max(-0.19, Math.min(0.19, (g.position.x - x) * 0.58));
    s.position.y =
      (p.obj < 0 ? 0.24 + 0.11 * Math.sin(t * 5) : 0) +
      (win === p.team ? Math.abs(Math.sin(t * 7)) : 0.04);
    s.scale.setScalar(
      T.MathUtils.damp(
        s.scale.x,
        (p.ult ? 1.28 : p.hit ? 0.87 : p.swap > 17 ? 0.8 : 1) *
          (win >= 0 && win !== p.team ? 0.68 : 1),
        18,
        dt,
      ),
    );
  });
  return (
    <group ref={ref}>
      <group ref={inner}>
        <Model
          id={p.obj >= 0 ? p.obj : -1 - p.g}
          eyes
          clip={motion(p, win, moving)}
          opacity={p.hidden ? 0.31 : 1}
          loop={!p.ult && !p.hit && p.swap === 0}
        />
      </group>
      {(p.guard || p.reflect || p.shield > 30) && (
        <mesh geometry={sphere} scale={1.47} position-y={0.96}>
          <meshBasicMaterial
            color={p.reflect ? "#ad65ff" : color}
            transparent
            opacity={0.24}
          />
        </mesh>
      )}
      <mesh geometry={boundary} scale={0.64} position-y={0.069}>
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh geometry={ring} scale={me ? 1.16 : 0.94} position-y={0.071}>
        <meshBasicMaterial color={p.shield ? "white" : color} />
      </mesh>
      {me && (
        <mesh
          position={[p.a * 1.52, 0.1, p.b * 1.52]}
          rotation={[-Math.PI / 2, 0, Math.atan2(p.a, p.b)]}
        >
          <coneGeometry args={[0.19, 0.42, 4]} />
          <meshBasicMaterial color={gold} />
        </mesh>
      )}
      <group position={[0, 2.78, -0.36]}>
        <mesh geometry={cube} scale={[1.78, 0.16, 0.18]}>
          <meshBasicMaterial color={ink} />
        </mesh>
        <mesh
          geometry={cube}
          scale={[(1.7 * p.h) / p.max, 0.19, 0.2]}
          position-x={0.85 * (p.h / p.max - 1)}
        >
          <meshBasicMaterial color={color} />
        </mesh>
      </group>
    </group>
  );
}
function Batch({
  data,
  geo = cube,
  flat = false,
}: {
  data: [number, number, number, number, number, number, string][];
  geo?: T.BufferGeometry;
  flat?: boolean;
}) {
  const ref = useRef<T.InstancedMesh>(null!),
    m = useMemo(() => new T.Matrix4(), []);
  React.useLayoutEffect(() => {
    const obj = ref.current;
    obj.count = Math.min(data.length, 600);
    for (let i = 0; i < obj.count; i++) {
      const [x, y, z, w, h, d, c] = data[i];
      obj.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
      obj.setColorAt(i, new T.Color(c));
    }
    obj.instanceMatrix.needsUpdate = true;
    if (obj.instanceColor) obj.instanceColor.needsUpdate = true;
  }, [data]);
  return (
    <instancedMesh ref={ref} frustumCulled={false} args={[geo, undefined, 600]}>
      {flat ? (
        <meshBasicMaterial side={T.DoubleSide} />
      ) : (
        <meshStandardMaterial />
      )}
    </instancedMesh>
  );
}
function Scene({ s, id }: { s: Frame; id: number }) {
  const { map, mode } = s.o,
    me = s.players[id] || s.players[0],
    cfg = ctl.settings;
  const metrics = useRef({ n: 0, last: 0 });
  useFrame(({ camera, size, clock, gl }, dt) => {
    const a = metrics.current;
    a.n++;
    if (clock.elapsedTime - a.last > 1) {
      ctl.fps = Math.round(a.n / (clock.elapsedTime - a.last));
      a.last = clock.elapsedTime;
      a.n = 0;
      if (ctl.fps < 24 && clock.elapsedTime > 3 && gl.getPixelRatio() > 0.75)
        gl.setPixelRatio(0.75);
    }
    const zoom = (ctl.zoom = Math.min(size.width / 20, size.height / 14));
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    const k = 1 - Math.exp(-dt * 8),
      shake = me.hit && cfg.shake ? (Math.random() - 0.5) * 0.25 : 0;
    ctl.camX += (me.x - ctl.camX) * k;
    ctl.camZ += (me.z - ctl.camZ) * k;
    camera.position.set(ctl.camX + shake, 24, ctl.camZ + 16);
    camera.lookAt(ctl.camX, 0, ctl.camZ);
  });
  const blocks: Parameters<typeof Batch>[0]["data"] = [],
    dots: typeof blocks = [],
    rings: typeof blocks = [];
  if (map === 3) {
    for (const x of [-12, 12]) rings.push([x, 0.05, 0, 2.9, 1, 2.9, "#ff6931"]);
    blocks.push([
      0,
      0.07,
      0,
      7,
      0.06,
      2,
      s.tick % 90 > 63 ? "#ff4139" : "#60384a",
    ]);
  }
  for (const q of s.shots) {
    const owner = s.players[q.id],
      color = owner.team === me.team ? gold : red();
    if (cfg.fx > 0.25)
      dots.push([
        q.x - q.a * 0.54,
        0.91,
        q.z - q.b * 0.54,
        0.12,
        0.12,
        0.12,
        owner.team === me.team ? blue() : "#ff8b74",
      ]);
  }
  for (const q of s.souls)
    rings.push([q.x, 0.071, q.z, 0.49, 1, 0.49, "#eaa9ff"]);
  for (const q of s.zones) {
    rings.push([
      q.x,
      0.08,
      q.z,
      q.r,
      1,
      q.r,
      q.kind === "sanctuary"
        ? blue()
        : q.kind === "smoke"
          ? "#888799"
          : ["poison", "vortex", "time", "trap", "air"].includes(q.kind)
            ? s.players[q.id]?.team === me.team
              ? blue()
              : red()
            : gold,
    ]);
    if (q.kind === "in") {
      const a = s.players[q.id],
        f = q.time / 10;
      if (a.x < 30)
        dots.push([
          a.x + (q.x - a.x) * f,
          1 + Math.sin(Math.PI * f),
          a.z + (q.z - a.z) * f,
          0.55 * f,
          0.64 * f,
          0.55 * f,
          blue(),
        ]);
    }
    if (q.kind === "smoke")
      for (let j = 0; j < 10; j++)
        dots.push([
          q.x + Math.sin(j * 2.2) * 2,
          0.6,
          q.z + Math.cos(j * 2.2) * 2,
          0.62,
          0.69,
          0.62,
          "#817991",
        ]);
    if (q.kind === "break")
      for (let i = 0; i < 10 * cfg.fx; i++)
        blocks.push([
          q.x + Math.sin(i) * (0.2 + 10 - q.time) * 0.3,
          q.time * 0.25,
          q.z + Math.cos(i) * 2,
          0.22,
          0.23,
          0.26,
          gold,
        ]);
  }
  if (mode === 1) rings.push([0, 0.04, 0, s.radius, 1, s.radius, red()]);
  if (mode === 3) rings.push([0, 0.04, 0, 4, 1, 4, gold]);
  if (mode === 2)
    s.chests.forEach((p, j) =>
      rings.push([
        p.x,
        0.07,
        p.z,
        1.49,
        1,
        1.49,
        j === me.team ? blue() : red(),
      ]),
    );
  if (map === 0 || map === 4)
    for (let i of [-13, 13]) rings.push([0, 0.06, i, 1.6, 1, 1.6, "#33eaff"]);
  if (map === 1 || map === 3)
    for (let x = -19; x < 20; x += 2)
      blocks.push([
        x,
        0.01,
        0,
        1.2,
        0.04,
        2,
        map === 3 ? "#cc7231" : "#1989b6",
      ]);
  const visible = (v: { x: number; z: number }) =>
    dist(v, me) < (cfg.quality ? 21 : 13);
  const objs = s.objects.filter((o) => !o.time && o.owner < 0 && visible(o));
  if (cfg.shadow)
    for (const p of [...objs, ...s.players.filter((p) => !p.dead)])
      dots.push([p.x, 0.042, p.z, 0.85, 0.012, 0.61, "#322042"]);
  return (
    <>
      <color attach="background" args={[scenery[map]]} />
      <RigLights map={map} />
      <React.Suspense fallback={null}>
        <Deck i={map} walls={s.walls} focus={me} match={s} />
      </React.Suspense>
      <Effects s={s} quality={cfg.fx} />
      {s.objects
        .filter((o) => o.time > 253)
        .map((o) => (
          <group key={"broken" + o.id} position={[o.x, 0.13, o.z]}>
            <Model id={o.id} eyes clip="Break" loop={false} />
          </group>
        ))}
      <Batch data={blocks} />
      <Batch data={dots} geo={sphere} flat />
      <Batch data={rings.filter((v) => v[3] < 2)} geo={ring} flat />
      <Batch data={rings.filter((v) => v[3] >= 2)} geo={boundary} flat />
      {objs.map((o) => (
        <group key={o.id} position={[o.x, 0, o.z]}>
          <group rotation-y={0.16 * Math.sin(o.id)}>
            <Model id={o.id} />
          </group>
          {o.id === ctl.near && (
            <mesh geometry={ring} scale={1.22} position-y={0.08}>
              <meshBasicMaterial color={gold} />
            </mesh>
          )}
        </group>
      ))}
      {s.zones.map(
        (q, i) =>
          ["decoy", "clone"].includes(q.kind) && (
            <group key={i} position={[q.x, 0, q.z]}>
              <Model id={25} eyes />
            </group>
          ),
      )}
      {s.players.map(
        (p) =>
          !p.dead &&
          visible(p) && (
            <Actor
              key={p.id}
              p={p}
              me={p.id === id}
              team={me.team}
              win={s.win}
            />
          ),
      )}
    </>
  );
}
function Limit() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let id = 0,
      last = 0;
    function frame(t: number) {
      if (t - last >= 1000 / ctl.settings.fps - 1) {
        invalidate();
        last = t;
      }
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);
  return null;
}
export function Arena({ s, id }: { s: Frame; id: number }) {
  return (
    <Canvas
      orthographic
      frameloop="demand"
      dpr={ctl.settings.scale}
      gl={{ antialias: !!ctl.settings.quality }}
      onCreated={({ gl, invalidate }) =>
        gl.domElement.addEventListener("webglcontextrestored", () =>
          invalidate(),
        )
      }
    >
      <Limit />
      <Scene s={s} id={id} />
    </Canvas>
  );
}
