import R from "@dimforge/rapier3d-compat";
import {
  items,
  hp,
  layout,
  dist,
  input,
  type V,
  type Input,
  type Options,
} from "../../../packages/shared/src/data";
export const ready = R.init();
const clamp = (n: number, l = 19) => Math.max(-l, Math.min(l, n));
const pos = (p: V, a: number, b: number, r: number) => ({
  x: clamp(p.x + a * r),
  z: clamp(p.z + b * r, 13),
});
const nearest = <T extends V>(p: V, x: T[]) =>
  x.sort((a, b) => dist(p, a) - dist(p, b))[0];
export const balance = { exit: 18, respawn: 270, broken: 30 };
function player(id: number, o: Options) {
  const team = o.mode === 1 ? id : id % 2,
    angle = (id * 2 * Math.PI) / o.size;
  const x = o.mode === 1 ? 17 * Math.cos(angle) : team ? 17 : -17,
    z =
      o.mode === 1
        ? 11 * Math.sin(angle)
        : o.size === 2
          ? 0
          : (Math.floor(id / 2) - 1) * 5;
  return {
    x,
    z,
    id,
    team,
    name: "CPU " + (id + 1),
    bot: true,
    g: id % 4,
    h: hp[id % 4],
    max: hp[id % 4],
    obj: -1,
    meter: 0,
    dead: 0,
    shield: 30,
    hidden: 0,
    mark: 0,
    blind: 0,
    slow: 0,
    stop: 0,
    invert: 0,
    burn: 0,
    reflect: 0,
    guard: 0,
    boost: 0,
    fly: 0,
    spin: 0,
    cd: 0,
    special: 0,
    dash: 0,
    swap: 0,
    last: -1,
    chain: 0,
    chainCD: 0,
    spirit: hp[id % 4],
    escape: 0,
    k: 0,
    d: 0,
    assist: 0,
    damage: 0,
    heal: 0,
    count: 0,
    souls: 0,
    seq: 0,
    hit: 0,
    ult: 0,
    vx: 0,
    vz: 0,
    a: 1,
    b: 0,
    usage: {} as Record<number, number>,
  };
}
export type Player = ReturnType<typeof player>;
type Zone = V & { kind: string; r: number; time: number; id: number };
type Shot = V & {
  a: number;
  b: number;
  life: number;
  d: number;
  id: number;
  kind: string;
};
type Wall = V & { w: number; l: number; h: number; time: number };
export class Match {
  world = new R.World({ x: 0, y: 0, z: 0 });
  bodies = new Map<Player | Wall | Shot, R.RigidBody>();
  sensors: R.Collider[] = [];
  controls: Input[] = [];
  hits: Map<number, number>[] = [];
  players: Player[] = [];
  walls: Wall[] = [];
  shots: Shot[] = [];
  zones: Zone[] = [];
  souls: V[] = [];
  chests = [
    { x: -18, z: 0 },
    { x: 18, z: 0 },
  ];
  objects = items.map((i) => ({
    id: i.id,
    x: 0,
    z: 0,
    h: i.h,
    owner: -1,
    time: 0,
  }));
  tick = 0;
  win = -2;
  score = [0, 0];
  hold = [0, 0];
  radius = 24;
  lesson = 0;
  constructor(public o: Options) {
    this.world.timestep = 1 / 30;
    for (const [x, z, w, l, h] of layout(o.map)) this.wall(x, z, w, l, h);
    for (const i of [-1, 1]) {
      this.wall(20.5 * i, 0, 1, 30, -1);
      this.wall(0, 14.5 * i, 42, 1, -1);
    }
    for (let i = 0; i < o.size; i++) {
      const p = player(i, o);
      this.players.push(p);
      this.controls.push(input());
      this.hits.push(new Map());
      const body = this.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(p.x, 0, p.z)
          .enabledTranslations(true, false, true)
          .lockRotations(),
      );
      this.world.createCollider(
        R.ColliderDesc.ball(0.64).setCollisionGroups(0x10003).setFriction(0),
        body,
      );
      this.bodies.set(p, body);
    }
    for (const obj of this.objects) {
      const j = (obj.id + o.map * 7) % 30;
      obj.x = [-15, -9, -2, 2, 9, 15][j % 6];
      obj.z = [-11, -5, 0, 5, 11][Math.floor(j / 6)];
      if (Math.abs(obj.x) === 9 && Math.abs(obj.z) === 5) obj.z *= 0.62;
      if (Math.abs(obj.x) === 2 && Math.abs(obj.z) === 11) obj.x *= 0.5;
      this.sensors.push(
        this.world.createCollider(
          R.ColliderDesc.ball(3.5)
            .setSensor(true)
            .setTranslation(obj.x, 0, obj.z)
            .setCollisionGroups(0x20001),
        ),
      );
    }
    if (o.mode === 2) this.score = [4800, 4800];
  }
  wall(x: number, z: number, w: number, l: number, h: number, time = 0) {
    let wall = { x, z, w, l, h, time };
    this.walls.push(wall);
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(x, 0, z),
    );
    this.world.createCollider(
      R.ColliderDesc.cuboid(w / 2, 1, l / 2).setCollisionGroups(0x20001),
      body,
    );
    this.bodies.set(wall, body);
  }
  remove(w: Wall | Shot) {
    this.world.removeRigidBody(this.bodies.get(w)!);
    this.bodies.delete(w);
  }
  warp(p: Player, v: V) {
    p.x = v.x;
    p.z = v.z;
    this.bodies.get(p)!.setTranslation({ x: p.x, y: 0, z: p.z }, true);
  }
  exit(p: Player, broken = false) {
    const obj = this.objects[p.obj];
    if (!obj) return;
    Object.assign(obj, {
      x: p.x,
      z: p.z,
      h: broken ? 0 : p.h,
      time: broken ? balance.respawn : 0,
      owner: -1,
    });
    this.sensors[p.obj].setTranslation({ x: p.x, y: 0, z: p.z });
    this.sensors[p.obj].setEnabled(!broken);
    p.last = p.obj;
    p.obj = -1;
    p.chain = 75;
    p.swap = broken ? 30 : 9;
    p.shield = broken ? balance.broken : p.escape ? 0 : balance.exit;
    p.escape = 60;
    p.max = hp[p.g];
    p.h = Math.max(1, p.spirit - (broken ? 20 : 0));
    p.vx = -p.a * 12;
    p.vz = -p.b * 12;
    if (p.g === 2) p.hidden = 60;
    this.zone(p, broken ? "break" : "out", p, 2, 9);
  }
  take(p: Player, target = -1) {
    if (p.swap || p.dead) return false;
    const near = this.objects.filter(
      (o) => o.owner === -1 && !o.time && dist(p, o) <= 3.5,
    );
    const obj =
      target < 0 ? nearest(p, near) : near.find((o) => o.id === target);
    if (!obj) return false;
    this.exit(p);
    p.spirit = p.h;
    if (p.chain && obj.id !== p.last && !p.chainCD) {
      p.meter = Math.min(100, p.meter + 7);
      p.chainCD = 100;
    }
    p.obj = obj.id;
    p.max = items[obj.id].h;
    p.h = obj.h;
    p.count++;
    p.usage[obj.id] = (p.usage[obj.id] || 0) + 1;
    p.swap = 24;
    p.hidden = 0;
    p.vx = p.vz = 0;
    obj.owner = p.id;
    this.sensors[obj.id].setEnabled(false);
    this.zone(p, "in", p, 1.8, 10);
    this.warp(p, obj);
    return true;
  }
  zone(p: Player, kind: string, v: V, r: number, time: number) {
    this.zones.push({ x: v.x, z: v.z, kind, r, time, id: p.id });
  }
  heal(p: Player, q: Player, n: number) {
    const amt = Math.min(q.max - q.h, n);
    q.h += amt;
    p.heal += amt;
  }
  hurt(p: Player, q: Player, n: number, force = 3, kind = "") {
    if (q.dead || q.shield || (q.team === p.team && q !== p)) return;
    if (q.guard) n = Math.ceil(n * 0.32);
    if (q !== p) {
      p.damage += Math.min(n, q.h);
      p.meter = Math.min(100, p.meter + Math.ceil(n * 0.5));
      this.hits[q.id].set(p.id, this.tick);
      let d = dist(p, q) || 1;
      q.vx += ((q.x - p.x) / d) * force;
      q.vz += ((q.z - p.z) / d) * force;
      if (kind !== "dot" && (p.g === 1 || ["heat", "fire"].includes(kind)))
        q.burn = 60;
    }
    if (["ice", "foam", "slow", "time", "flood"].includes(kind)) q.slow = 45;
    if (["bind", "freeze", "trap"].includes(kind))
      q.stop = kind === "freeze" ? 51 : 24;
    if (kind === "flash") q.blind = 36;
    if (kind === "invert") q.invert = 75;
    q.h -= n;
    q.hit = 5;
    if (q.h > 0) return;
    if (q.obj >= 0) {
      this.exit(q, true);
      return;
    }
    q.dead = this.o.mode === 1 ? 99999 : 90;
    q.d++;
    q.h = 0;
    if (p !== q) p.k++;
    for (const [id, t] of this.hits[q.id])
      if (id !== p.id && this.tick - t < 150) this.players[id].assist++;
    this.hits[q.id].clear();
    while (q.souls > 0) {
      this.souls.push(pos(q, Math.random() - 0.5, Math.random() - 0.5, 2));
      q.souls--;
    }
    this.bodies.get(q)!.setEnabled(false);
  }
  area(p: Player, v: V, r: number, n: number, force: number, kind: string) {
    for (const q of this.players)
      if (!q.dead && dist(q, v) <= r) {
        if (kind === "heal" || kind === "sanctuary") {
          if (p.team === q.team) this.heal(p, q, n);
        } else if (q !== p) {
          this.hurt(p, q, n, kind === "vortex" ? 0 : force, kind);
          if (kind === "vortex" && q.team !== p.team && !q.shield) {
            q.vx = (v.x - q.x) * 4;
            q.vz = (v.z - q.z) * 4;
          }
        }
      }
    if (
      this.o.mode === 2 &&
      dist(v, this.chests[1 - p.team]) <= r &&
      !["heal", "sanctuary"].includes(kind)
    )
      this.score[1 - p.team] = Math.max(0, this.score[1 - p.team] - n);
  }
  shoot(p: Player, v: V, angle: number, d: number, r: number, kind: string) {
    if (this.shots.length >= 200) return;
    const a = Math.cos(angle) * 0.68,
      b = Math.sin(angle) * 0.68;
    const s = {
      x: v.x,
      z: v.z,
      id: p.id,
      a,
      b,
      d,
      life: Math.ceil(r / 0.68),
      kind,
    };
    this.shots.push(s);
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(s.x, 0, s.z)
        .setLinvel(a * 30, 0, b * 30)
        .setCcdEnabled(true),
    );
    this.world.createCollider(
      R.ColliderDesc.ball(0.18).setCollisionGroups(0x40002).setSensor(true),
      body,
    );
    this.bodies.set(s, body);
  }
  cast(p: Player, k: number) {
    let item = items[p.obj],
      kind =
        item?.skills[k][1] ??
        (k ? ["turbo", "ram", "shadow", "heal"][p.g] : "shot");
    if (k === 2) {
      if (!item || p.meter < 100) return;
      p.meter = 0;
      p.ult = 20;
    }
    if (k === 1) {
      if (p.special) return;
      p.special = (item?.t ?? 5) * 30;
    }
    if (!k) {
      if (p.cd) return;
      p.cd = item?.c ?? 9;
    }
    p.hidden = 0;
    const n = (item?.d ?? 8) * [1, 2, 4][k],
      r = item?.r ?? 12,
      angle = Math.atan2(p.b, p.a),
      ahead = pos(p, p.a, p.b, 4);
    let radius = k === 2 ? 8 : k ? 5 : r;
    switch (kind) {
      case "immune":
        p.shield = 100;
        break;
      case "guard":
        p.guard = 95;
        break;
      case "reflect":
      case "barrier":
        for (const q of this.players)
          if (
            q === p ||
            (kind === "barrier" && q.team === p.team && dist(q, p) < 7)
          )
            q.reflect = k * 60;
        break;
      case "mark":
      case "scan":
        for (const q of this.players)
          if (q.team !== p.team && (k === 2 || dist(q, p) < 12))
            q.mark = 120 * k;
        break;
      case "wall":
      case "fort":
        this.wall(
          ahead.x,
          ahead.z,
          Math.abs(p.a) > 0.7 ? 1 : k * 4,
          Math.abs(p.a) > 0.7 ? k * 4 : 1,
          90 * k,
          150,
        );
        break;
      case "shadow":
        p.hidden = 65;
        p.shield = 15;
        this.warp(p, ahead);
        break;
      case "fly":
        p.fly = 85;
        break;
      case "turbo":
        p.boost = k * 60;
        p.vx = p.a * 24;
        p.vz = p.b * 24;
        break;
      case "jump":
        p.fly = 12;
        this.zone(p, "land", ahead, 5, 13);
        p.vx = p.a * 25;
        p.vz = p.b * 25;
        break;
      case "drift":
      case "ram":
      case "rush":
        p.vx = p.a * 22;
        p.vz = p.b * 22;
        if (kind === "rush") this.zone(p, kind, p, 3, 50);
        this.area(p, pos(p, p.a, p.b, 2), 2.7, n, 12, kind);
        break;
      case "decoy":
      case "clone":
      case "sanctuary":
      case "trap":
      case "time":
      case "vortex":
      case "air":
      case "poison":
      case "smoke":
        this.zone(
          p,
          kind,
          kind === "sanctuary" ? p : ahead,
          k === 2 ? 5 : 3,
          kind === "air" ? 45 : 120,
        );
        return;
      case "burst":
      case "spiral":
      case "avalanche":
        this.zone(p, kind, p, 1, 48);
        return;
      case "hit":
      case "pull":
      case "spin":
      case "heal":
      case "quake":
      case "push":
      case "bomb":
      case "inflate":
      case "flash":
      case "freeze":
      case "slow":
      case "invert":
      case "chord":
        if (kind === "spin") p.spin = 20;
        if (kind === "inflate") p.fly = 16;
        this.area(
          p,
          p,
          radius,
          n,
          kind === "pull" ? -14 : kind === "push" || k === 2 ? 24 : 6,
          kind,
        );
        break;
      default: {
        let count =
          kind === "ring"
            ? 32
            : kind === "fan"
              ? 5
              : kind === "flood"
                ? 15
                : kind === "foam" || kind === "heat"
                  ? 3
                  : 1;
        for (let i = 0; i < count; i++)
          this.shoot(
            p,
            p,
            angle +
              (i - (count - 1) / 2) * (kind === "ring" ? Math.PI / 16 : 0.15),
            count > 1 ? Math.ceil(n / 2) : n,
            kind === "rocket" ? 14 : r,
            kind,
          );
        return;
      }
    }
    this.zone(p, "fx" + kind, p, Math.min(8, radius), 8);
  }
  visible(q: Player) {
    return (
      q.mark ||
      (!q.hidden &&
        !this.zones.some((z) => z.kind === "smoke" && dist(z, q) < z.r))
    );
  }
  // A shared occupancy grid lets bots route around walls without learning enemy positions.
  grid = new Uint8Array(39 * 27);
  paths = new Map<number, { until: number; goal: V; route: V[] }>();
  route(p: Player, goal: V) {
    if (p.fly || p.obj === 17 || dist(p, goal) < 2) return goal;
    const index = (v: V) =>
      (Math.round(clamp(v.z, 13)) + 13) * 39 + Math.round(clamp(v.x)) + 19;
    const xy = (i: number) => ({
      x: (i % 39) - 19,
      z: Math.floor(i / 39) - 13,
    });
    let cached = this.paths.get(p.id);
    if (!cached || this.tick >= cached.until || dist(goal, cached.goal) > 2) {
      const a = index(p),
        b = index(goal),
        prev = new Int16Array(this.grid.length).fill(-1);
      const queue = [a];
      prev[a] = a;
      let best = a,
        remaining = Infinity;
      for (let j = 0; j < queue.length; j++) {
        const cur = queue[j],
          d = dist(xy(cur), goal);
        if (d < remaining) {
          best = cur;
          remaining = d;
        }
        if (cur === b) break;
        for (const n of [cur + 1, cur - 1, cur + 39, cur - 39]) {
          if (
            prev[n] !== -1 ||
            this.grid[n] ||
            Math.abs((cur % 39) - (n % 39)) > 1
          )
            continue;
          prev[n] = cur;
          queue.push(n);
        }
      }
      const route: V[] = [];
      for (let j = best; j !== a; j = prev[j]) route.unshift(xy(j));
      cached = { goal: { x: goal.x, z: goal.z }, until: this.tick + 34, route };
      this.paths.set(p.id, cached);
    }
    while (cached.route.length && dist(p, cached.route[0]) < 0.83)
      cached.route.shift();
    return cached.route[0] || goal;
  }
  bot(p: Player) {
    const { mode, diff } = this.o,
      i = this.controls[p.id];
    const enemy = nearest(
      p,
      this.players.filter(
        (q) => q.team !== p.team && !q.dead && this.visible(q),
      ),
    );
    let aim: V | undefined = enemy;
    if (mode === 2 && (!enemy || dist(p, enemy) > 6))
      aim = this.chests[1 - p.team];
    let goal: V =
      mode === 0
        ? nearest(p, [...this.souls]) || { x: 0, z: 0 }
        : mode === 2
          ? this.chests[1 - p.team]
          : mode === 3
            ? { x: ((p.id % 3) - 1) * 2, z: 0 }
            : enemy || { x: 0, z: 0 };
    if (
      aim &&
      mode === 2 &&
      dist(p, aim) < (items[p.obj]?.r ?? 12) * 0.65 &&
      dist(p, aim) > 3
    )
      goal = p;
    if (mode === 0 && p.souls >= 4 && this.score[p.team] >= 10)
      goal = this.chests[p.team];
    const options = this.objects.filter(
      (v) =>
        v.owner < 0 &&
        !v.time &&
        dist(v, p) < (p.obj < 0 ? 6 : 3.5) &&
        v.id !== p.last,
    );
    const obj = options.sort(
      (a, b) => dist(a, p) - dist(b, p) + (diff * (b.h - a.h)) / 100,
    )[0];
    i.keys = "";
    i.target = -1;
    if (obj && (p.obj < 0 || (p.h < p.max * 0.25 && obj.h > p.h + 30))) {
      goal = obj;
      if (dist(p, obj) < 3.5) {
        i.keys += "e";
        i.target = obj.id;
      }
    }
    if (mode === 3 && Math.hypot(p.x, p.z) < 3.8 && enemy && dist(p, enemy) < 5)
      goal = { x: -enemy.x * 0.42, z: -enemy.z * 0.42 };
    if (mode === 1 && Math.hypot(p.x, p.z) > this.radius - 2)
      goal = { x: 0, z: 0 };
    else if (diff && p.h < 20 && enemy && dist(p, enemy) < 5)
      goal = pos(p, p.x - enemy.x, p.z - enemy.z, 2);
    if (aim) {
      const decoy = this.zones.find(
        (z) =>
          z.kind === "decoy" &&
          this.players[z.id].team !== p.team &&
          dist(p, z) < 9,
      );
      if (decoy && diff !== 2) aim = decoy;
      const err = (Math.random() - 0.5) * [0.7, 0.28, 0.09][diff],
        a =
          Math.atan2(
            aim.z - p.z + (diff === 2 && aim === enemy ? enemy.vz * 0.16 : 0),
            aim.x - p.x + (diff === 2 && aim === enemy ? enemy.vx * 0.16 : 0),
          ) + err;
      i.a = Math.cos(a);
      i.b = Math.sin(a);
      if (dist(p, aim) < 13) i.keys += "f";
      if (dist(p, aim) < 7) i.keys += "sr";
      if (dist(p, aim) < 3 && diff) i.keys += "d";
      if (
        mode !== 1 &&
        mode !== 2 &&
        dist(p, goal) < 2 &&
        dist(p, aim) > 3 &&
        mode !== 3
      )
        goal = aim;
    }
    goal = this.route(p, goal);
    let angle = Math.atan2(goal.z - p.z, goal.x - p.x);
    for (const offset of [0, 0.7, -0.7, 1.35, -1.35, 1.8, -1.8]) {
      const test = pos(
        p,
        Math.cos(angle + offset),
        Math.sin(angle + offset),
        1.05,
      );
      if (
        !(
          this.o.map === 3 &&
          this.tick % 90 > 65 &&
          Math.abs(test.x) < 4 &&
          Math.abs(test.z) < 1.5
        ) &&
        !this.walls.some(
          (w) =>
            Math.abs(test.x - w.x) < w.w / 2 + 0.61 &&
            Math.abs(test.z - w.z) < w.l / 2 + 0.61,
        ) &&
        !this.zones.some(
          (z) =>
            ["trap", "poison", "air"].includes(z.kind) && dist(test, z) < z.r,
        )
      ) {
        angle += offset;
        break;
      }
    }
    i.x = dist(p, goal) < 0.6 ? 0 : Math.cos(angle);
    i.z = dist(p, goal) < 0.6 ? 0 : Math.sin(angle);
  }
  step() {
    if (this.win !== -2) return;
    const t = ++this.tick,
      { map, mode, training, diff } = this.o;
    for (const obj of this.objects)
      if (obj.time && !--obj.time) {
        obj.h = items[obj.id].h;
        this.sensors[obj.id].setEnabled(true);
      }
    if (map === 1 && t % 240 === 1) this.wall(0, 0, 1, 6, 150, 100);
    if (map === 4 && t % 180 === 1) this.wall(0, Math.sin(t) * 6, 6, 1, 80, 90);
    this.walls = this.walls.filter((w) => {
      if ((w.time && !--w.time) || w.h === 0.01) {
        this.remove(w);
        return false;
      }
      if (map === 2 && w.h > 0 && !w.time) {
        w.x += Math.sin(t / 35) * 0.048;
        this.bodies.get(w)!.setTranslation({ x: w.x, y: 0, z: w.z }, true);
      }
      return true;
    });
    if (t % 15 === 1) {
      this.grid.fill(0);
      for (const w of this.walls) {
        for (
          let z = Math.max(-13, Math.ceil(w.z - w.l / 2 - 0.63));
          z <= Math.min(13, w.z + w.l / 2 + 0.63);
          z++
        )
          for (
            let x = Math.max(-19, Math.ceil(w.x - w.w / 2 - 0.63));
            x <= Math.min(19, w.x + w.w / 2 + 0.63);
            x++
          )
            this.grid[(z + 13) * 39 + x + 19] = 1;
      }
    }
    for (const p of this.players) {
      const body = this.bodies.get(p)!;
      if (p.dead) {
        if (!--p.dead) {
          body.setEnabled(true);
          this.warp(p, player(p.id, this.o));
          p.h = p.max;
          p.shield = 50;
          p.burn = 0;
        }
        continue;
      }
      if (training && this.lesson < 8 && p.bot) continue;
      for (const key of [
        "shield",
        "hidden",
        "mark",
        "blind",
        "slow",
        "stop",
        "invert",
        "burn",
        "reflect",
        "guard",
        "boost",
        "fly",
        "spin",
        "cd",
        "special",
        "dash",
        "swap",
        "chain",
        "escape",
        "chainCD",
        "hit",
        "ult",
      ] as const)
        if (p[key]) p[key]--;
      if (p.bot && t % [15, 7, 3][diff] === p.id % [15, 7, 3][diff])
        this.bot(p);
      const i = this.controls[p.id];
      p.seq = i.seq;
      if (p.burn && t % 15 === 0)
        this.hurt(
          this.players[[...this.hits[p.id].keys()].at(-1) ?? p.id],
          p,
          2,
          0,
          "dot",
        );
      if (p.g === 3 && p.obj >= 0 && t % 15 === 0) this.heal(p, p, 1);
      if (mode === 1 && Math.hypot(p.x, p.z) > this.radius && t % 10 === 0)
        this.hurt(p, p, 7);
      if (p.dead) continue;
      if (training && !p.bot && this.lesson < 8) {
        p.meter = 100;
        p.special = 0;
        p.shield = 3;
      }
      const keys = p.stop ? "" : i.keys;
      p.a = i.a;
      p.b = i.b;
      if (keys.includes("q") && !p.swap) this.exit(p);
      if (keys.includes("e")) this.take(p, i.target);
      if (keys.includes("r")) this.cast(p, 2);
      if (keys.includes("s")) this.cast(p, 1);
      if (keys.includes("f")) this.cast(p, 0);
      if (keys.includes("d") && !p.dash) {
        p.dash = 60;
        p.shield = 7;
        p.vx = (i.x || i.z ? i.x : p.a) * 21;
        p.vz = (i.x || i.z ? i.z : p.b) * 21;
      }
      if (
        training &&
        !p.bot &&
        [
          Math.hypot(i.x, i.z) > 0.1,
          p.cd > 0 && p.obj < 0,
          p.obj >= 0,
          p.obj >= 0 && keys.includes("f") && !!p.cd,
          p.obj >= 0 && keys.includes("s") && !!p.special,
          keys.includes("r") && !!p.ult,
          p.obj < 0,
          p.obj >= 0 && p.last !== p.obj,
          p.k > 0,
        ][this.lesson]
      ) {
        if (++this.lesson === 9) this.win = p.team;
        else if (this.lesson === 7) {
          const next = this.objects.find(
            (o) => o.id !== p.last && o.owner < 0 && !o.time,
          )!;
          Object.assign(next, pos(p, 0, 1, 2));
          this.sensors[next.id].setTranslation({ x: next.x, y: 0, z: next.z });
        }
      }
      let speed =
        (p.obj < 0
          ? p.g === 0
            ? 7.6
            : 7
          : items[p.obj].s * (p.g === 0 ? 1.1 : 1)) *
        (p.stop ? 0 : p.slow ? 0.45 : p.boost ? 1.85 : 1) *
        (p.invert ? -1 : 1);
      let belt = 0;
      if (Math.abs(p.z) < 1.5) {
        if (map === 3 || map === 1) belt = map === 3 ? 4 : 2;
        if (map === 3 && t % 90 === 0 && Math.abs(p.x) < 4) this.hurt(p, p, 20);
        if (map === 4 && Math.abs(p.x) < 3) p.invert = 10;
      }
      if (
        (map === 4 || map === 0) &&
        Math.abs(p.z) > 12 &&
        Math.abs(p.x) < 2 &&
        !p.swap
      ) {
        this.warp(p, { x: 0, z: -Math.sign(p.z) * 11 });
        p.swap = 30;
      }
      if (map === 3 && Math.abs(p.x) > 8 && Math.abs(p.z) < 3 && t % 60 === 0) {
        p.vz = 14;
        this.hurt(p, p, 7);
      }
      body.enableCcd(!!p.fly || Math.hypot(p.vx, p.vz) > 12);
      body
        .collider(0)
        .setCollisionGroups(p.fly || p.obj === 17 ? 0x10001 : 0x10003);
      body.setLinvel(
        { x: p.vx + i.x * speed + belt, y: 0, z: p.vz + i.z * speed },
        true,
      );
      p.vx *= p.obj === 16 ? 0.9 : 0.81;
      p.vz *= p.obj === 16 ? 0.9 : 0.81;
      if (!p.bot) i.keys = "";
    }
    this.world.step();
    for (const p of this.players)
      if (!p.dead) {
        const v = this.bodies.get(p)!.translation();
        p.x = clamp(v.x, 19.35);
        p.z = clamp(v.z, 13.35);
        if (v.x !== p.x || v.z !== p.z) this.warp(p, p);
      }
    this.shots = this.shots.filter((s) => {
      const p = this.players[s.id],
        v = this.bodies.get(s)!.translation();
      s.x = v.x;
      s.z = v.z;
      let end = --s.life <= 0;
      const w = this.walls.find(
        (w) =>
          Math.abs(s.x - w.x) < w.w / 2 + 0.15 &&
          Math.abs(s.z - w.z) < w.l / 2 + 0.15,
      );
      if (w && s.kind !== "beam") {
        if (w.h > 0) {
          w.h = Math.max(0.01, w.h - s.d);
          if (w.h === 0.01) this.zone(p, "break", w, 2, 10);
        }
        end = true;
      } else if (mode === 2 && dist(s, this.chests[1 - p.team]) < 1.4) {
        this.score[1 - p.team] = Math.max(0, this.score[1 - p.team] - s.d);
        end = true;
      } else {
        const q = this.players.find(
          (q) => q.team !== p.team && !q.dead && dist(s, q) < 0.97,
        );
        if (q) {
          if (q.reflect) {
            s.id = q.id;
            s.a *= -1;
            s.b *= -1;
            this.bodies
              .get(s)!
              .setLinvel({ x: s.a * 30, y: 0, z: s.b * 30 }, true);
            return true;
          }
          this.hurt(p, q, s.d, s.kind === "wave" ? 11 : 4, s.kind);
          end = true;
        }
      }
      if (end) {
        if (s.kind === "rocket") this.area(p, s, 2, 12, 10, "");
        this.remove(s);
      }
      return !end;
    });
    this.zones = this.zones.filter((z) => {
      const p = this.players[z.id],
        k = z.kind;
      if (
        z.time % 10 === 0 &&
        ["time", "sanctuary", "trap", "poison", "vortex", "air"].includes(k)
      )
        this.area(
          p,
          z,
          z.r,
          k === "sanctuary" ? 6 : k === "air" ? 14 : 4,
          k === "vortex" ? -14 : 0,
          k,
        );
      if (k === "land" && z.time === 1) this.area(p, z, 5, 65, 18, k);
      if (k === "rush" && z.time % 12 === 0) {
        p.vx = p.a * 22;
        p.vz = p.b * 22;
        this.area(p, p, 3, 25, 10, k);
      }
      if (k === "clone" && z.time % 12 === 0)
        this.shoot(p, z, Math.atan2(p.b, p.a), 12, 12, k);
      if (["spiral", "burst", "avalanche"].includes(k) && z.time % 2 === 0)
        this.shoot(
          p,
          p,
          k === "spiral"
            ? z.time * 0.49
            : Math.atan2(p.b, p.a) + Math.sin(t) * (k === "burst" ? 0.1 : 0.5),
          13,
          14,
          k,
        );
      return --z.time > 0;
    });
    this.decide();
  }
  decide() {
    const { mode, training } = this.o;
    if (training) {
      if (this.tick >= 10800 && this.win === -2) this.win = -1;
      return;
    }
    const alive = this.players.filter((p) => !p.dead);
    if (mode === 1) {
      this.radius = Math.max(1, 24 - this.tick / 235);
      if (alive.length <= 1) this.win = alive[0]?.team ?? -1;
      else if (this.tick >= 5400) {
        const best = Math.max(...alive.map((p) => p.h));
        this.win =
          alive.filter((p) => p.h === best).length === 1
            ? alive.find((p) => p.h === best)!.id
            : -1;
      }
      return;
    }
    if (mode === 0) {
      if (this.tick % 90 === 1 && this.souls.length < 15)
        this.souls.push({ x: Math.random() * 8 - 4, z: Math.random() * 6 - 3 });
      this.souls = this.souls.filter((s) => {
        const p = alive.find((p) => dist(p, s) < 1.25);
        if (p) p.souls++;
        return !p;
      });
      this.score = [0, 1].map((i) =>
        alive.reduce((n, p) => n + (p.team === i ? p.souls : 0), 0),
      );
      this.hold = this.score.map((n, i) => (n >= 10 ? this.hold[i] + 1 : 0));
    }
    if (mode === 3) {
      const inside = alive.filter((p) => Math.hypot(p.x, p.z) < 4);
      if (inside.length && inside.every((p) => p.team === inside[0].team))
        this.score[inside[0].team] += inside.some((p) => p.max >= 155)
          ? 0.09
          : 0.065;
    }
    const [a, b] = this.score;
    if (
      this.tick >= 5400 ||
      (mode === 2 && Math.min(a, b) <= 0) ||
      (mode === 3 && Math.max(a, b) >= 100) ||
      (mode === 0 && Math.max(...this.hold) >= 300)
    )
      this.win =
        mode === 0 && this.hold.includes(300) && this.hold[0] !== this.hold[1]
          ? this.hold.indexOf(300)
          : a === b
            ? -1
            : a > b
              ? 0
              : 1;
  }
  snapshot() {
    const {
      tick,
      score,
      hold,
      win,
      radius,
      lesson,
      players,
      shots,
      objects,
      walls,
      zones,
      souls,
      chests,
      o,
    } = this;
    return {
      tick,
      score,
      hold,
      win,
      radius,
      lesson,
      players,
      shots,
      objects,
      walls,
      zones,
      souls,
      chests,
      o,
    };
  }
}
export type State = ReturnType<Match["snapshot"]>;
