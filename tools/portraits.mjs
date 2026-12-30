import { chromium } from "playwright";
import { createServer } from "vite";
import { writeFileSync, mkdirSync } from "node:fs";
const server = await createServer({
  root: "apps/client",
  server: { host: "127.0.0.1", port: 4291, hmr: false },
});
await server.listen();
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.route("**/frame.html", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><canvas></canvas>",
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + "frame.html");
  mkdirSync("apps/client/public/portraits", { recursive: true });
  const pics = await page.evaluate(async () => {
    const { make } = await import("/src/portraits.js");
    return await make();
  });
  for (const [id, png] of Object.entries(pics))
    writeFileSync(
      "apps/client/public/portraits/" + id + ".png",
      Buffer.from(png.split(",")[1], "base64"),
    );
  console.log("Generated", Object.keys(pics).length);
} finally {
  await browser.close();
  await server.close();
}
