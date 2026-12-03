import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installFoundryMock, MockScene, MockWall, readJSON } from "./foundry-mock.js";

installFoundryMock();
const { ProfileRegistry } = await import("../scripts/profiles/profile-registry.js");
const { FoundryV14Adapter } = await import("../scripts/adapters/foundry-v14.js");
const { BarrierManager } = await import("../scripts/core/barrier-manager.js");
const { HelperWalls } = await import("../scripts/core/helper-walls.js");
const { levelIds, onViewedLevel, sameLevels } = await import("../scripts/core/levels.js");

let manager, helpers;
beforeEach(() => {
  installFoundryMock();
  const profiles = new ProfileRegistry();
  profiles.registerMany(readJSON("../profiles/barriers.json"), readJSON("../profiles/materials.json"));
  const adapter = new FoundryV14Adapter();
  manager = new BarrierManager({ profiles, adapter });
  helpers = new HelperWalls({ adapter });
});

test("level ids from a Set, an array, or nothing (V13)", () => {
  assert.deepEqual(levelIds({ levels: new Set(["b", "a"]) }), ["a", "b"]);
  assert.deepEqual(levelIds({ _source: { levels: ["x"] } }), ["x"]);
  assert.deepEqual(levelIds({}), []);
  assert.equal(sameLevels({ levels: new Set(["a", "b"]) }, { levels: ["b", "a"] }), true);
  assert.equal(sameLevels({ levels: ["a"] }, {}), false);
});

test("on the viewed level: Foundry's own check first, then the level ids", () => {
  const ground = { id: "ground" };
  assert.equal(onViewedLevel({ levels: ["upstairs"] }, null), true, "no levels on the canvas (V13)");
  assert.equal(onViewedLevel({ levels: [] }, ground), true, "empty = every level");
  assert.equal(onViewedLevel({ levels: ["ground"] }, ground), true);
  assert.equal(onViewedLevel({ levels: ["upstairs"] }, ground), false);
  assert.equal(onViewedLevel({ levels: ["upstairs"], includedInLevel: () => true }, ground), true, "Foundry decides when it can");
});

async function ajarDoor(scene, levels) {
  const wall = scene.add(new MockWall(levels ? { levels } : {}));
  await manager.attach(wall, "door");
  await manager.setAjar(wall, 0.2);
  await helpers.sync(wall);
  return wall;
}

test("a helper wall sits on its door's levels", async () => {
  const scene = new MockScene();
  const wall = await ajarDoor(scene, ["upstairs"]);
  const [helper] = helpers.find(scene, wall.id);
  assert.deepEqual(levelIds(helper), ["upstairs"]);
});

test("a door without levels gets a helper without levels (V13, or every level)", async () => {
  const scene = new MockScene();
  const wall = await ajarDoor(scene, null);
  const [helper] = helpers.find(scene, wall.id);
  assert.equal(helper._source.levels, undefined);
});

test("moving a door to another level moves its helper too", async () => {
  const scene = new MockScene();
  const wall = await ajarDoor(scene, ["ground"]);
  wall._source.levels = ["cellar"];
  await helpers.sync(wall);
  const found = helpers.find(scene, wall.id);
  assert.equal(found.length, 1, "updated, not duplicated");
  assert.deepEqual(levelIds(found[0]), ["cellar"]);
});

test("textures are drawn only for barriers on the viewed level", async () => {
  const { BarrierTextures } = await import("../scripts/canvas/barrier-textures.js");
  const profiles = new ProfileRegistry();
  profiles.registerMany(readJSON("../profiles/barriers.json"), readJSON("../profiles/materials.json"));
  const attached = async (id, levels) => {
    const wall = new MockWall({ c: [0, 0, 100, 0], levels });
    wall.id = id;
    await manager.attach(wall, "bars");
    return wall;
  };
  const walls = [await attached("ground-bars", ["ground"]), await attached("upstairs-bars", ["upstairs"]), await attached("everywhere", [])];
  const added = [];
  class FakeMesh {
    constructor({ name }) { this.name = name; this.position = { set() {} }; this.anchor = { set() {} }; }
    destroy() { this.destroyed = true; }
  }
  globalThis.foundry.canvas = { primary: { PrimarySpriteMesh: FakeMesh }, loadTexture: async () => ({}) };
  globalThis.canvas = { level: { id: "ground" }, grid: { size: 100 }, scene: { walls, grid: { size: 100 } }, primary: { addChild: m => added.push(m.name) } };
  await new BarrierTextures().refresh();
  assert.deepEqual([...new Set(added)].sort(), ["threshold.everywhere", "threshold.ground-bars"]);
});
