// A 54-sticker cube. Axes: x right, y up, z front. Each sticker has a position, a facing and a color.
const turns = {
  U: [p => p[1] === 1, ([x, y, z]) => [-z, y, x]],
  D: [p => p[1] === -1, ([x, y, z]) => [z, y, -x]],
  R: [p => p[0] === 1, ([x, y, z]) => [x, z, -y]],
  L: [p => p[0] === -1, ([x, y, z]) => [x, -z, y]],
  F: [p => p[2] === 1, ([x, y, z]) => [y, -x, z]],
  B: [p => p[2] === -1, ([x, y, z]) => [-y, x, z]],
};
turns.M = [p => p[0] === 0, turns.L[1]];
turns.r = [p => p[0] >= 0, turns.R[1]];
turns.f = [p => p[2] >= 0, turns.F[1]];

const opposite = { white: "yellow", yellow: "white", green: "blue", blue: "green", red: "orange", orange: "red" };
const key = v => v.map(n => n + 0).join();

// hold looks like "White down, green front, orange right"
export function solved(hold = "White down, green front, orange right") {
  const at = Object.fromEntries(hold.toLowerCase().split(", ").map(t => t.split(" ").reverse()));
  const up = at.up || opposite[at.down];
  const right = at.right || opposite[at.left];
  const color = {
    "0,1,0": up, "0,-1,0": opposite[up], "0,0,1": at.front, "0,0,-1": opposite[at.front],
    "1,0,0": right, "-1,0,0": opposite[right],
  };
  const stickers = [];
  for (const [n, c] of Object.entries(color)) {
    const normal = n.split(",").map(Number);
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      const p = [x, y, z];
      if (p.reduce((sum, v, i) => sum + v * normal[i], 0) === 1) stickers.push({ p, n: normal, c: c[0].toUpperCase() });
    }
  }
  return stickers;
}

export function apply(stickers, moves) {
  for (const move of moves.trim().split(/\s+/)) {
    if (!/^[UDRLFBMrf](2|')?$/.test(move)) throw Error("Unknown move " + move);
    const [inLayer, spin] = turns[move[0]];
    const times = move[1] === "2" ? 2 : move[1] === "'" ? 3 : 1;
    for (let i = 0; i < times; i++)
      stickers = stickers.map(s => inLayer(s.p) ? { p: spin(s.p), n: spin(s.n), c: s.c } : s);
  }
  return stickers;
}

export const sticker = (stickers, p, n) => stickers.find(s => key(s.p) === key(p) && key(s.n) === key(n)).c;
export const snapshot = stickers => stickers.map(s => `${key(s.p)}|${key(s.n)}|${s.c}`).sort().join("\n");

const steps = [-1, 0, 1];
const down = [1, 0, -1];

// The three visible faces, in the order the page draws them: top, front, right.
export function visibleFaces(c) {
  return [
    ...steps.flatMap(z => steps.map(x => sticker(c, [x, 1, z], [0, 1, 0]))),
    ...down.flatMap(y => steps.map(x => sticker(c, [x, y, 1], [0, 0, 1]))),
    ...down.flatMap(y => down.map(z => sticker(c, [1, y, z], [1, 0, 0]))),
  ].join("");
}

// The 5x5 overhead map: back strip first, front strip last, corners blank.
export function overhead(c) {
  return [
    ["_", ...steps.map(x => sticker(c, [x, 1, -1], [0, 0, -1])), "_"],
    ...steps.map(z => [sticker(c, [-1, 1, z], [-1, 0, 0]), ...steps.map(x => sticker(c, [x, 1, z], [0, 1, 0])), sticker(c, [1, 1, z], [1, 0, 0])]),
    ["_", ...steps.map(x => sticker(c, [x, 1, 1], [0, 0, 1])), "_"],
  ];
}

// Do the four edges on the given layer (1 top, -1 bottom) match it and the side centers?
export function crossSolved(c, y) {
  const center = sticker(c, [0, y, 0], [0, y, 0]);
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
    sticker(c, [x, y, z], [0, y, 0]) === center && sticker(c, [x, y, z], [x, 0, z]) === sticker(c, [x, 0, z], [x, 0, z]));
}
