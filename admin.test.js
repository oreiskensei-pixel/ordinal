// Self-check for admin.js maths: node admin.test.js
const assert = require("assert"), A = require("./admin.js"), { S } = A;
assert(Math.abs(S.tP(2.228, 10) - 0.05) < 0.001, "t p-value");
assert(Math.abs(S.tP(1.96, 1e6) - 0.05) < 0.001, "t large df");
const f = S.fP(3, 5, 20); assert(f > 0.025 && f < 0.05, "F p-value " + f);
assert(Math.abs(S.r([1, 2, 3], [2, 4, 6]) - 1) < 1e-12, "pearson");
A.generate();
const s = Array.from({ length: A.N }, (_, i) => A.H[i * A.D + A.TODAY]);
assert(s.every(v => v >= 0 && v <= 100), "score bounds");
const bands = [0, 0, 0, 0]; s.forEach(v => bands[A.bandOf(v)]++);
console.log("bands today", bands, "mean", (s.reduce((a, b) => a + b) / s.length).toFixed(1));
assert(bands[3] > 0 && bands[0] > bands[1], "plausible distribution");
console.log("ok");

// live data: two sharing recruits, one struggling this week
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const rows = [];
for (let n = 0; n < 7; n++) {
  rows.push({ user_id: "aaaaaaaa-1", day: day(n), mood: 1, stress: 5, energy: 1, factor: "Sleep" });
  rows.push({ user_id: "bbbbbbbb-2", day: day(n), mood: 5, stress: 1, energy: 5, factor: "Training" });
}
rows.push({ user_id: "cccccccc-3", day: day(0), mood: 1, stress: 5, energy: 1 }); // not in profiles (not sharing): ignored
A.loadReal([{ id: "aaaaaaaa-1", name: "Low", company: "AOF 1st Coy", platoon: "Taskforce", section: "Recce" }, { id: "bbbbbbbb-2", name: "Fine", company: "AOF 1st Coy", platoon: "1" }, { id: "x", name: "Bad unit", company: "Alpha", platoon: "1" }, { id: "y", name: "Bad platoon", company: "AOF 1st Coy", platoon: "6" }], rows);
assert.strictEqual(A.people.length, 2, "only valid sharing profiles load");
const [low, fine] = A.people, now = p => A.H[p.i * A.D + A.TODAY];
assert.strictEqual(low.unit, "Taskforce"); assert.strictEqual(low.pl, 5); assert.strictEqual(low.section, "Recce"); assert.strictEqual(fine.unit, "Platoon 1");
assert(A.bandOf(now(low)) === 3 && A.bandOf(now(fine)) === 0, "bands " + now(low) + " " + now(fine));
assert.strictEqual(A.factor[low.i * A.D + A.TODAY], 0, "Sleep maps to factor 0");
assert.strictEqual(A.factor[fine.i * A.D + A.TODAY], -1, "good-day answers are not hardship factors");
console.log("live ok", now(low), now(fine));

// "Not done today": any answer counts, even with mood skipped
A.loadReal([{ id: "d-1", name: "Done", company: "AOF 1st Coy", platoon: "2" }, { id: "s-2", name: "Skipped mood", company: "AOF 1st Coy", platoon: "2" }, { id: "y-3", name: "Yesterday", company: "AOF 1st Coy", platoon: "3" }, { id: "n-4", name: "Never", company: "AOF 1st Coy", platoon: "Taskforce" }],
  [{ user_id: "d-1", day: day(0), mood: 4, stress: 2, energy: 4 }, { user_id: "s-2", day: day(0), mood: null, stress: 3, energy: null }, { user_id: "y-3", day: day(1), mood: 3, stress: 3, energy: 3 }]);
assert.deepStrictEqual(A.people.map(p => p.lastDay === A.TODAY), [true, true, false, false], "checked in today");
assert.deepStrictEqual(A.people.map(p => p.lastDay), [A.TODAY, A.TODAY, A.TODAY - 1, -1]);
console.log("not-done ok");
