import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { colors } from "../../../packages/shared/src/data";
const cache = new Map<number, T.BufferGeometry>();
export const ink = "#201939",
  white = "#fff8df",
  gold = "#ffbd32";
export function shape(id: number) {
  if (cache.has(id)) return cache.get(id)!;
  let parts: T.BufferGeometry[] = [];
  function add(
    g: T.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    rot = 0,
  ) {
    if (g.index) g = g.toNonIndexed();
    g.rotateZ(rot);
    g.translate(x, y, z);
    const rgb = new T.Color(c),
      attr = new T.BufferAttribute(
        new Float32Array(g.attributes.position.count * 3),
        3,
      );
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b);
    g.setAttribute("color", attr);
    parts.push(g);
  }
  function box(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot = 0,
  ) {
    add(
      new RoundedBoxGeometry(w, h, d, 1, Math.min(0.09, w / 4, h / 4, d / 4)),
      c,
      x,
      y,
      z,
      rot,
    );
  }
  function ball(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rot = 0,
  ) {
    add(new T.SphereGeometry(1, 16, 12).scale(w, h, d), c, x, y, z, rot);
  }
  const C =
    [
      "#ff4264",
      "#ffce55",
      "#8273ee",
      "#ff9156",
      "#6354ab",
      "#40dccc",
      "#ef5058",
      "#973855",
      "#bbedff",
      "#ef667e",
      "#e59248",
      "#8e58e4",
      "#6795c3",
      "#b76143",
      "#5dcca0",
      "#eb4666",
      "#ff933c",
      "#66e5ef",
      "#6ebcff",
      "#ff5192",
      "#f9bf57",
      "#50c7dc",
      "#e18c50",
      "#89c5fb",
      "#ffca53",
      "#72e8bd",
      "#c3c5ed",
      "#ffb638",
      "#ff433a",
      "#453657",
    ][id] ||
    colors[-id - 1] ||
    white;
  const pair = [-1, 1];
  const base = (w = 1.3, h = 1.3, d = 1) => box(C, 0, h / 2, 0, w, h, d);
  const panel = (y = 1, w = 1, h = 0.65, z = 0.52) => {
    box(ink, 0, y, z, w, h, 0.12);
    box("#70eaff", 0, y, z + 0.07, w * 0.8, h * 0.74, 0.08);
  };
  const legs = (y = 0.38) => {
    for (const x of pair)
      for (const z of pair)
        box("#753b4c", x * 0.49, y, z * 0.4, 0.16, y * 2, 0.16);
  };
  const wheel = (x: number, y: number, z: number, r = 0.23) => {
    ball(ink, x, y, z, r, r, 0.13);
    ball(white, x, y, z + 0.06, r * 0.56, r * 0.56, 0.09);
  };
  if (id < 0) {
    ball(C, 0, 1, 0, 0.87, 0.94, 0.76);
    ball(C, 0, 0.54, 0, 0.81, 0.55, 0.68);
    for (let j = 0; j < 9; j++) {
      const a = (j * 6.28) / 9;
      ball(
        C,
        Math.cos(a) * 0.54,
        0.3 + Math.sin(3 * a) * 0.08,
        Math.sin(a) * 0.44,
        0.29,
        0.34,
        0.27,
      );
    }
    for (const i of pair) {
      ball(C, i * 0.87, 0.83, 0, 0.24, 0.39, 0.26, -i * 0.9);
      ball(
        ink,
        i * 0.306,
        1.11,
        0.699,
        0.118,
        0.209,
        0.078,
        id === -2 ? i * 0.32 : 0,
      );
      ball(white, i * 0.31, 1.19, 0.769, 0.043);
      ball("#ff78ac", i * 0.48, 0.88, 0.62, 0.13, 0.061, 0.075);
    }
    ball(ink, 0, 0.85, 0.735, 0.147, 0.154, 0.064);
    ball("#ff678c", 0, 0.786, 0.788, 0.097, 0.068, 0.035);
    ball(white, -0.41, 1.61, 0.4, 0.152, 0.075, 0.07, 0.55);
    if (id === -1) {
      box(gold, 0.27, 1.96, 0, 0.24, 0.46, 0.2, -0.49);
      box(gold, 0.43, 2.2, 0, 0.22, 0.38, 0.2, -0.65);
      box(gold, 0.35, 2.04, 0, 0.42, 0.15, 0.22);
    }
    if (id === -2 || id === -3)
      for (let i of pair)
        add(
          new T.ConeGeometry(0.24, 0.6, 7),
          id === -2 ? gold : ink,
          i * 0.5,
          1.86,
          0,
          -i * 0.45,
        );
    if (id === -4) {
      box(white, 0, 1.66, 0.54, 0.39, 0.12, 0.08);
      box(white, 0, 1.66, 0.54, 0.12, 0.4, 0.09);
    }
  } else
    switch (id) {
      case 0:
        base(1.32, 2);
        panel(1.33, 1.13, 0.97);
        for (let i = -1; i <= 1; i++)
          for (let j of [1.15, 1.51])
            box(i ? gold : C, i * 0.28, j, 0.65, 0.18, 0.28, 0.1);
        box(ink, 0, 0.35, 0.52, 0.8, 0.24, 0.1);
        break;
      case 1:
        base(1.65, 1);
        panel(0.5, 1, 0.72);
        for (let y of [0.3, 0.68]) ball(ink, 0.65, y, 0.51, 0.1);
        break;
      case 2:
        base(1.5, 1.23);
        panel(0.61, 1.32, 0.98);
        for (let i of pair)
          box(ink, i * 0.21, 1.42, 0, 0.06, 0.7, 0.06, -i * 0.75);
        break;
      case 3:
        base(1.3, 0.84, 0.8);
        for (let i of pair) {
          box("#af5828", 0, 0.98, i * 0.19, 0.94, 0.67, 0.19);
          box(white, 0, 1, i * 0.19 + 0.03, 0.85, 0.56, 0.18);
        }
        break;
      case 4:
        base(1.21, 1.9);
        wheel(0, 0.57, 0.53, 0.49);
        wheel(0, 1.46, 0.53, 0.33);
        break;
      case 5:
        base(1.24, 1.95);
        panel(1.37);
        box(ink, 0, 0.76, 0.57, 1.3, 0.2, 0.53);
        ball(C, -0.31, 0.96, 0.76, 0.12);
        box(gold, 0, 1.9, 0.52, 1.1, 0.18, 0.22);
        break;
      case 6:
        base(0.88, 1.13, 0.8);
        box(white, 0, 1.44, 0, 1.3, 0.74, 1);
        panel(1.43, 0.94, 0.41);
        for (let i of pair) ball(C, i * 0.72, 0.78, 0, 0.31, 0.4, 0.32);
        break;
      case 7:
        base(1.86, 1.44);
        for (let j = -5; j <= 5; j++) {
          box(white, j * 0.15, 0.8, 0.69, 0.14, 0.15, 0.43);
          if (j % 3) box(ink, j * 0.15, 0.9, 0.6, 0.08, 0.14, 0.22);
        }
        break;
      case 8:
      case 12:
        base(1.23, 2.1);
        box(ink, -0.42, 1, 0.52, 0.09, 0.55, 0.1);
        for (let j = 0; j < (id === 8 ? 1 : 4); j++)
          box(
            ink,
            0,
            1.54 + j * 0.12,
            0.51,
            id === 8 ? 1.22 : 0.66,
            0.046,
            0.05,
          );
        break;
      case 9:
        base(2, 0.62, 1.25);
        box(C, 0, 0.93, -0.47, 2, 0.91, 0.35);
        for (let i of pair) box("#ffabc7", 0.88 * i, 0.74, 0, 0.32, 0.6, 1.2);
        break;
      case 10:
      case 20:
        legs();
        box(C, 0, 0.82, 0, id === 10 ? 2 : 1.24, 0.21, 1.1);
        if (id === 20) box(C, 0, 1.32, -0.47, 1.24, 1, 0.22);
        break;
      case 11:
        base(1.46, 0.64, 2);
        box(white, 0, 0.72, -0.6, 1.21, 0.28, 0.58);
        box("#ffc2e9", 0, 0.67, 0.39, 1.48, 0.22, 1.21);
        break;
      case 13:
        base(1.68, 2);
        for (let i = -3; i <= 3; i++)
          for (let j = 0; j < 3; j++)
            box(
              [gold, white, "#28b7b3", "#fc6582"][(i + 3 + j) % 4],
              i * 0.21,
              0.38 + j * 0.62,
              0.5,
              0.17,
              0.51,
              0.13,
            );
        break;
      case 14:
      case 28:
        add(new T.CylinderGeometry(0.57, 0.48, 1.28, 12), C, 0, 0.66, 0);
        box(ink, 0, 1.33, 0, 1.26, 0.16, 1.15);
        box(id === 14 ? C : gold, 0, 1.51, 0, 0.63, 0.2, 0.29);
        if (id === 28) box(white, 0, 0.65, 0.52, 0.47, 0.6, 0.13);
        break;
      case 15:
        ball(C, 0, 0.51, 0, 0.66, 0.51, 0.65);
        box(ink, 0.4, 1, 0, 0.14, 1.75, 0.15, -0.4);
        box(ink, 0, 0.2, 0.8, 1, 0.22, 0.44);
        break;
      case 16:
        base(1.9, 0.6);
        box("#98f5ff", 0, 0.78, 0, 1.17, 0.55, 0.92);
        for (let i of pair) wheel(i * 0.57, 0.28, 0.51, 0.31);
        break;
      case 17:
        ball(C, 0, 0.68, 0, 0.69, 0.38, 0.49);
        for (let i of pair)
          for (let j of pair)
            ball(ink, i * 0.73, 0.84, j * 0.51, 0.43, 0.07, 0.43);
        break;
      case 18:
      case 19:
      case 22:
      case 23:
      case 27:
        box(ink, 0, 0.63, 0, 0.11, 1.25, 0.12);
        box(C, 0, 0.08, 0, 0.88, 0.16, 0.72);
        if (id === 27)
          add(new T.CylinderGeometry(0.35, 0.73, 0.78, 12), C, 0, 1.35, 0);
        else {
          ball(
            C,
            0,
            1.31,
            0,
            0.75,
            id === 23 ? 0.99 : 0.79,
            id === 19 ? 0.74 : 0.2,
          );
          if (id === 18)
            for (let i = 0; i < 3; i++) {
              const a = i * 2.094;
              ball(
                white,
                -0.31 * Math.sin(a),
                1.31 + 0.31 * Math.cos(a),
                0.18,
                0.17,
                0.34,
                0.09,
                a,
              );
            }
          if (id === 22) {
            ball(white, 0, 1.31, 0.14, 0.64, 0.65, 0.12);
            box(ink, 0, 1.5, 0.26, 0.09, 0.44, 0.08);
            box(ink, 0.12, 1.27, 0.26, 0.35, 0.08, 0.08, -0.37);
          }
          if (id === 23) ball("#d4ffff", 0, 1.31, 0.1, 0.61, 0.87, 0.17);
        }
        break;
      case 21:
      case 24:
        base(1.5, id === 21 ? 1.55 : 1);
        wheel(0, id === 21 ? 0.68 : 0.5, 0.54, 0.51);
        box(ink, 0.37, id === 21 ? 1.32 : 1.04, 0, 0.53, 0.16, 1);
        break;
      case 25:
        base(1.61, 1.31);
        panel(0.72, 1.4, 0.91);
        box(white, 0, 0.15, 0.72, 1.65, 0.17, 0.61);
        break;
      case 26:
        base(1.6, 0.84);
        box(white, 0, 1, -0.32, 1, 0.81, 0.09);
        box(white, 0, 0.35, 0.66, 1.1, 0.08, 0.75);
        break;
      case 29:
        base(0.92, 2);
        for (let j = 0; j < 3; j++)
          ball(["#41ff87", gold, "#ff4161"][j], 0, 0.44 + j * 0.57, 0.51, 0.24);
        break;
    }
  const g = mergeGeometries(parts);
  cache.set(id, g);
  return g;
}
