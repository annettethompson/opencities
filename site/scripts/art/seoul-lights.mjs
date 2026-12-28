// The Avenue of Youth in Seoul and the lanes beside it, by day and after dark, and names on upper floors anywhere on the map: places/kr/seoul/lights.json.
//   BY=your-github-username node site/scripts/art/seoul-lights.mjs            NAMES=only leaves out every board without a name
// A name is written only for a business that OpenStreetMap puts on an upper floor, on that floor and exactly as it is mapped. Every other board is plain light and color.
// The streets, the counts and the colors come from the openly licensed photos in SOURCES. The walls and roofs are the map's own.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const { cos, sin, PI, hypot, min, max, floor } = Math, by = process.env.BY, onlyNames = process.env.NAMES === "only";
if (!by) throw new Error("Say whose work this is: BY=your-github-username node site/scripts/art/seoul-lights.mjs");
const PLACE = new URL("../../../places/kr/seoul/", import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, PLACE), "utf8"));
const scene = json("scene.json"), { center: [lat0, lon0] } = json("place.json"), wide = 111320 * cos((lat0 * PI) / 180);
const n = (v, k = 1e7) => Math.round(v * k) / k, spot = ([x, y]) => [n(lat0 + y / 111320), n(lon0 + x / wide)], meters = (lat, lon) => [(lon - lon0) * wide, (lat - lat0) * 111320];
/** The same number every time. */
const roll = (k) => { const s = sin(k * 12.9898) * 43758.5453; return s - floor(s); };

const COMMONS = "https://commons.wikimedia.org/wiki/File:";
const SOURCES = [
  // The avenue itself, looking north from its south end after dark, by kallerna.
  `${COMMONS}Jonggak_Avenue_of_Youth.jpg`,
  // The street beside it at dusk, by Thomas Roessler, and the same blocks by day, by Fumihiko Ueno and Tim Walker.
  `${COMMONS}4065783895_Jpg_(165456881).jpeg`, `${COMMONS}Gwancheol-dong,_Jongno-gu,_Seoul,_South_Korea_-_panoramio.jpg`, `${COMMONS}Busy_street,_Seoul.jpg`,
  "https://www.openstreetmap.org/way/355884899",
];

// ---- The map ----

const BOX = "37.5675,126.9815,37.5722,126.9895", ALL = "37.5520,126.9587,37.5970,127.0153";
/** What OpenStreetMap has, kept in .cache so a second run asks nothing. */
async function read(file, ask) {
  const at = new URL(`../../../.cache/${file}`, import.meta.url);
  if (!existsSync(at)) {
    const got = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "user-agent": "OpenCities (https://opencities.dev)" }, body: new URLSearchParams({ data: `[out:json][timeout:100];${ask}out tags center;` }) });
    if (!got.ok) throw new Error(`The map service answered ${got.status}. Try again in a few minutes.`);
    mkdirSync(new URL(".", at), { recursive: true }); writeFileSync(at, await got.text());
  }
  return JSON.parse(readFileSync(at, "utf8")).elements.filter((e) => e.type === "node" && e.tags?.name);
}
const KINDS = ["amenity", "shop", "office", "leisure", "craft", "healthcare", "tourism"], NOT = /^(embassy|toilets|parking|bench|artwork|attraction|bicycle_rental|police|post_box|diplomatic)$/;
const placed = (e) => ({ id: `n${e.id}`, name: e.tags.name.trim(), kind: KINDS.map((k) => e.tags[k]).find(Boolean), at: meters(e.lat, e.lon), storey: storeyOf(e.tags) });
const businesses = (await read("avenue-of-youth.json", `nwr["name"](${BOX});`)).filter((e) => KINDS.some((k) => e.tags[k] && !NOT.test(e.tags[k]))).map(placed);
// Only places to eat, drink, shop and go out get a name. Clinics, offices, embassies and anything inside a mall or a station are left out.
const OUT = /^(cafe|bar|pub|nightclub|restaurant|fast_food|cinema|theatre|karaoke_box|internet_cafe)$/, upstairs = (await read("seoul-floors.json", `(nwr["name"]["addr:floor"](${ALL});nwr["name"]["level"](${ALL}););`)).filter((e) => (OUT.test(e.tags.amenity ?? "") || e.tags.shop || e.tags.leisure === "bowling_alley") && e.tags.indoor !== "yes").map(placed).filter((s) => s.storey > 1);
/** The storey a business is on, with 1 on the ground. OpenStreetMap counts `level` from 0, and `addr:floor` as people there do, from 1. Level 1 is left out, because mappers use it for both the ground and the floor above it. */
function storeyOf(tags) {
  if (/^\d+$/.test(tags["addr:floor"] ?? "")) return Number(tags["addr:floor"]);
  return /^\d+$/.test(tags.level ?? "") && Number(tags.level) > 1 ? Number(tags.level) + 1 : 1;
}

