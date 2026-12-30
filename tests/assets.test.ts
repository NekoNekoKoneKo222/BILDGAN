import { it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { layout, items, maps, ghosts } from "../packages/shared/src/data";
import { files, motions } from "../apps/client/src/art";
import { emission } from "../apps/client/src/effects";
it("90 distinct skill signatures cover all three tiers", () => {
  const profiles = items.flatMap((i) =>
    [0, 1, 2].map((k) => emission(i.id, k)),
  );
  expect(new Set(profiles.map((p) => JSON.stringify(p))).size).toBe(90);
  expect(profiles.every((p) => p.tint && p.curve && p.key)).toBe(true);
});
const path = "apps/client/public/";
it("complete asset manifest", () => {
  expect(files.length).toBe(items.length + ghosts.length + maps.length);
  expect(new Set(files).size).toBe(39);
  expect(JSON.parse(readFileSync(path + "art/index.json", "utf8"))).toEqual(
    files,
  );
  expect(existsSync(path + "logo.svg")).toBe(true);
});
it.each(files)(
  "%s loads, has a portrait, material, metric bounds and playable animation",
  async (name) => {
    const i = files.indexOf(name);
    const img = readFileSync(path + "portraits/" + name + ".png");
    expect(img.toString("ascii", 1, 4)).toBe("PNG");
    expect(img.byteLength).toBeGreaterThan(1500);
    const raw = readFileSync(path + "art/" + name + ".glb");
    expect(raw.readUInt32LE(8)).toBe(raw.length);
    const gl = await new GLTFLoader().parseAsync(
      Uint8Array.from(raw).buffer,
      "",
    );
    const model = gl.scene;
    let tris = 0;
    model.traverse((node) => {
      if (!(node instanceof T.Mesh)) return;
      const g = node.geometry;
      expect(node.material.vertexColors).toBe(true);
      expect(g.attributes.color.count).toBe(g.attributes.position.count);
      // GLB interleaves normalized RGBA bytes with floats; validate the decoded attributes.
      for (const attr of [g.attributes.normal, g.attributes.position]) {
        for (let j = 0; j < attr.count; j++)
          if (!Number.isFinite(attr.getX(j) + attr.getY(j) + attr.getZ(j)))
            throw Error("nonfinite vertex " + j);
      }
      expect(
        g.index.array.every((v: number) => v < g.attributes.position.count),
      ).toBe(true);
      tris += g.index.count / 3;
    });
    expect(tris).toBeGreaterThan(1000);
    const bounds = (key: string) =>
      new T.Box3().setFromObject(model.getObjectByName(key)!);
    if (i < 34) {
      for (const key of ["Shell", "Spirit", "Motion", "Aura"])
        expect(bounds(key).isEmpty()).toBe(false);
      const b = new T.Box3().setFromObject(model),
        dim = b.getSize(new T.Vector3());
      expect(b.min.y).toBeGreaterThan(-0.21);
      expect(dim.y).toBeGreaterThan(0.8);
      expect(dim.y).toBeLessThan(3);
      expect(dim.x).toBeGreaterThan(0.78);
      expect(dim.x).toBeLessThan(3.25);
      expect(
        bounds("Shell").distanceToPoint(new T.Vector3(0, 0.55, 0)),
      ).toBeLessThan(0.64);
    } else {
      const ground = bounds("Shell");
      expect(ground.min.x).toBeLessThanOrEqual(-20);
      expect(ground.max.z).toBeGreaterThanOrEqual(14);
      for (const [x, z, w, l, h] of layout(i - 34)) {
        const wall = model.getObjectByName(h ? "Crate" : "Barricade")!.clone();
        wall.position.set(x, 0, z);
        wall.rotation.y = l > w ? Math.PI / 2 : 0;
        wall.scale.set(Math.max(w, l), 1.31, Math.min(w, l));
        const b = new T.Box3().setFromObject(wall);
        expect(b.min.x).toBeCloseTo(x - w / 2, 1);
        expect(b.max.z).toBeCloseTo(z + l / 2, 1);
      }
    }
    expect(gl.animations.map((c) => c.name)).toEqual(
      i >= 34 ? ["Lights"] : motions,
    );
    const mixer = new T.AnimationMixer(model);
    for (const clip of gl.animations) {
      expect(clip.validate()).toBe(true);
      const action = mixer.clipAction(clip).play();
      const sample = () => {
        model.updateMatrixWorld(true);
        return model.children[0].children.map((o) =>
          o.matrixWorld.elements.slice(),
        );
      };
      mixer.update(0.001);
      const a = sample();
      mixer.update(clip.duration * 0.363);
      expect(sample()).not.toEqual(a);
      action.stop();
    }
    mixer.uncacheRoot(model);
  },
);
