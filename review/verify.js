/* From the package root: node review/verify.js [--write] */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
require("../game/waves.js");
require("../game/engine.js");
require("../game/tape.js");
require("./cases.js");

const lab = globalThis.OrbitLab;
function extraChecks() {
  const decimal = Orbit.scene({
    rocks:[{x:140,y:473,r:12,vy:2}], shots:[{x:140,y:502.6,vy:-33.2}]
  });
  Orbit.step(decimal);
  assert.equal(decimal.score,100);
  assert.equal(decimal.shield,3);
  const cutoff = Orbit.scene({
    shield:1, rocks:[{x:320,y:473,r:12,vy:4},{x:140,y:200,r:12}],
    shots:[{x:140,y:252,vy:-80}]
  });
  Orbit.step(cutoff);
  assert.equal(cutoff.phase,'lost');
  assert.equal(cutoff.score,0);
  assert.equal(cutoff.shots[0].y,232);
  assert.equal(cutoff.rocks.length,1);
  console.log('PASS decimal tie t=0.5 | defeat t=0.25 cancels later hit t=0.5');
}
extraChecks();
const save = process.argv.includes("--write");
const folder = path.join(__dirname, "data");
const sha = data => createHash("sha256").update(data).digest("hex");
console.log("ORBIT-01232 | node", process.version, "|", save ? "WRITE" : "VERIFY");
const table = fs.readFileSync(path.join(__dirname,"../input/waves.csv"),"utf8").trim().split(/\r?\n/);
assert.equal(table.shift(), "wave,id,at,x,y,r,vx,vy");
const mirror = globalThis.ORBIT_WAVES.flatMap((group,i) =>
  group.map(r => [i+1,r.id,r.at,r.x,r.y,r.r,r.vx,r.vy]));
assert.deepEqual(table.map(line => line.split(",").map(Number)),mirror,"input/waves.csv and game/waves.js differ");
assert.deepEqual(globalThis.ORBIT_WAVES.map(group => group.length), [14,18,22]);
console.log("PASS input/waves.csv and game/waves.js | 14 + 18 + 22 rows matched");
let passed = 0, rows = 0;
const generated = [];
for (const scene of lab.scenes) {
  const run = lab.run(scene);
  const data = lab.csv(run);
  const result = run.ok ? "PASS" : "FAIL";
  console.log(result, scene.id, scene.name, "|", run.actual);
  if (!run.ok) {
    console.error("Expected", scene.expected);
    continue;
  }
  assert.equal(run.rows.length, scene.steps + 1);
  assert.equal(data, lab.csv(lab.run(scene)), scene.id + " differs on second run");
  assert.equal(data.trimEnd().split(/\r?\n/).length, scene.steps + 2);
  generated.push([scene.id, data]);
  rows += run.rows.length;
  ++passed;
}
assert.equal(passed, lab.scenes.length, "Unexpected scene result");
if (save) fs.mkdirSync(folder, {recursive: true});
for (const [id, data] of generated) {
  const file = path.join(folder, id + ".csv");
  if (save) fs.writeFileSync(file, data, "utf8");
  const reference = fs.readFileSync(file);
  assert.equal(sha(reference), sha(data), id + " differs from captured CSV");
  console.log("SHA256", sha(data), "review/data/" + id + ".csv");
}
console.log("PASS", passed + "/" + lab.scenes.length, "|", rows, "state rows per run | two runs identical | CSV matched");