const area = (r) => r.reduce((t, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return t + (x * v - u * y); }, 0) / 2;
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
const off = ([x, y], [[a, b], [c, d]]) => { const l = (c - a) ** 2 + (d - b) ** 2 || 1, t = max(0, min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)); return hypot(x - a - t * (c - a), y - b - t * (d - b)); };
const two = (f) => Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2] / 2, f[i * 2 + 1] / 2]);
const [south, west, north, east] = BOX.split(",").map(Number), low = meters(south, west), high = meters(north, east);
const buildings = scene.buildings.map(([id, top, ...f]) => ({ id, top: top / 2, ring: two(f) })).filter(({ ring: [[x, y]] }) => x > low[0] && x < high[0] && y > low[1] && y < high[1]).map((b) => ({ ...b, ring: area(b.ring) < 0 ? b.ring.reverse() : b.ring, here: businesses.filter((s) => inside(s.at, b.ring)) }));
const roads = scene.roads.flatMap(([, ...f]) => two(f).map((p, i, l) => [l[i - 1], p]).slice(1));
const FIRST = 4.4, FLOOR = 3.4, startOf = (storey) => FIRST + (storey - 2) * FLOOR, floorsOf = (b) => max(1, floor((b.top - FIRST - 0.3) / FLOOR) + 1);

/** The walls of a building that stand at a street, with open air in front of them. */
function wallsOf(b, streets, reach, beside = buildings) {
  return b.ring.flatMap((p, i) => {
    const q = b.ring[(i + 1) % b.ring.length], long = hypot(q[0] - p[0], q[1] - p[1]), way = [(q[0] - p[0]) / long, (q[1] - p[1]) / long], out = [way[1], -way[0]], at = (t, o = 0) => [p[0] + way[0] * t + out[0] * o, p[1] + way[1] * t + out[1] * o];
    if (long < 2.5) return [];
    const mid = at(long / 2), near = min(...streets.map((s) => off(mid, s))), ahead = min(...streets.map((s) => off(at(long / 2, 2), s)));
    if (near > reach || ahead > near - 0.8 || beside.some((o) => o.id !== b.id && inside(at(long / 2, 2.2), o.ring))) return [];
    return [{ b, long, at, out, near, turn: n(((Math.atan2(out[0], out[1]) * 180) / PI + 360) % 360, 10) }];
  });
}
/** Whether a sign that sticks out here has open air around it. */
const open = (w, t, reach, beside = buildings) => [0.5, reach].every((o) => !beside.some((b) => inside(w.at(t, o), b.ring)));

// ---- The streets ----

// Meters east and north of the avenue's crossing with its lanes, near the middle of it.
const X = -109.84, Y = -556.6, street = (...l) => l.slice(1).map((p, i) => [l[i], p].map(([x, y]) => [x + X, y + Y]));
const AVENUE = street([0, 70], [0, 7], [-1, -104]);
// The lanes within a short walk of it, where the photos of 2009 and 2010 show signs on both sides.
const LANES = [...street([-68, 7], [0, 7]), ...street([0, 7], [78, 8]), ...street([-68, -35], [0, -36]), ...street([0, -36], [78, -36]), ...street([-2, -72], [40, -73])];

// ---- Boards ----

// Lit sheets as the photos show them: white more often than all others together, then blue, yellow and red. The second color is for shapes, bands and edges.
const SHEETS = [["#f2f5ff", 15, ["#2f62d8", "#d8372c", "#1e2a50", "#2a9a5a"]], ["#1f6cf0", 6, ["#f2f5ff", "#a8d8ff"]], ["#ffd84a", 3, ["#d8372c", "#6a3a10"]], ["#ff3a2c", 3, ["#fff0d8", "#ffd84a"]], ["#2456a8", 1, ["#f2f5ff"]], ["#1a1c3c", 2, ["#ff5a48", "#f2f5ff", "#ffcf6a"]], ["#8a4ae8", 1, ["#f0e0ff"]], ["#ffe9c0", 2, ["#b8562c"]]];
const pick = (k) => { let r = roll(k) * SHEETS.reduce((t, s) => t + s[1], 0); return SHEETS.find((s) => (r -= s[1]) < 0) ?? SHEETS[0]; };
const colorsOf = (k) => { const [sheet, , with_] = pick(k); return [sheet, with_[floor(roll(k + 0.5) * with_.length)]]; };
const lookOf = (k, dark) => (dark ? "edge" : ["soft", "soft", "soft", "soft", "plain", "halves", "edge"][floor(roll(k + 0.7) * 7)]);
/** Some of them are switched off or dim, as in the photo of the avenue. */
const glowOf = (k) => n([1, 1, 0.9, 1.1, 0.8, 0.65][floor(roll(k + 0.9) * 6)], 100);

