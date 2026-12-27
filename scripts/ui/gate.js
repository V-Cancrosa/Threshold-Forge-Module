/**
 * The stone doorway at the top of the guide window, in which one of Threshold's own barrier
 * profiles hangs. The light beyond it gets through exactly as far as the leaf is open and its
 * material allows. Shown from ready-made pictures, so it looks the same on every computer;
 * if they cannot be loaded, the picture is left out and the controls keep working.
 */

/** Barrier profiles shown in the arch; the number is the material in tools/gate/scene.js. */
export const GATE_BARRIERS = Object.freeze({
  "door": 0,
  "reinforced-door": 1,
  "gate": 2,
  "glass-door": 3,
  "frosted-glass-door": 4,
  "force-field": 5
});

export const MAX_ANGLE = 105;

/** The Threshold state for a leaf standing at an angle (degrees). */
export function stateForAngle(angle) {
  if (angle <= 3) return "closed";
  return angle >= 80 ? "open" : "ajar";
}

/**
 * The pictures in assets/guide/ (made by tools/gate/render.cjs): the whole wall once, and per
 * barrier a sheet with the right-hand part of the scene at every `step` degrees.
 */
export const FRAMES = Object.freeze({ width: 1500, height: 420, part: 750, step: 4.2, count: 26, columns: 5 });

const ASSETS = "modules/threshold/assets/guide";
/** Where the arch stands across the picture, and how wide the lit part melts into the wall. */
const CENTER = 0.72;
const FEATHER = 150;

/** Which picture shows a leaf standing at an angle. */
export function frameForAngle(angle) {
  const i = Math.round(Math.min(MAX_ANGLE, Math.max(0, angle)) / FRAMES.step);
  // A leaf barely ajar must not look shut, nor the other way round.
  return angle > 3 ? Math.max(1, Math.min(FRAMES.count - 1, i)) : 0;
}

function loadImage(name) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${image.src}`));
    image.src = `${ASSETS}/${name}.webp`;
  });
}

/** Draws the doorway from its pictures. `onReady` runs whenever a picture arrives. */
function createRenderer(canvas, { onReady, onError }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const part = Object.assign(document.createElement("canvas"), { width: FRAMES.part, height: FRAMES.height });
  const pctx = part.getContext("2d");
  const fade = pctx.createLinearGradient(0, 0, FEATHER, 0);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "#000");
  let wall = null, sheet = null, wanted = null, painted = "", gone = false;
  let next = null;
  const load = material => {
    if (next?.material !== material) {
      next = { material, image: loadImage(Object.keys(GATE_BARRIERS).find(key => GATE_BARRIERS[key] === material)) };
      next.image.catch(() => {}); // reported by draw()
    }
    return next.image;
  };
  loadImage("wall").then(image => { wall = image; onReady(); }).catch(onError);

  return {
    /** Start loading a barrier's pictures before it is hung. */
    prepare: load,
    draw({ time, angle, material, lamp }) {
      if (material !== wanted) {
        wanted = material;
        // The old sheet stays up until the new one is here; then it can be forgotten.
        load(material).then(image => { if (wanted === material && !gone) { sheet = image; painted = ""; onReady(); } }).catch(onError);
      }
      if (!wall || !sheet) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

      const frame = frameForAngle(angle);
      if (painted !== `${wanted}:${frame}`) {
        painted = `${wanted}:${frame}`;
        pctx.globalCompositeOperation = "copy";
        pctx.drawImage(sheet, (frame % FRAMES.columns) * FRAMES.part, Math.floor(frame / FRAMES.columns) * FRAMES.height, FRAMES.part, FRAMES.height, 0, 0, FRAMES.part, FRAMES.height);
        pctx.globalCompositeOperation = "destination-in";
        pctx.fillStyle = fade;
        pctx.fillRect(0, 0, FRAMES.part, FRAMES.height);
      }
      // Fill the header like background-size: cover, keeping the arch at its place across it.
      const scale = Math.max(w / FRAMES.width, h / FRAMES.height);
      const x = (w - FRAMES.width * scale) * CENTER;
      const y = (h - FRAMES.height * scale) / 2;
      ctx.drawImage(wall, x, y, FRAMES.width * scale, FRAMES.height * scale);
      ctx.drawImage(part, x + (FRAMES.width - FRAMES.part) * scale, y, FRAMES.part * scale, FRAMES.height * scale);
      // The lamp flickers, and goes out when the window closes.
      const flicker = time ? 0.05 + 0.03 * Math.sin(time * 7.3) + 0.02 * Math.sin(time * 17.1 + 1) : 0;
      ctx.fillStyle = `rgba(8, 6, 8, ${(flicker * lamp + 0.75 * (1 - lamp)).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    },
    destroy() { gone = true; wall = sheet = null; }
  };
}

