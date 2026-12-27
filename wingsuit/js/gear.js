// What you can win: suits and helmets, each for one thing done in flight. Pure lists and sums; main.js shows and wears them.
// goal: [what is counted, how many]. Rings count in every flight, even one that ends on a rock
const SAY = {
  rings: n => [`Fly through ${n} rings`, k => `${k} more ring${k > 1 ? 's' : ''}`],
  lands: n => [n > 1 ? `Land in ${n} places` : 'Land once', k => k > 1 ? `Land in ${k} more places` : n > 1 ? 'Land in 1 more place' : 'Land once'],
  wins: n => [n > 1 ? `Win ${n} races` : 'Win a race', k => k > 1 ? `${k} more wins` : n > 1 ? '1 more win' : 'Win a race'],
  fast: n => [n > 1 ? `Beat your best time ${n} times` : 'Beat your best time', k => k > 1 ? `Beat your best time ${k} more times` : 'Beat your best time'],
  days: n => [`Land the daily flight ${n} days in a row`, k => `${k} more daily flight${k > 1 ? 's' : ''} in a row`],
};
// in the order they are likely to be won
export const PRIZES = [
  { id: 's0', type: 'suit', i: 0, name: 'Matterhorn' }, { id: 'h0', type: 'helmet', i: 0, name: 'Classic' },
  { id: 'h1', type: 'helmet', i: 1, name: 'Blaze', goal: ['rings', 10] },
  { id: 's1', type: 'suit', i: 1, name: 'Glacier', goal: ['rings', 25] },
  { id: 's2', type: 'suit', i: 2, name: 'Edelweiss', goal: ['lands', 1] },
  { id: 'h2', type: 'helmet', i: 2, name: 'Toxic', goal: ['fast', 1] },
  { id: 's6', type: 'suit', i: 6, name: 'Nightfall', goal: ['wins', 1] },
  { id: 's3', type: 'suit', i: 3, name: 'Föhn', goal: ['rings', 60] },
  { id: 'h3', type: 'helmet', i: 3, name: 'Hornet', goal: ['lands', 3] },
  { id: 'h4', type: 'helmet', i: 4, name: 'Carbon', goal: ['wins', 3] },
  { id: 's7', type: 'suit', i: 7, name: 'Aurora', goal: ['days', 3] },
  { id: 's4', type: 'suit', i: 4, name: 'Aletsch', goal: ['fast', 3] },
  { id: 'h5', type: 'helmet', i: 5, name: 'Checkers', goal: ['rings', 150] },
  { id: 'h6', type: 'helmet', i: 6, name: 'Chrome', goal: ['fast', 6] },
  { id: 's5', type: 'suit', i: 5, name: 'Gold Vreneli', goal: ['lands', 8] },
  { id: 'h7', type: 'helmet', i: 7, name: 'Gold', goal: ['wins', 10] },
];
export const list = type => PRIZES.filter(p => p.type === type);
const sums = save => ({ rings: 0, wins: 0, fast: 0, days: 0, ...save.got, lands: Object.keys(save.tour || {}).length });
export const wants = p => p.goal ? SAY[p.goal[0]](p.goal[1])[0] : '';
const left = (p, S) => p.goal ? p.goal[1] - S[p.goal[0]] : 0;
// moves everything just earned into the wardrobe and returns it
export function award(save) {
  const S = sums(save), own = save.own ||= { ['s' + (save.suit || 0)]: 1 }, news = PRIZES.filter(p => !own[p.id] && left(p, S) <= 0); for (const p of news) own[p.id] = 1; return news;
}
// the prize that is nearest, and what it still takes
export function next(save) {
  const S = sums(save), L = PRIZES.filter(p => !save.own[p.id]).sort((a, b) => left(a, S) / a.goal[1] - left(b, S) / b.goal[1]); const p = L[0]; return p ? { p, text: SAY[p.goal[0]](p.goal[1])[1](left(p, S)) } : null;
}
