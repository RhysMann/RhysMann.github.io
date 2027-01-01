// Three small goals at a time. Clear all three and you go up a level; levels win trail colours. Pure lists and sums; main.js shows them.
// kinds: what is counted, and whether it has to be done in one flight
const K = {
  rings: [n => `Fly through ${n} rings`, 0], chain: [n => `${n} rings in a row`, 1], close: [n => `Skim the rock ${n} times`, 0], pass: [n => n > 1 ? `Overtake ${n} times` : 'Overtake a rival', 0], boost: [n => `Use ${n} boosts in one flight`, 1],
  far: [n => n === 50 ? 'Get halfway down' : `Get ${n}% of the way down`, 1], lead: [n => `Lead for ${n} seconds in one flight`, 1], land: [n => n > 1 ? `Land ${n} times` : 'Reach the landing', 0], win: [n => n > 1 ? `Win ${n} races` : 'Win a race', 0], jump: [n => `Jump ${n} times`, 0],
};
const SETS = [
  [['rings', 3], ['jump', 2], ['far', 10]], [['chain', 3], ['boost', 1], ['pass', 2]], [['rings', 12], ['close', 3], ['far', 25]], [['chain', 5], ['lead', 10], ['jump', 5]], [['boost', 3], ['far', 40], ['pass', 6]], [['rings', 30], ['close', 8], ['lead', 20]],
  [['land', 1], ['chain', 7], ['pass', 8]], [['win', 1], ['boost', 5], ['rings', 40]], [['far', 75], ['close', 15], ['lead', 35]], [['chain', 10], ['land', 2], ['pass', 12]], [['win', 2], ['rings', 60], ['boost', 7]], [['lead', 50], ['close', 25], ['land', 3]],
];
export const set = lv => { if (lv <= SETS.length) return SETS[lv - 1]; const k = lv - SETS.length, S = SETS[6 + (k - 1) % 6]; return S.map(([a, n]) => [a, a === 'far' ? 90 : a === 'chain' ? Math.min(16, n + k) : a === 'lead' ? Math.min(70, n + 2 * k) : a === 'boost' ? Math.min(10, n + (k >> 1)) : Math.round(n * (1 + .15 * k))]); };
export const TRAILS = [{ name: 'Suit colour', lv: 1 }, { name: 'Volt', lv: 2, c: [.62, 1, .03] }, { name: 'Ember', lv: 4, c: [1.3, .24, .02] }, { name: 'Ice', lv: 6, c: [.08, .75, 1.3] }, { name: 'Magenta', lv: 8, c: [1.3, .04, .62] }, { name: 'Ultraviolet', lv: 11, c: [.42, .08, 1.4] }, { name: 'Gold', lv: 15, c: [1.4, .72, .08] }];
export const label = (k, n) => K[k][0](n).replace('Use 1 boosts in one flight', 'Use your boost');
const book = save => save.goals ||= { lv: 1, at: [0, 0, 0] };
export const level = save => book(save).lv;
export const state = save => { const b = book(save); return set(b.lv).map(([k, n], i) => ({ k, n, at: Math.min(n, b.at[i]), text: label(k, n), done: b.at[i] >= n })); };
// a new flight: goals that count within one flight begin again, unless they are done
export function begin(save) { const b = book(save); set(b.lv).forEach(([k, n], i) => { if (K[k][1] && b.at[i] < n) b.at[i] = 0; }); }
// something happened. add: counted up; otherwise the best value so far. Returns the goals this finished
export function hit(save, kind, v = 1, add = true) { const b = book(save), out = []; set(b.lv).forEach(([k, n], i) => { if (k !== kind || b.at[i] >= n) return; b.at[i] = add ? b.at[i] + v : Math.max(b.at[i], v); if (b.at[i] >= n) out.push(label(k, n)); }); return out; }
// all three done: the next level, and the trail it wins, if any. Only ever between flights
export function up(save) { const b = book(save); if (!set(b.lv).every(([, n], i) => b.at[i] >= n)) return null; b.lv++; b.at = [0, 0, 0]; const t = TRAILS.findIndex(q => q.c && q.lv === b.lv); return { lv: b.lv, trail: t }; }
export const nextTrail = save => TRAILS.find(t => t.lv > book(save).lv);
