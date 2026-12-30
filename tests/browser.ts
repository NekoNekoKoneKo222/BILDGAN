import { spawn } from "node:child_process";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("docs/screens", { recursive: true });
const server = spawn(
  process.execPath,
  ["--import", "tsx", "apps/server/src/index.ts"],
  {
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: "4198",
      DB_PATH: ":memory:",
    },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
await new Promise((resolve) => server.stdout.once("data", resolve));
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch
        ? { width: 1024, height: 768 }
        : { width: 1280, height: 720 },
      hasTouch: touch,
      isMobile: touch,
    });
    page.setDefaultTimeout(12000);
    const errors: string[] = [];
    page.on("response", (r) => {
      if (r.status() >= 400) console.log("http", r.status(), r.url());
    });
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 200));
    });
    let messages: any[] = [];
    page.on("websocket", (w) =>
      w.on("framesent", (e) => messages.push(JSON.parse(String(e.payload)))),
    );
    await page.addInitScript(() =>
      localStorage.setItem("pp.cfg", JSON.stringify({ show: true })),
    );
    await page.goto(process.env.URL || "http://127.0.0.1:4198");
    const shot = async (name: string) => {
      await page.waitForTimeout(1100);
      await page.screenshot({
        path: "docs/screens/" + name + ".jpg",
        quality: 86,
      });
    };
    if (!touch) {
      await shot("title");
      await page
        .getByText("OBJECT COLLECTION", { exact: false })
        .first()
        .click();
      for (let i = 0; i < 30; i++)
        await page.locator(".list button").nth(i).click({ force: true });
      await page.getByText("BACK", { exact: false }).click();
    }
    await page.locator(".menu .play").click();
    if (!touch) await shot("lobby");
    await page.locator(".panel .play").click();
    await page.locator(".status").first().waitFor();
    if (touch) {
      const c = await page.context().newCDPSession(page);
      const points = await Promise.all(
        [".stick", ".attack", ".b0"].map(async (s, id) => {
          const r = (await page.locator(s).first().boundingBox())!;
          return { id, x: r.x + r.width * 0.6, y: r.y + r.height * 0.5 };
        }),
      );
      await c.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: points,
      });
      await shot("tablet");
      await page.waitForTimeout(1600);
      console.log("FPS sample", await page.locator(".top small").innerText());
      await c.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      assert(
        messages.some((i) => i.x > 0 && i.keys?.includes("f")),
        "multi touch",
      );
      assert(messages.some((i) => i.keys?.includes("e")));
    } else {
      await page.keyboard.press("e");
      await page.keyboard.down("d");
      await page.mouse.down();
      await page.waitForTimeout(650);
      await page.keyboard.up("d");
      await page.mouse.up();
      await shot("match");
      await page.waitForTimeout(1800);
      console.log("FPS sample", await page.locator(".top small").innerText());
      assert(messages.some((i) => i.x === 1 && i.keys.includes("f")));
      await page.keyboard.press("Tab");
      await page.keyboard.press("Escape");
      await page.getByText("EXIT MATCH").click();
    }
    assert.deepEqual(errors, []);
    console.log("Passed", touch ? "tablet" : "desktop", messages.length);
    await page.close();
  }
} finally {
  server.kill();
  await browser.close();
}
