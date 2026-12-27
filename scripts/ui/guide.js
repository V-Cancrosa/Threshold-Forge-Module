import { CHANNELS, CHANNEL_VALUES, LOG_PREFIX, MODULE_ID, MODULE_VERSION } from "../core/constants.js";
import { PropertyEngine } from "../properties/property-engine.js";
import { GATE_BARRIERS, mountGate, stateForAngle } from "./gate.js";

const BASE = `modules/${MODULE_ID}/docs`;

/**
 * Compare versions like "0.10.0" or "0.1.0-alpha.1". A pre-release sorts before its
 * release. Returns <0, 0 or >0.
 */
export function compareVersions(a, b) {
  const parse = v => {
    const [main, pre = ""] = String(v ?? "").split("-");
    return { nums: main.split(".").map(n => parseInt(n, 10) || 0), pre };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return d;
  }
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre.localeCompare(y.pre, undefined, { numeric: true });
}

/**
 * Which changelog entries to show: the current version first, then the versions the
 * user skipped since they last saw the window (none on a first install).
 */
export function entriesToShow(changelog, current, lastSeen) {
  const sorted = [...changelog].sort((a, b) => compareVersions(b.version, a.version));
  const latest = sorted.find(e => compareVersions(e.version, current) === 0) ?? sorted.find(e => compareVersions(e.version, current) < 0) ?? null;
  const earlier = lastSeen
    ? sorted.filter(e => e !== latest && compareVersions(e.version, lastSeen) > 0 && compareVersions(e.version, current) <= 0)
    : [];
  return { latest, earlier };
}

/** Should the welcome window open by itself? */
export function shouldShowWelcome(current, lastSeen, enabled = true) {
  return Boolean(enabled) && (!lastSeen || compareVersions(current, lastSeen) > 0);
}

/** The lines of a changelog entry for one audience and language (players get only their own). */
export function entryLines(entry, lang, isGM) {
  const text = entry?.[lang] ?? entry?.en ?? {};
  return isGM ? [...(text.gm ?? [])] : [...(text.players ?? [])];
}

const CHANNEL_ICONS = Object.freeze({
  movement: "fa-solid fa-person-walking",
  vision: "fa-solid fa-eye",
  light: "fa-solid fa-lightbulb",
  sound: "fa-solid fa-volume-high",
  cover: "fa-solid fa-shield-halved",
  ballistic: "fa-solid fa-crosshairs"
});

/**
 * What the barrier in the doorway lets through in a state, from the module's own rules:
 * [{ channel, value, level: "blocked" | "partial" | "open" }].
 */
export function gateChannels(profile, state) {
  // Without its geometry an ajar door is judged as a whole, gap included.
  const values = PropertyEngine.effectiveChannels({ ...profile, geometry: null, enabled: true, state });
  return CHANNELS.map(channel => {
    const order = CHANNEL_VALUES[channel];
    const rank = order.indexOf(values[channel]);
    return { channel, value: values[channel], level: rank <= 0 ? "blocked" : rank === order.length - 1 ? "open" : "partial" };
  });
}

/** Is there anything new for this user? Everything for the GM; players only when an entry has lines for them. */
export function hasNews(changelog, current, lastSeen, isGM) {
  if (isGM || !lastSeen) return true;
  const { latest, earlier } = entriesToShow(changelog, current, lastSeen);
  return [latest, ...earlier].some(entry => entryLines(entry, "en", false).length > 0);
}

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * The window's HTML. The GM gets everything; a player gets the picture, a scrap of lore
 * and the few things that concern them. Changelog lines and the guide are the module's own files and may
 * contain markup; everything else is escaped.
 */