const boards = [], fronts = [], strings = [], bulbs = [], used = new Set();
const board = (w, t, up, size, hang, more) => { const [u, v] = size; boards.push({ at: spot(w.at(t)), out: w.turn, up: n(up, 100), size: [n(u, 100), n(v, 100)], hang, ...more }); };

// Names: the map's own, on the map's own floor.
const PAINT = [[/^(cafe|coffee|bakery)$/, "#6b4128"], [/^(bar|pub|nightclub)$/, "#4a3570"], [/^(restaurant|fast_food)$/, "#a8382a"], [/^(massage|beauty|hairdresser|cosmetics)$/, "#31404c"]];
const named = [], left = [], everywhere = scene.buildings.map(([id, top, ...f]) => ({ id, top: top / 2, ring: two(f) })).map((b) => ({ ...b, ring: area(b.ring) < 0 ? b.ring.reverse() : b.ring }));
for (const s of upstairs) {
  const skip = (why) => left.push(`${s.name} (${why})`), beside = everywhere.filter(({ ring: [[x, y]] }) => hypot(x - s.at[0], y - s.at[1]) < 160), at = beside.map((b) => ({ b, d: inside(s.at, b.ring) ? 0 : min(...b.ring.map((p, i) => off(s.at, [p, b.ring[(i + 1) % b.ring.length]]))) })).sort((p, q) => p.d - q.d)[0];
  if (!at || at.d > 2) { skip("no plain building here"); continue; }
  const b = at.b;
  if (s.storey > floorsOf(b)) { skip(`floor ${s.storey} is above its roof`); continue; }
  const near = roads.filter((l) => off(s.at, l) < 60), from = (w) => off(s.at, [w.at(0), w.at(w.long)]);
  // The wall at the street that is nearest. Deep inside a big building, a business has no wall of its own.
  const w = near.length ? wallsOf(b, near, 16, beside).filter((w) => w.long > 3.4 && from(w) < 14).sort((p, q) => from(p) + p.near * 0.5 - from(q) - q.near * 0.5)[0] : null;
  if (!w) { skip("no wall at a street"); continue; }
  const key = `${b.id}/${s.storey}/${w.turn}`, second = used.has(key), letters = [...s.name].length, color = PAINT.find(([r]) => r.test(s.kind))?.[1] ?? "#1f5273", more = { look: "plain", colors: [color, "#fff6e4"], name: s.name, id: s.id };
  if (boards.some((o) => o.id === s.id) || (second && w.long < 9)) { skip("another name hangs there"); continue; }
  const [px, py] = w.at(0), [qx, qy] = w.at(1), foot = max(0, min(w.long, (s.at[0] - px) * (qx - px) + (s.at[1] - py) * (qy - py)));
  // A short name in upright letters goes on a blade, and a long one flat along the wall.
  if (letters <= 6 && !/[a-z]/i.test(s.name)) { const t = second ? w.long - 0.6 : max(0.6, min(w.long - 0.6, foot)); if (!open(w, t, 1.2, beside)) { skip("no room in front"); continue; } board(w, t, startOf(s.storey) + 0.25, [0.9, min(2.8, 0.9 * letters + 0.4)], "blade", more); }
  else { const long = min(w.long - 0.8, 12, max(2.6, [...s.name].reduce((t, c) => t + (/[ -~]/.test(c) ? 0.36 : 0.62), 0.6))); if (second) { skip("another name hangs there"); continue; } board(w, max(long / 2 + 0.3, min(w.long - long / 2 - 0.3, foot)), startOf(s.storey) + 0.3, [long, 0.95], "wall", more); }
  used.add(key); used.add(`${b.id}/${s.storey}`); named.push(s.name);
}

