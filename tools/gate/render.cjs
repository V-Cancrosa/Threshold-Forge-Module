/**
 * Renders the pictures of the guide's doorway: node tools/gate/render.cjs [ids…]
 * Needs Playwright with Chromium. Frame sizes must match FRAMES in scripts/ui/gate.js.
 */
const { chromium } = require("playwright");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const root = join(__dirname, "../..");

(async () => {
  const { GATE_BARRIERS, FRAMES } = await import("data:text/javascript," + encodeURIComponent(readFileSync(join(root, "scripts/ui/gate.js"), "utf8")));
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage();
  const only = process.argv.slice(2);
  const save = (name, url) => writeFileSync(join(root, "assets/guide", name), Buffer.from(url.split(",")[1], "base64"));
  const scene = readFileSync(join(__dirname, "scene.js"), "utf8");
  await page.evaluate(async ({ scene, F }) => {
    const { createRenderer } = await import(URL.createObjectURL(new Blob([scene], { type: "text/javascript" })));
    const gl = Object.assign(document.createElement("canvas"), { width: F.width * 2, height: F.height * 2 });
    const renderer = createRenderer(gl);
    // Twice the size, scaled down: smooth edges and no grain.
    globalThis.shoot = (ctx, x, y, w, material, angle) => {
      renderer.draw({ time: 1, angle, material, lamp: 1 });
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(gl, (F.width - w) * 2, 0, w * 2, F.height * 2, x, y, w, F.height);
    };
    globalThis.sheet = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  }, { scene, F: FRAMES });
  if (!only.length) save("wall.webp", await page.evaluate(F => {
    const c = sheet(F.width, F.height);
    shoot(c.getContext("2d"), 0, 0, F.width, 0, 0);
    return c.toDataURL("image/webp", 0.82);
  }, FRAMES));
  for (const [id, material] of Object.entries(GATE_BARRIERS)) {
    if (only.length && !only.includes(id)) continue;
    save(`${id}.webp`, await page.evaluate(({ F, material }) => {
      const c = sheet(F.part * F.columns, F.height * Math.ceil(F.count / F.columns));
      const ctx = c.getContext("2d");
      for (let i = 0; i < F.count; i++) shoot(ctx, (i % F.columns) * F.part, Math.floor(i / F.columns) * F.height, F.part, material, i * F.step);
      return c.toDataURL("image/webp", 0.8);
    }, { F: FRAMES, material }));
    console.log(id);
  }
  await browser.close();
})();