export function renderGuideHTML({ changelog, guideHtml, lang, isGM, version, lastSeen, t }) {
  const { latest, earlier } = entriesToShow(changelog, version, lastSeen);
  const list = entry => {
    const lines = entryLines(entry, lang, isGM);
    return lines.length ? `<ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul>` : `<p class="thr-guide-quiet">${esc(t("THRESHOLD.Guide.NothingForPlayers"))}</p>`;
  };
  const news = isGM ? latest : null;
  const forPlayers = isGM || !lastSeen ? [] : [latest, ...earlier].flatMap(entry => entryLines(entry, lang, false));
  const latestHtml = news
    ? `<section class="thr-guide-news">
        <h2><i class="fa-solid fa-star"></i> ${esc(t("THRESHOLD.Guide.WhatsNew"))} ${esc(latest.version)}</h2>
        <p class="thr-guide-date">${esc(latest.date ?? "")}</p>
        ${list(latest)}
        ${earlier.length ? `<details class="thr-guide-earlier"><summary>${esc(t("THRESHOLD.Guide.Earlier"))} (${earlier.length})</summary>
          ${earlier.map(e => `<h3>${esc(e.version)} <span class="thr-guide-date">${esc(e.date ?? "")}</span></h3>${list(e)}`).join("")}
        </details>` : ""}
      </section>`
    : "";
  return `
    <header class="thr-gate">
      <canvas class="thr-gate-scene" tabindex="0" role="slider" aria-label="${esc(t("THRESHOLD.Guide.Gate.Leaf"))}" aria-valuemin="0" aria-valuemax="105" aria-valuenow="0"></canvas>
      <div class="thr-gate-title">
        <h1>Threshold</h1>
        <p>${esc(t("THRESHOLD.Guide.Tagline"))}</p>
        <p class="thr-gate-version">v${esc(version)} ${isGM ? `· <a href="https://github.com/V-Cancrosa/Threshold-Forge-Module" target="_blank" rel="noopener"><i class="fa-brands fa-github"></i> GitHub</a>` : ""}</p>
      </div>
      <p class="thr-gate-hint">${esc(t("THRESHOLD.Guide.Gate.Hint"))}</p>
    </header>
    ${isGM ? `<section class="thr-gate-panel" aria-label="${esc(t("THRESHOLD.Guide.Gate.Panel"))}">
      <div class="thr-gate-barriers">${Object.keys(GATE_BARRIERS).map((id, i) => `<button type="button" data-thr-barrier="${id}" aria-pressed="${i === 0}">${esc(t(`THRESHOLD.Profile.${id}`))}</button>`).join("")}</div>
      <p class="thr-gate-state">${esc(t("THRESHOLD.Config.Channels"))} · <b data-thr-gate-state></b></p>
      <ul class="thr-gate-lamps">${CHANNELS.map(c => `<li data-thr-channel="${c}"><i class="${CHANNEL_ICONS[c]}"></i><span>${esc(t(`THRESHOLD.Channel.${c}`))}</span><b></b></li>`).join("")}</ul>
    </section>` : `<section class="thr-guide-lore"><p>${esc(t("THRESHOLD.Guide.Lore"))}</p></section>`}
    ${latestHtml}
    ${forPlayers.length ? `<section class="thr-guide-fresh"><h2>${esc(t("THRESHOLD.Guide.NewForYou"))}</h2><ul>${forPlayers.map(l => `<li>${l}</li>`).join("")}</ul></section>` : ""}
    <section class="thr-guide-manual">
      ${isGM ? `<h2 class="thr-guide-manual-title"><i class="fa-solid fa-book-open"></i> ${esc(t("THRESHOLD.Guide.Manual"))}</h2>` : ""}
      <nav class="thr-guide-toc"></nav>
      <div class="thr-guide-body">${guideHtml}</div>
    </section>`;
}

/**
 * Finish the rendered window in the DOM: drop GM-only chapters for players, build the
 * table of contents, and make its links scroll inside the window (a hash link would
 * change Foundry's URL).
 */