const avenue = buildings.flatMap((b) => wallsOf(b, AVENUE, 13).sort((p, q) => q.long - p.long).slice(0, 1)), lanes = buildings.filter((b) => b.here.length).flatMap((b) => wallsOf(b, LANES, 9).filter((w) => w.long > 3.5));
const rowOf = (w, t, many, k, kind) => {
  // One board to a floor, a tall one over two floors, or a slim row with two boxes to a floor and hardly a gap, as on the right of the 2022 photo.
  const slim = kind === "slim", rows = slim ? 2 : 1;
  for (let i = 0, storey = 2; i < many * rows && storey <= floorsOf(w.b); i++) {
    const id = k + i * 1.7, colors = slim && roll(id + 0.1) < 0.6 ? SHEETS[0].slice(0, 1).concat(SHEETS[0][2][floor(roll(id + 0.5) * 4)]) : colorsOf(id), tall = kind === "tall" && storey + 1 <= floorsOf(w.b) && i % 2 === 0, reach = slim ? 0.75 : kind === "boxes" ? 1.05 : 0.85 + roll(id + 0.2) * 0.3, round = kind === "round" && i % 2 === 0;
    const high = slim ? FLOOR / 2 - 0.06 : round ? 1.1 : tall ? FLOOR * 2 - 0.12 : kind === "boxes" ? FLOOR - 0.08 : 2.2 + roll(id + 0.3) * 0.9;
    if (!used.has(`${w.b.id}/${storey}`) && open(w, t, reach + 0.4)) board(w, t, startOf(storey) + 0.12 + (slim && i % 2 ? FLOOR / 2 : 0), [round ? 1.1 : reach, high], "blade", { ...(round && { round }), look: round ? "edge" : lookOf(id, colors[0] === "#1a1c3c"), colors, glow: glowOf(id) });
    if (!slim || i % 2) storey += tall ? 2 : 1;
  }
};
if (!onlyNames) {
  // The avenue: a row up one end of each building, at most eight, and on walls over 9 m one of at most five floors at the other end.
  avenue.forEach((w, i) => {
    const k = 11 + i * 7.3, first = roll(k) < 0.5, floors = floorsOf(w.b);
    rowOf(w, first ? 0.7 : w.long - 0.7, min(8, floors - 1), k, ["boxes", "tall", "slim", "boxes"][i % 4]);
    if (w.long > 9) rowOf(w, first ? w.long - 0.7 : 0.7, min(5, floors - 1), k + 31, i % 2 ? "boxes" : "tall");
    // A lit band over the ground floor, where the map has a business behind it. The corner building's own are below.
    if (w.b.here.length && w.long > 5 && w.b.id !== "w355884899" && w.b.id !== "w355891989") { const colors = colorsOf(k + 3), long = min(w.long - 2.6, 9); if (long > 2.5) board(w, w.long / 2, 4.75, [long, 0.9], "wall", { look: colors[0] === "#1a1c3c" ? "bulbs" : i % 3 ? "edge" : "plain", colors, glow: 0.9 }); }
  });
  // The lanes: as many boards as the map has businesses in the building and one more, because the map knows about half of the signs in the photos.
  lanes.forEach((w, i) => { const k = 301 + i * 5.1; rowOf(w, roll(k) < 0.5 ? 0.7 : w.long - 0.7, min(4, w.b.here.length + 1, floorsOf(w.b) - 1), k, i % 3 ? "blades" : "round"); });

  // The corner at the south end, as in the photo of 2022: a long dark band with rows of colored bulbs and a warm border, then two lit bands along the avenue.
  const corner = buildings.find((b) => b.id === "w355884899"), sides = corner.ring.map((p, i) => [p, corner.ring[(i + 1) % corner.ring.length]]), side = (p, q) => { const long = hypot(q[0] - p[0], q[1] - p[1]), way = [(q[0] - p[0]) / long, (q[1] - p[1]) / long], out = [way[1], -way[0]]; return { b: corner, long, turn: n(((Math.atan2(out[0], out[1]) * 180) / PI + 360) % 360, 10), at: (t, o = 0) => [p[0] + way[0] * t + out[0] * o, p[1] + way[1] * t + out[1] * o] }; };
  const long = sides.map(([p, q]) => side(p, q)).sort((p, q) => q.long - p.long), front = long[0], along = long[1];
  const dark = front.long > 12 ? 11 : front.long - 1, start = front.turn > 90 && front.turn < 200 ? front.long - dark / 2 - 0.4 : dark / 2 + 0.4;
  if (front.turn > 90 && front.turn < 220) {
    board(front, start, 4.6, [dark, 2.6], "wall", { look: "bulbs", colors: ["#1a1830", "#ffb05a"], glow: 0.8 });
    const dots = []; for (let r = 0; r < 5; r++) for (let t = 0.6; t < dark - 0.5; t += 0.42) dots.push([...spot(front.at(start - dark / 2 + t, 0.3)), n(5.05 + r * 0.42, 100)]);
    bulbs.push({ at: dots, colors: ["#ff5a4a", "#5a8cff", "#5fe08a", "#ffd35a", "#e8ecff"], size: 0.1 });
  }
  const face = [front, along].find((w) => w.turn > 60 && w.turn < 120);
  if (face) [[0.36, 8, ["#eef4ff", "#4a56ff"]], [0.76, 7, ["#241a3c", "#b06aff"]]].forEach(([t, l, colors]) => board(face, face.long * t, 4.7, [l, 1.3], "wall", { look: "edge", colors, glow: 0.95 }));
  // The corner across from it: warm lines of light along the top and the bottom of its upper floor, and around three windows.
  const across = buildings.find((b) => b.id === "w355891989"), lines = across.ring.map((p, i) => [p, across.ring[(i + 1) % across.ring.length]]).map(([p, q]) => ({ p, q, long: hypot(q[0] - p[0], q[1] - p[1]) })).filter(({ p, q }) => off([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], AVENUE[1]) < 11 && (p[0] + q[0]) / 2 < X + 12 && (p[0] !== q[0] ? (p[1] + q[1]) / 2 < Y - 80 : true));
  const step = 0.2, size = 0.11, warm = ["#ffd89a"];
  for (const { p, q, long } of lines) {
    const w = { at: (t, o) => { const way = [(q[0] - p[0]) / long, (q[1] - p[1]) / long]; return [p[0] + way[0] * t + way[1] * o, p[1] + way[1] * t - way[0] * o]; } }, line = (...l) => strings.push({ line: l.map(([t, up]) => [...spot(w.at(t, 0.12)), up]), step, size, colors: warm });
    line([0, 4.5], [long, 4.5]); line([0, 9.2], [long, 9.2]);
    if (long > 10) for (const [t, half, a, b] of [[long * 0.2, 1.1, 5.6, 8], [long * 0.5, 1.1, 5.6, 8], [long * 0.8, 1.8, 5.4, 8.4]]) line([t - half, a], [t + half, a], [t + half, b], [t - half, b], [t - half, a]);
  }
}
// Shop windows glow in every building with a mapped business, on the walls at these streets.
const GLASS = ["#ffe2b4", "#fff0d8", "#ffd79a", "#f4f4ff", "#ffe8c4"];
for (const [i, w] of [...buildings.filter((b) => b.here.length).flatMap((b) => wallsOf(b, AVENUE, 13)), ...lanes].entries()) {
  // Seen from the street, a wall runs from left to right.
  fronts.push({ from: spot(w.at(w.long - 0.5)), to: spot(w.at(0.5)), high: 3.4, color: GLASS[floor(roll(i + 0.4) * GLASS.length)], glow: n(0.75 + roll(i + 0.6) * 0.3, 100) });
}

