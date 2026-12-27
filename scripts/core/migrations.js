import { FLAG_KEY, LOG_PREFIX, MODULE_ID } from "./constants.js";

/** Bundled profiles, whose stored thickness came from a preset value. */
const BUNDLED = new Set(["window", "curtained-window", "armored-glass", "bars", "viewing-slot", "force-field", "barricade"]);
/** 0.7.x preset thicknesses → 0.9 (a third, rounded). */
const THICKNESS_0_9 = new Map([[0.15, 0.05], [0.2, 0.07], [0.25, 0.08], [0.35, 0.12]]);

/**
 * New thickness for a barrier still using a 0.7.x preset value, or null to leave it.
 * Values a GM typed in themselves (anything not on the old preset list) are kept.
 */
export function migratedThickness(barrier) {
  const thickness = barrier?.appearance?.thickness;
  if (!THICKNESS_0_9.has(thickness)) return null;
  if (!BUNDLED.has(barrier.profile) && thickness !== 0.2) return null;
  return THICKNESS_0_9.get(thickness);
}

/** Does this barrier get Foundry's animated door from Threshold? */
export function needsDoorAnimationSync(barrier) {
  return Boolean(barrier?.enabled !== false && (barrier?.interaction?.door ?? "none") !== "none" && barrier?.appearance?.texture);
}

/**
 * One-time data migrations, numbered; each runs once per world, in order.
 * - 1 (0.9): thin barriers still on a 0.7.x preset thickness
 * - 2 (0.12.3): rewrite door animations so Foundry's opening follows Hinge and Swings
 */
const STEPS = [
  {
    version: 1,
    label: "barrier texture(s) made thinner",
    async apply(barriers, wall, barrier) {
      const thickness = migratedThickness(barrier);
      if (thickness === null) return false;
      await barriers.update(wall, { appearance: { thickness } });
      return true;
    }
  },
  {
    version: 2,
    label: "door animation(s) aligned with Hinge and Swings",
    async apply(barriers, wall, barrier) {
      if (!needsDoorAnimationSync(barrier)) return false;
      await barriers.sync(wall);
      return true;
    }
  }
];

/** Run the steps this world has not had yet. Must only run on the active GM's client. */
export async function runMigrations(barriers) {
  if (!game.users?.activeGM?.isSelf) return;
  const done = game.settings.get(MODULE_ID, "migrationVersion") ?? 0;
  for (const step of STEPS) {
    if (step.version <= done) continue;
    let count = 0;
    for (const scene of game.scenes ?? []) {
      for (const wall of scene.walls ?? []) {
        const barrier = wall.getFlag(MODULE_ID, FLAG_KEY);
        if (!barrier) continue;
        try {
          if (await step.apply(barriers, wall, barrier)) count++;
        } catch (err) {
          console.warn(`${LOG_PREFIX} Could not migrate wall ${wall.id} in ${scene.name}.`, err);
        }
      }
    }
    await game.settings.set(MODULE_ID, "migrationVersion", step.version);
    if (count) console.info(`${LOG_PREFIX} Migration ${step.version}: ${count} ${step.label}.`);
  }
}
