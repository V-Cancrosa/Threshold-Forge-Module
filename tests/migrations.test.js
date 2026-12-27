import { test } from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock, MockWall, readJSON } from "./foundry-mock.js";

installFoundryMock();
const { ProfileRegistry } = await import("../scripts/profiles/profile-registry.js");
const { FoundryV14Adapter } = await import("../scripts/adapters/foundry-v14.js");
const { BarrierManager } = await import("../scripts/core/barrier-manager.js");
const { runMigrations, needsDoorAnimationSync } = await import("../scripts/core/migrations.js");

test("migration 2 aligns existing doors' animations with their hinge and swing", async () => {
  installFoundryMock();
  const profiles = new ProfileRegistry();
  profiles.registerMany(readJSON("../profiles/barriers.json"), readJSON("../profiles/materials.json"));
  const manager = new BarrierManager({ profiles, adapter: new FoundryV14Adapter() });

  const door = new MockWall();
  await manager.attach(door, "door", { geometry: { hinge: "b", swing: -1 } });
  // What 0.12.2 and earlier stored: Foundry's defaults, whatever the hinge.
  door._source.animation = { ...door._source.animation, flip: false, direction: 1 };
  const bars = new MockWall();
  await manager.attach(bars, "bars");
  const barsUpdates = bars.updates.length;

  const settings = { migrationVersion: 1 };
  globalThis.game.users = { activeGM: { isSelf: true } };
  globalThis.game.settings = { get: (m, k) => settings[k], set: async (m, k, v) => { settings[k] = v; } };
  globalThis.game.scenes = [{ name: "Test", walls: [door, bars] }];

  await runMigrations(manager);
  assert.deepEqual([door._source.animation.flip, door._source.animation.direction], [true, -1]);
  assert.equal(bars.updates.length, barsUpdates, "non-door barriers are left alone");
  assert.equal(settings.migrationVersion, 2);

  door._source.animation.flip = false;
  await runMigrations(manager);
  assert.equal(door._source.animation.flip, false, "each step runs once per world");
});

test("only textured Threshold doors need the animation sync", () => {
  assert.equal(needsDoorAnimationSync({ interaction: { door: "door" }, appearance: { texture: "x.svg" } }), true);
  assert.equal(needsDoorAnimationSync({ interaction: { door: "door" }, appearance: { texture: null } }), false);
  assert.equal(needsDoorAnimationSync({ interaction: { door: "none" }, appearance: { texture: "x.svg" } }), false);
  assert.equal(needsDoorAnimationSync(null), false);
});