const nameless = boards.filter((b) => !b.name).length, lights = {
  by, sources: SOURCES,
  notes: `Names: ${named.length} on the whole map, each a shop or a place to eat, drink or go out that OpenStreetMap puts on an upper floor, on that floor and as it is mapped (base of 2026-12-28). OpenStreetMap counts level 0 as the ground floor and addr:floor from 1. A business marked level 1 is left out, because mappers use it for two floors. The other ${nameless} boards are all on the avenue and its lanes, and carry no writing, only light, bands and blurred shapes: the map gives no floor for any business on the avenue itself. How many there are is estimated. On the avenue there is a row up one end of each wall, with one or two boards to an upper floor for at most eight floors, and one of at most five floors at the other end of walls over 9 m, because the 2022 photo shows rows up both edges of the street. In the lanes it is one more than the map has businesses in the building, at most four, and the photos of 2009 and 2010 show at least as many. Buildings in the lanes without a mapped business have none. The bands and bulbs of w355884899 and the lines of w355891989 follow the 2022 photo. Where the other boards hang, their colors and which are dim are typical, not recorded. Shop windows glow where the map has a business. The roof over the middle of the avenue, its stalls and the signs that stand on the pavement are left out, because the map doesn't have them.`,
  ...(fronts.length && { fronts }), boards, ...(strings.length && { strings }), ...(bulbs.length && { bulbs }),
};
const lists = (v) => JSON.stringify(v);
writeFileSync(new URL("lights.json", PLACE), `{\n${Object.entries(lights).map(([k, v]) => `  ${lists(k)}: ${Array.isArray(v) ? `[\n${v.map((o) => `    ${lists(o)}`).join(",\n")}\n  ]` : lists(v)}`).join(",\n")}\n}\n`);
console.log(`${boards.length} boards, ${named.length} with a name (${named.join(", ")}), ${fronts.length} shop windows, ${strings.length} strings. Left out: ${left.join(", ") || "none"}`);