export function finishGuideDOM(root, { isGM }) {
  if (!isGM) for (const el of root.querySelectorAll('[data-audience="gm"]')) el.remove();
  const toc = root.querySelector(".thr-guide-toc");
  const headings = [...root.querySelectorAll(".thr-guide-body section > h2")];
  if (toc) {
    toc.hidden = headings.length < 2;
    toc.innerHTML = headings.map(h => `<a data-thr-goto="${h.id}">${esc(h.textContent)}</a>`).join("");
    toc.addEventListener("click", event => {
      const link = event.target.closest("[data-thr-goto]");
      if (!link) return;
      event.preventDefault();
      root.querySelector(`#${CSS.escape(link.dataset.thrGoto)}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
}

/** Load the changelog and the guide in the user's language (falling back to English). */
export async function loadGuideContent(lang) {
  const changelog = JSON.parse(await fetchText(`${BASE}/changelog.json`));
  let guideHtml;
  try {
    guideHtml = await fetchText(`${BASE}/guide.${lang}.html`);
  } catch {
    guideHtml = await fetchText(`${BASE}/guide.en.html`);
  }
  const barriers = JSON.parse(await fetchText(`modules/${MODULE_ID}/profiles/barriers.json`));
  return { changelog, guideHtml, barriers };
}

/** Should idle animation be left out for this user? */
function wantsLessMotion() {
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
  try { return Boolean(game.settings.get("core", "photosensitiveMode")); } catch { return false; }
}

/** Connect the doorway, the row of barriers and the channel lamps. Returns the gate. */
function startGate(root, barriers, t) {
  const canvas = root.querySelector(".thr-gate-scene");
  const stateLabel = root.querySelector("[data-thr-gate-state]");
  const buttons = [...root.querySelectorAll("[data-thr-barrier]")];
  let barrier = Object.keys(GATE_BARRIERS)[0];
  let shown = "";
  const refresh = angle => {
    const state = stateForAngle(angle);
    canvas.setAttribute("aria-valuenow", Math.round(angle));
    root.style.setProperty("--thr-open", Math.min(angle / 90, 1).toFixed(3));
    if (shown === `${barrier}:${state}`) return;
    shown = `${barrier}:${state}`;
    canvas.setAttribute("aria-valuetext", t(`THRESHOLD.State.${state}`));
    if (!stateLabel) return; // a player's window has only the door
    stateLabel.textContent = `${t(`THRESHOLD.Profile.${barrier}`)}: ${t(`THRESHOLD.State.${state}`).toLowerCase()}`;
    for (const { channel, value, level } of gateChannels(barriers[barrier], state)) {
      const lamp = root.querySelector(`[data-thr-channel="${channel}"]`);
      lamp.dataset.level = level;
      lamp.querySelector("b").textContent = t(`THRESHOLD.Value.${value}`);
    }
  };
  const reduced = wantsLessMotion();
  const gate = mountGate(canvas, { reduced, onMove: refresh, onError: err => console.warn(`${LOG_PREFIX} The guide's doorway could not be drawn.`, err) });
  for (const button of buttons) button.addEventListener("click", () => {
    barrier = button.dataset.thrBarrier;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
    gate.setBarrier(barrier);
    refresh(gate.angle);
  });
  refresh(0);
  // The door opens a crack by itself: an invitation to push it further.
  setTimeout(() => { if (gate.angle === 0) gate.setAngle(66); }, reduced ? 0 : 650);
  return gate;
}

let GuideApp = null;

/** The window class, built on first use so Foundry's ApplicationV2 is surely loaded. */
export function getGuideApp() {
  if (GuideApp) return GuideApp;
  const { ApplicationV2 } = foundry.applications.api;
  GuideApp = class ThresholdGuide extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "threshold-guide",
      classes: ["threshold-guide"],
      tag: "div",
      window: { title: "THRESHOLD.Guide.Title", icon: "fa-solid fa-dungeon", resizable: true },
      position: { width: 720, height: Math.min(820, Math.round(window.innerHeight * 0.85)) }
    };

    /** A player's window holds little, so it is only as tall as its content. */
    _initializeApplicationOptions(options) {
      const merged = super._initializeApplicationOptions(options);
      if (!game.user?.isGM) merged.position = { ...merged.position, width: 600, height: "auto" };
      return merged;
    }

    async _prepareContext() {
      const lang = game.i18n.lang === "pl" ? "pl" : "en";
      const content = await loadGuideContent(lang);
      return {
        ...content,
        lang,
        isGM: game.user.isGM,
        version: MODULE_VERSION,
        lastSeen: this.options.lastSeen ?? null,
        showOnUpdate: game.settings.get(MODULE_ID, "showWelcome")
      };
    }

    #gate = null;
    #barriers = null;

    async _renderHTML(context) {
      this.#barriers = context.barriers;
      const t = key => game.i18n.localize(key);
      return renderGuideHTML({ ...context, t }) + `
        <footer class="thr-guide-footer">
          <label><input type="checkbox" data-thr-show-welcome${context.showOnUpdate ? " checked" : ""}> ${t("THRESHOLD.Guide.ShowOnUpdate")}</label>
          <button type="button" data-thr-close><i class="fa-solid fa-check"></i> ${t("THRESHOLD.Guide.Close")}</button>
        </footer>`;
    }

    _replaceHTML(result, content) {
      // The scrolling happens in an inner element: Foundry's .window-content keeps its
      // own overflow rules, and a scroll container there fights with them.
      this.#gate?.destroy();
      content.innerHTML = `<div class="thr-guide">${result}</div>`;
      finishGuideDOM(content.firstElementChild, { isGM: game.user.isGM });
      this.#gate = startGate(content.firstElementChild, this.#barriers, key => game.i18n.localize(key));
      content.querySelector("[data-thr-close]")?.addEventListener("click", async () => {
        content.firstElementChild.scrollTo?.({ top: 0, behavior: "instant" });
        await this.#gate.shut();
        this.close();
      }, { once: true });
      content.querySelector("[data-thr-show-welcome]")?.addEventListener("change", event => {
        game.settings.set(MODULE_ID, "showWelcome", event.target.checked);
      });
    }

    _onClose(options) {
      super._onClose?.(options);
      this.#gate?.destroy();
      this.#gate = null;
    }
  };
  return GuideApp;
}

/** Open the guide window. */
export function openGuide(options = {}) {
  const App = getGuideApp();
  return new App(options).render({ force: true });
}

/** On world load: show what's new if this user hasn't seen this version yet. */
export async function maybeShowWelcome() {
  try {
    const lastSeen = game.settings.get(MODULE_ID, "lastSeenVersion") || null;
    const enabled = game.settings.get(MODULE_ID, "showWelcome");
    if (lastSeen !== MODULE_VERSION) await game.settings.set(MODULE_ID, "lastSeenVersion", MODULE_VERSION);
    if (!shouldShowWelcome(MODULE_VERSION, lastSeen, enabled)) return;
    if (!game.user.isGM && lastSeen) {
      // Players are not bothered with updates that change nothing for them.
      const changelog = JSON.parse(await fetchText(`${BASE}/changelog.json`));
      if (!hasNews(changelog, MODULE_VERSION, lastSeen, false)) return;
    }
    await openGuide({ lastSeen });
  } catch (err) {
    console.error(`${LOG_PREFIX} Could not open the welcome window.`, err);
  }
}