/**
 * Bring the doorway to life.
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {boolean} options.reduced           no idle animation, moves happen at once
 * @param {(angle:number)=>void} options.onMove  called whenever the leaf moves
 */
export function mountGate(canvas, { reduced = false, onMove = () => {}, onError = () => {} } = {}) {
  const fail = err => {
    if (dead) return;
    renderer?.destroy();
    renderer = null;
    canvas.classList.add("thr-gate-plain");
    onError(err);
  };
  let angle = 0, target = 0, material = 0, nextMaterial = null, afterSwap = 0, lamp = reduced ? 1 : 0, lampTarget = 1;
  let renderer = null, frame = 0, last = 0, visible = true, dead = false, waiting = [];

  const settled = () => Math.abs(target - angle) < 0.15 && nextMaterial === null && Math.abs(lampTarget - lamp) < 0.01;

  function step(dt) {
    const before = angle;
    if (nextMaterial !== null && angle < 1) {
      material = nextMaterial;
      nextMaterial = null;
      target = afterSwap;
    }
    if (reduced) { angle = target; lamp = lampTarget; }
    else {
      angle += (target - angle) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - angle) < 0.15) angle = target;
      lamp += (lampTarget - lamp) * (1 - Math.exp(-dt * 5));
    }
    if (before !== angle) onMove(angle);
  }

  function loop(now) {
    frame = 0;
    if (dead) return;
    // 30 frames a second are plenty for lamplight; a moving leaf gets every frame.
    if (settled() && now - last < 32) return schedule();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    if (reduced && nextMaterial !== null) step(dt);
    if (visible) renderer?.draw({ time: reduced ? 0 : now / 1000, angle, material, lamp });
    if (settled()) { waiting.forEach(done => done()); waiting = []; }
    if (!settled() || (visible && !reduced && renderer)) schedule();
  }
  function schedule() { if (!frame && !dead) frame = requestAnimationFrame(loop); }

  renderer = createRenderer(canvas, { onReady: schedule, onError: fail });
  if (!renderer) fail(new Error("No 2D canvas"));

  const setAngle = value => { target = Math.min(MAX_ANGLE, Math.max(0, value)); if (nextMaterial !== null) afterSwap = target, target = 0; schedule(); };

  // Drag swings the leaf, a plain click opens or shuts it, Alt + wheel works as on the map.
  let drag = null;
  const goal = () => nextMaterial !== null ? afterSwap : target;
  const toggle = () => setAngle(goal() > 40 ? 0 : 92);
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, from: goal(), moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (drag.moved) setAngle(drag.from - dx * 0.55);
  });
  canvas.addEventListener("pointerup", () => { if (drag && !drag.moved) toggle(); drag = null; });
  canvas.addEventListener("pointercancel", () => { drag = null; });
  canvas.addEventListener("wheel", event => {
    if (!event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    setAngle(goal() - Math.sign(event.deltaY || event.deltaX) * 10);
  }, { passive: false });
  canvas.addEventListener("keydown", event => {
    const move = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10 }[event.key];
    if (move) setAngle(goal() + move);
    else if (event.key === "Enter" || event.key === " ") toggle();
    else return;
    // Otherwise Foundry would move the selected token or pause the game.
    event.preventDefault();
    event.stopPropagation();
  });

  const seen = new IntersectionObserver(entries => { visible = entries.at(-1).isIntersecting; if (visible) schedule(); });
  seen.observe(canvas);
  const resized = new ResizeObserver(() => schedule());
  resized.observe(canvas);
  schedule();

  return {
    get angle() { return goal(); },
    setAngle,
    /** Hang another barrier: the old one shuts first, then the new one opens as far. */
    setBarrier(id) {
      const next = GATE_BARRIERS[id] ?? 0;
      if (next === (nextMaterial ?? material)) return;
      afterSwap = goal();
      nextMaterial = next;
      renderer?.prepare(next);
      target = 0;
      schedule();
    },
    /** Shut the leaf and put the lamp out; resolves when it is done (or after a second). */
    shut() {
      if (reduced || !renderer) return Promise.resolve();
      nextMaterial = null;
      target = 0;
      lampTarget = 0;
      schedule();
      return Promise.race([new Promise(done => waiting.push(done)), new Promise(done => setTimeout(done, 900))]);
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      resized.disconnect();
      renderer?.destroy();
    }
  };
}
