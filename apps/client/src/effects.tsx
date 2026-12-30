import React, { useMemo, useRef } from "react";

import * as T from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { tints } from "./art";
import type { Player, State } from "../../server/src/game";
// Each silhouette uses a 24-unit stamp. Three skill tiers have independent trajectories.
const bolt = "M14 1L3 14H10L8 23L21 9H14Z",
  heart = "M12 22L3 13C-3 4 7 -1 12 6C17 -1 27 4 21 13Z",
  star = "M12 0L15 8L24 12L15 15L12 24L9 15L0 12L9 8Z",
  flame = "M12 1Q22 9 21 16Q16 26 6 21Q0 16 6 8L9 12Z";
const paths = [
  "M6 2H18V5L20 7V19L17 22H7L4 19V7L6 5Z",
  "M2 12Q6 3 12 10Q17 16 22 5V12Q17 21 11 15Q6 9 2 19Z",
  bolt,
  "M4 10Q-3 2 11 2Q26 1 20 10V22H4Z",
  "M2 8H7L14 2V22L7 16H2Z M17 6Q26 12 17 19L16 15Q20 12 16 9Z",
  "M3 6H7V3H17V6H21V10H24V18H20V14H17V20H7V14H4V18H0V10H3Z",
  "M2 10H6V4H10V9H11V2H15V9H16V4H20V10H23V16L18 22H8L2 16Z",
  "M10 2L21 5V11L13 8V18Q10 26 3 21Q-1 13 10 14Z",
  "M10 0H14V8L21 4L23 8L16 12L23 16L21 20L14 16V24H10V16L3 20L1 16L8 12L1 8L3 4L10 8Z",
  "M2 4L12 7L22 4V13Q20 20 12 23Q4 20 2 13Z",
  "M1 6H23V12H19V22H15V12H9V22H5V12H1Z",
  heart,
  "M5 10Q4 0 12 0Q20 0 19 10H22V22H2V10Z",
  "M2 4Q8 2 12 6Q16 2 22 4V20Q16 18 12 22Q8 18 2 20Z",
  "M2 11Q2 1 12 1Q22 1 22 11V16H18V22H14V18H10V22H6V16H2Z",
  "M0 9Q12 -6 23 7L10 19L14 22L4 23L5 13L8 17L17 7Q11 3 0 9Z",
  "M0 6H12L7 12L12 18H0L5 12Z M11 6H18L24 12L18 18H11L17 12Z",
  "M12 0L17 6V13L22 19L15 17L12 24L9 17L2 19L7 13V6Z",
  "M12 12C-3 -6 26 -1 12 12C34 10 17 32 12 12C5 33 -9 7 12 12Z",
  "M11 20C-4 14 2 1 12 1C22 1 28 14 13 20L16 23H8Z",
  "M2 2H8L12 8L16 2H22L16 12L22 22H16L12 16L8 22H2L8 12Z",
  "M12 1C29 0 24 26 8 22C-5 18 1 4 11 6C20 7 14 18 8 12Q9 20 17 14Q22 4 12 1Z",
  "M3 2H21V6L15 12L21 18V22H3V18L9 12L3 6Z",
  "M12 0L22 12L12 24L2 12Z",
  "M0 8L7 7L10 0L15 7L24 5L20 12L24 19L15 17L10 24L7 17L0 16L4 12Z",
  "M4 2L22 13L14 15L18 22L13 24L9 16L4 20Z",
  "M0 9L24 0L16 24L10 15L19 5L7 13Z",
  star,
  "M12 0Q30 22 12 23Q-6 22 12 0Z",
  "M7 1H17L23 7V17L17 23H7L1 17V7Z",
  bolt,
  flame,
  "M0 8L6 10L12 3L18 10L24 8L20 19L12 22L4 19Z",
  heart,
  star,
];
const geometry = new Map<number, T.BufferGeometry>();
const ink = new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false });
function stamp(i: number) {
  if (!geometry.has(i)) {
    const p = new SVGLoader().parse(
      '<svg xmlns="http://www.w3.org/2000/svg"><path fill="white" d="' +
        paths[i] +
        '"/></svg>',
    ).paths[0];
    const g = new T.ShapeGeometry(SVGLoader.createShapes(p), 5);
    g.translate(-12, -12, 0);
    g.scale(1 / 24, -1 / 24, 1);
    geometry.set(i, g);
  }
  return geometry.get(i)!;
}
type Particle = {
  i: number;
  x: number;
  y: number;
  z: number;
  r: number;
  a: number;
  c: string;
};
const dot = (
  i: number,
  x: number,
  y: number,
  z: number,
  r: number,
  a: number,
  c: string,
) => ({ i, x, y, z, r, a, c });
function Sprites({ i, points }: { i: number; points: Particle[] }) {
  const ref = useRef<T.InstancedMesh>(null!);
  const matrix = useMemo(() => new T.Matrix4(), []);
  React.useLayoutEffect(() => {
    let o = ref.current;
    o.count = Math.min(points.length, 200);
    for (let j = 0; j < o.count; j++) {
      const p = points[j];
      matrix
        .makeRotationX(-0.98)
        .multiply(new T.Matrix4().makeRotationZ(p.a))
        .scale(new T.Vector3(p.r, p.r, p.r))
        .setPosition(p.x, p.y, p.z);
      o.setMatrixAt(j, matrix);
      o.setColorAt(j, new T.Color(p.c));
    }
    o.instanceMatrix.needsUpdate = true;
    if (o.instanceColor) o.instanceColor.needsUpdate = true;
  }, [points]);
  return (
    <instancedMesh
      ref={ref}
      args={[stamp(i), ink, 200]}
      frustumCulled={false}
    />
  );
}
export const symbol = (p: Player) => (p.obj >= 0 ? p.obj : 30 + p.g);
export function motion(p: Player, win: number, moving: boolean) {
  if (win >= 0) return win === p.team ? "Victory" : "Defeat";
  if (p.hit > 0) return "Hit";
  if (p.swap > 10 && p.obj >= 0) return "Possess";
  if (p.obj < 0 && p.swap) return "Release";
  if (p.ult) return "Ultimate";
  if (p.special > (p.obj >= 0 ? items[p.obj].t : 5) * 30 - 15) return "Special";
  if (p.cd > 0) return "Attack";
  return moving ? "Move" : "Idle";
}
import { items } from "../../../packages/shared/src/data";
// Skill VFX preserve the same object mark but use trajectories matched to the skill.
export function emission(i: number, k: number) {
  const key =
    items[i]?.skills[k]?.[1] ??
    (k ? ["turbo", "ram", "shadow", "heal"][i - 30] : "shot");
  const curve =
    Object.entries({
      inhale: ["pull", "vortex"],
      beam: ["beam", "rocket", "bind", "fire", "shot", "ice", "wave"],
      cone: ["fan", "foam", "flood", "heat", "hit", "push", "flash"],
      spin: ["spin", "spiral", "ring", "chord", "quake", "bomb", "inflate"],
      lift: ["heal", "sanctuary", "fly", "jump", "clone", "decoy", "shadow"],
      shell: ["guard", "immune", "reflect", "barrier"],
      trail: ["ram", "turbo", "rush", "drift", "burst"],
      fall: ["air", "avalanche"],
      plane: ["wall", "fort", "trap", "time", "slow", "smoke", "poison"],
      pulse: ["freeze", "invert", "mark", "scan"],
    }).find(([, names]) => names.includes(key))?.[0] || "pulse";
  return { key, curve, tint: tints[i], mark: i, tier: k };
}
export function Effects({ s, quality }: { s: State; quality: number }) {
  const bursts = useRef<{ t: number; p: Player; k: number }[]>([]);
  const previous = useRef<State | null>(null);
  const by = new Map<number, Particle[]>();
  let budget = 204 + Math.round(quality * 155);
  function add(p: Particle) {
    if (!budget || p.r < 0.018) return;
    budget--;
    if (!by.has(p.i)) by.set(p.i, []);
    by.get(p.i)!.push(p);
  }
  const t = s.tick;
  for (const q of s.shots) {
    const p = s.players[q.id];
    const i = p.x >= 50 ? 34 : symbol(p);
    add(dot(i, q.x, 1, q.z, 0.48, Math.atan2(-q.a, q.b), tints[i]));
  }
  for (const p of s.players) {
    if (p.dead || p.x > 50) continue;
    const before = previous.current?.players[p.id];
    const i = symbol(p);
    if (before && before.x < 50 && previous.current?.tick !== t) {
      const keys = ["cd", "special", "ult", "hit"] as const;
      keys.forEach((key, k) => {
        if (p[key] > before[key]) bursts.current.push({ t, p, k });
      });
      if (p.h > before.h && p.obj === before.obj)
        bursts.current.push({ t, p, k: 4 });
      if (p.count > before.count)
        bursts.current.push({ t, p, k: p.chainCD > 90 ? 6 : 5 });
      if (s.win === p.team && previous.current?.win === -2)
        bursts.current.push({ t, p, k: 7 });
    }
    const a = t * 0.17 + p.id;
    if (p.hit && before) {
      const origin = s.players.find(
        (source) =>
          source.team !== p.team &&
          source.obj === 2 &&
          source.cd > 0 &&
          Math.hypot(source.x - p.x, source.z - p.z) < 11,
      );
      if (origin) add(dot(30, p.x, 2.14, p.z, 0.97, -0.25, "#fff344"));
    }
    const status = p.burn
      ? 31
      : p.stop
        ? 8
        : p.slow
          ? 22
          : p.invert
            ? 2
            : p.hidden
              ? 32
              : !p.dead && p.obj < 0
                ? 30 + p.g
                : -1;
    if (status >= 0 && quality)
      for (let j = 0; j < 3; j++) {
        const b = a + 2.09 * j;
        add(
          dot(
            status,
            p.x + Math.sin(b) * 1.07,
            0.93 + 0.62 * Math.sin(b * 2),
            p.z + Math.cos(b) * 1.07,
            0.285,
            0.25 * Math.sin(b),
            tints[status],
          ),
        );
      }
    if (p.hit && Math.hypot(p.vx, p.vz) > 5)
      add(
        dot(
          16,
          p.x - p.vx * 0.082,
          0.31,
          p.z - p.vz * 0.082,
          0.67,
          Math.atan2(-p.vz, p.vx),
          "#fff5cc",
        ),
      );
  }
  previous.current = s;
  bursts.current = bursts.current
    .filter((e) => t >= e.t && t - e.t < [7, 15, 21, 8, 16, 14, 19, 50][e.k])
    .slice(-38);
  for (const { t: start, p, k } of bursts.current) {
    const i = symbol(p),
      f = (t - start) / [7, 15, 21, 8, 16, 14, 19, 50][k],
      n = Math.ceil([3, 6, 13, 4, 4, 7, 10, 18][k] * (0.4 + quality * 0.6));
    const angle = Math.atan2(p.b, p.a);
    const effect = k <= 2 ? emission(i, k) : undefined;
    for (let j = 0; j < n; j++) {
      const a =
        k === 0
          ? angle + (j - (n - 1) / 2) * (0.28 + i * 0.009)
          : angle +
            (j * Math.PI * 2) / n +
            f * (k === 2 ? 3 : 1) * (i % 2 ? 1 : -1) * (1 + i / 27);
      const d =
        k === 5 || k === 6
          ? 2.2 * (1 - f)
          : 0.43 + f * (k === 2 ? 3.78 : k === 1 ? 2.25 : 1.15);
      const art = k === 4 ? 33 : k >= 3 ? 34 : i;
      const u = j / Math.max(1, n - 1) - 0.5;
      let x = Math.cos(a) * d,
        z = Math.sin(a) * d,
        y = 0.82 + Math.sin(f * Math.PI) * 0.6 + (k === 4 ? f * 1.9 : 0);
      const forward = (depth: number, side: number) => {
        x = Math.cos(angle) * depth - Math.sin(angle) * side;
        z = Math.sin(angle) * depth + Math.cos(angle) * side;
      };
      switch (effect?.curve) {
        case "inhale":
          x = Math.cos(a + f * 4) * (1 - f) * 4;
          z = Math.sin(a + f * 4) * (1 - f) * 4;
          break;
        case "beam":
          forward(0.65 + d * 0.65 + u * 1.3, 0.24 * Math.cos(j * 1.9));
          break;
        case "cone":
          forward(1 + f * (1 + k), u * d * 1.8);
          break;
        case "lift":
          y += f * (1.7 + u);
          x *= 0.5;
          z *= 0.5;
          break;
        case "fall":
          y += (1 - f) * 3;
          break;
        case "plane":
          forward(3.8 + Math.sin(j) * 0.16, u * (2.7 + k));
          y = 0.27 + f;
          break;
        case "shell":
          x = Math.cos(a) * 1.44;
          z = Math.sin(a) * 1.44;
          y = 1 + Math.sin(j * 1.31 + f) * 0.74;
          break;
        case "trail":
          forward(-d, u * 1.44);
          break;
        case "spin":
          y = 0.51 + Math.sin(j * 2 + f * 5) * 0.24;
          break;
        case "pulse":
          y = 0.55;
          break;
      }
      if (effect?.key === "heal" || effect?.key === "sanctuary") y += 0.5;
      if (p.g === 1 && k <= 2 && quality > 0.2 && j % 3 === 0)
        add(dot(31, p.x + x, y + 0.38, p.z + z, 0.29, 0, "#ffab28"));
      if (k <= 2 && quality > 0.35 && j % 2 === 0) {
        const a2 = a + 0.16 + i * 0.013;
        add(
          dot(
            34,
            p.x + Math.cos(a2) * d * 0.67,
            1.35,
            p.z + Math.sin(a2) * d * 0.67,
            0.29,
            a2,
            tints[i],
          ),
        );
      }
      add(
        dot(
          art,
          p.x + x,
          y,
          p.z + z,
          (0.28 + 0.16 * (j % 2)) * (1 - f * 0.72),
          a,
          tints[art] && j % 3 ? tints[art] : k === 6 ? "#ffc741" : "#fff6cc",
        ),
      );
    }
  }
  for (const q of s.zones)
    if (
      q.kind === "out" ||
      q.kind === "break" ||
      q.kind === "in" ||
      q.kind === "sanctuary"
    ) {
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3 + t * 0.117,
          r =
            q.kind === "sanctuary"
              ? 2.3
              : q.kind === "in"
                ? q.time * 0.17
                : 2 - q.time * 0.18;
        add(
          dot(
            q.kind === "sanctuary" ? 33 : 34,
            q.x + Math.sin(a) * r,
            0.68 + Math.cos(a) * 0.36,
            q.z + Math.cos(a) * r,
            0.39,
            a,
            q.kind === "break" ? "#ffc346" : "#67ffe0",
          ),
        );
      }
    }
  return (
    <>
      {[...by].map(([i, points]) => (
        <Sprites i={i} key={i} points={points} />
      ))}
    </>
  );
}
