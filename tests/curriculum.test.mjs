// Checks the embedded curriculum and every diagram against a cube model. Run: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { solved, apply, snapshot, visibleFaces, overhead, crossSolved } from "./cube.mjs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const db = JSON.parse(html.match(/id="curriculum">([\s\S]*?)<\/script>/)[1]);
const faces = JSON.parse(html.match(/const faces=(\{.*?\});/)[1]);
const solutionFromSetup = Function(html.match(/function solutionFromSetup[\s\S]*?\n}/)[0] + ";return solutionFromSetup")();
const skill = id => db.skills.find(s => s.id === id);
const drills = db.skills.flatMap(s => (s.drills || [{ setup: s.setup, answer: solutionFromSetup(s.setup) }]).map(d => ({ ...d, id: s.id })));

test("counts and IDs", () => {
  assert.equal(new Set(db.skills.map(s => s.id)).size, 31);
  assert.equal(db.skills.length, 31);
  assert.equal(drills.length, 36);
  assert.equal(new Set(db.tips.map(t => t.id)).size, 17);
  const core = db.skills.filter(s => !s.bonus);
  assert.equal(core.length, 28);
  assert.deepEqual(["cross", "f2l", "oll", "pll"].map(p => core.filter(s => s.id.startsWith(p + "-")).length), [7, 6, 9, 6]);
  assert.deepEqual(db.skills.filter(s => s.bonus).map(s => s.id), ["swap-adjacent", "swap-opposite", "oll-dot"]);
});

test("every answer undoes its setup", () => {
  for (const d of drills) {
    const start = solved(d.hold);
    const after = apply(start, d.setup);
    assert.notEqual(snapshot(after), snapshot(start), d.id + " setup changes nothing");
    assert.equal(snapshot(apply(after, d.answer)), snapshot(start), `${d.id}: ${d.setup}`);
  }
});

test("cross setups break the cross, F2L setups keep it", () => {
  for (const d of drills) {
    const c = apply(solved(d.hold), d.setup);
    if (d.id.startsWith("cross-")) assert.equal(crossSolved(c, -1), false, d.id);
    if (d.id.startsWith("swap-")) assert.equal(crossSolved(c, 1), false, d.id);
    if (d.id.startsWith("f2l-")) assert.equal(crossSolved(c, -1), true, d.id);
  }
});

test("cube pictures match their setups", () => {
  const pictured = drills.filter(d => !skill(d.id).grid);
  assert.equal(Object.keys(faces).length, pictured.length);
  for (const d of pictured) assert.equal(faces[d.setup], visibleFaces(apply(solved(d.hold), d.setup)), `${d.id}: ${d.setup}`);
});

test("last-layer diagrams match their setups", () => {
  const letter = { G: "F", O: "R", B: "B", R: "L", Y: "Y" };
  for (const s of db.skills.filter(s => s.grid)) {
    const real = overhead(apply(solved(), s.setup));
    s.grid.split("/").forEach((row, r) => [...row].forEach((want, c) => {
      const got = real[r][c], where = `${s.id} row ${r} column ${c}`;
      if (want === "x") return;
      if (want === "_") assert.equal(got, "_", where);
      else if (want === "-") assert.notEqual(got, "Y", where);
      else assert.equal(letter[got], want, where);
    }));
  }
});

test("details called out in the brief", () => {
  assert.equal(solutionFromSetup(skill("oll-sune").setup), "R U R' U R U2 R'");
  assert.equal(solutionFromSetup("r f' M2"), "M2 f r'");
  assert.ok(solutionFromSetup(skill("pll-z").setup).endsWith(" U"));
  assert.deepEqual(skill("cross-opposite").drills.map(d => d.hold), ["White down, blue front, red right", "White down, red front, blue left"]);
  for (const id of ["swap-adjacent", "swap-opposite"]) {
    assert.match(skill(id).cue, /^White is up/);
    assert.match(skill(id).drills[0].hold, /^White up/);
  }
  assert.equal(skill("pll-ua").grid.split("/")[0], "_BLB_");
  assert.equal(skill("pll-ub").grid.split("/")[0], "_BRB_");
});

test("the page is self-contained", () => {
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet|@import|url\(http|\bfetch\(|XMLHttpRequest|sendBeacon|@@/);
});
