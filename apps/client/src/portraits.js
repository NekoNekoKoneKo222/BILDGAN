// Development-only WebGL contact sheets use the shipping GLBs.
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { layout } from "../../../packages/shared/src/data";
export async function make() {
  const names = await fetch("/art/index.json").then((r) => r.json());
  const out = {},
    loader = new GLTFLoader(),
    renderer = new T.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 150);
  for (const [id, name] of names.entries()) {
    const scene = new T.Scene(),
      model = (await loader.loadAsync("/art/" + name + ".glb")).scene;
    if (id >= 34) {
      renderer.setSize(600, 360);
      for (const n of ["Barricade", "Crate", "Vault", "Relic"])
        model.getObjectByName(n).visible = false;
      for (const [x, z, w, l, h] of layout(id - 34)) {
        const o = model.getObjectByName(h ? "Crate" : "Barricade").clone();
        o.visible = true;
        o.position.set(x, 0, z);
        o.scale.set(Math.max(w, l), 1.31, Math.min(w, l));
        o.rotation.y = l > w ? Math.PI / 2 : 0;
        model.add(o);
      }
      cam.position.set(6, 37, 25);
      cam.lookAt(0, 0, 0);
      cam.left = -26;
      cam.right = 26;
      cam.top = 15.6;
      cam.bottom = -15.6;
    } else {
      renderer.setSize(224, 224);
      if (id < 30)
        for (const n of ["Spirit", "Aura"])
          model.getObjectByName(n).visible = false;
      const b = new T.Box3().setFromObject(model),
        center = b.getCenter(new T.Vector3()),
        s = b.getSize(new T.Vector3());
      const r = Math.max(s.x + s.z * 0.24, s.y + s.z * 0.24) * 0.55;
      cam.left = -r;
      cam.right = r;
      cam.top = r;
      cam.bottom = -r;
      cam.position.copy(center).add(new T.Vector3(2.8, 2.45, 7));
      cam.lookAt(center);
    }
    cam.updateProjectionMatrix();
    const sun = new T.DirectionalLight(0xfff2db, 2.55);
    sun.position.set(-4, 6, 5);
    const rim = new T.DirectionalLight(0x98dbff, 2.33);
    rim.position.set(3, 3, -4);
    scene.add(model, new T.HemisphereLight(0xffffff, 0xbbaaff, 1.86), sun, rim);
    renderer.render(scene, cam);
    out[name] = renderer.domElement.toDataURL();
    model.traverse((n) => {
      if (n.isMesh) {
        n.geometry.dispose();
        n.material.dispose();
      }
    });
  }
  renderer.dispose();
  return out;
}
