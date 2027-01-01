// The world tour: fifteen real places, easiest first. Relief and colour come from worlds/<id>/ (tools/worlds), the rest is worked out from here.
// tree, snow, ice: metres above sea; mix: what the way down is made of; huts, road: whether people live there
const L = [
  ['table', 'Table Mountain', 'South Africa', { rock: [1.12, 0.97, 0.8], bands: 0.25, tree: 600, mix: ['stones', 'forest', 'rock', 'stones', 'road'], road: 1 }],
  ['wadirum', 'Wadi Rum', 'Jordan', { rock: [2.0, 0.72, 0.3], bands: 0.35, soil: [1.95, .74, .30], arid: 1, mix: ['stones', 'rock', 'stones', 'rock', 'stones'], dry: 1 }],
  ['trolltunga', 'Trolltunga', 'Norway', { rock: [0.918, 0.9, 0.855], bands: 0.05, tree: 900, snow: 1500, mix: ['stones', 'river', 'forest', 'stones', 'rock', 'road'], huts: 1, road: 1 }],
  ['grandcanyon', 'Grand Canyon', 'USA', { rock: [1.85, 0.8, 0.42], bands: 0.8, soil: [1.72, .82, .42], arid: 1, mix: ['stones', 'rock', 'stones', 'river', 'rock'], dry: 1 }],
  ['dolomites', 'Tre Cime', 'Italy', { rock: [1.308, 1.188, 1.008], bands: 0.35, tree: 2050, snow: 3100, mix: ['stones', 'rock', 'forest', 'road', 'forest', 'river'], huts: 1, road: 1 }],
  ['zion', 'Zion', 'USA', { rock: [2.05, 0.72, 0.34], bands: 0.45, soil: [1.82, .78, .38], arid: 0.75, tree: 2300, mix: ['rock', 'stones', 'river', 'rock', 'road', 'river'], dry: 1, road: 1 }],
  ['milford', 'Milford Sound', 'New Zealand', { rock: [0.757, 0.796, 0.741], bands: 0, tree: 950, snow: 1650, mix: ['stones', 'rock', 'forest', 'river', 'forest'] }],
  ['yosemite', 'Yosemite', 'USA', { rock: [1.281, 1.22, 1.135], bands: 0.05, arid: 0.25, tree: 2700, mix: ['rock', 'forest', 'river', 'forest', 'road', 'rock'], road: 1 }],
  ['chamonix', 'Mont Blanc', 'France', { rock: [1.13, 0.97, 0.78], bands: 0.05, tree: 2050, snow: 2900, ice: 2300, mix: ['ice', 'stones', 'rock', 'river', 'forest', 'road'], huts: 1, road: 1 }],
  ['tianmen', 'Tianmen', 'China', { rock: [1.07, 1, 0.86], bands: 0.3, tree: 1600, mix: ['rock', 'forest', 'rock', 'river', 'road', 'forest'], road: 1 }],
  ['paine', 'Torres del Paine', 'Chile', { rock: [1.134, 1.029, 0.924], bands: 0.4, arid: 0.2, tree: 750, snow: 1500, ice: 900, mix: ['ice', 'rock', 'stones', 'river', 'forest', 'rock'] }],
  ['matterhorn', 'Matterhorn', 'Switzerland', { rock: [1.073, 0.921, 0.741], bands: 0.2, tree: 2200, snow: 3000, ice: 2400, mix: ['ice', 'rock', 'stones', 'river', 'forest', 'rock'], huts: 1, road: 1 }],
  ['angel', 'Angel Falls', 'Venezuela', { rock: [1.2, 0.94, 0.74], bands: 0.4, tree: 2400, mix: ['rock', 'river', 'forest', 'rock', 'river'] }],
  ['trango', 'Trango Towers', 'Pakistan', { rock: [1.274, 1.026, 0.799], bands: 0.05, soil: [1.1, 0.98, 0.8], arid: 0.9, snow: 5000, ice: 3400, mix: ['rock', 'ice', 'rock', 'stones', 'ice'] }],
  ['everest', 'Everest', 'Nepal', { rock: [1.04, 0.892, 0.708], bands: 0.5, soil: [1.09, 0.99, 0.84], arid: 0.95, snow: 5900, ice: 4700, mix: ['ice', 'rock', 'ice', 'stones', 'ice'] }],
];
// the course is steeper than the real mountain (canyon.js, fall): where the snow and the trees end once the land has been lifted
const LIFT = { table: [9000, 1774], wadirum: [9000, -10000], trolltunga: [4417, 2733], grandcanyon: [9000, -10000], dolomites: [4223, 1883], zion: [9000, 4115], milford: [4217, 2854], yosemite: [9000, 6306], chamonix: [4368, 2372], tianmen: [9000, 4551], paine: [4576, 2462], matterhorn: [3272, 749], angel: [9000, 6210], trango: [5551, -10000], everest: [3836, -10000] };
const lerp = (a, b, t) => a + (b - a) * t;
export const PLACES = L.map(([id, name, land, o], i) => { const t = i / (L.length - 1); return { id, name, sub: land, land, level: i + 1, tree: -1e4, snow: 9e3, ice: 9e4, ...o, snowUp: LIFT[id][0], treeUp: LIFT[id][1],
  // harder as you go: narrower, taller, more winding, quicker rivals, smaller rings
  plan: true, starts: [], grade: ['First flight', 'Intermediate', 'Advanced', 'Expert', 'Extreme'][Math.min(4, i / 3 | 0)], mood: 'noon', gorge: { start: 740, half: lerp(14, 10.2, t), room: lerp(1.6, 1.4, t), wall: lerp(80, 130, t), sway: lerp(7, 15, t), wave: lerp(1340, 1020, t) }, ring: lerp(29, 21, t), rival: lerp(156, 176, t), medals: [1e5, 25e4, 45e4], par: 100 }; });
const KEY = 'nordwand1place'; let id = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('w'); if (id === null) try { id = localStorage.getItem(KEY); } catch { /* private mode */ } if (!id && typeof window !== 'undefined' && window.name.startsWith('nw:')) id = window.name.slice(3).split('|')[0];
export const here = PLACES.find(p => p.id === id) || null; // null: the Bernese Alps
// one place and one hour of the day for everyone, new at midnight
export const DAY = (d = new Date()) => d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate();
export function daily(d = new Date(), open = null) { const n = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), i = open ? open[n % open.length] : n * 7 % (PLACES.length + 1), p = PLACES[i - 1]; return { key: DAY(d), id: p ? p.id : '', name: p ? p.name : 'Jungfrau', when: d.getDay() % 3 === 0 && d.getDay() ? 'storm' : ['sunset', 'noon', 'sunrise', 'dusk', 'moon'][n % 5] /* Wednesdays and Saturdays: storm */ }; }
export const bag = { wins: typeof window !== 'undefined' && window.name.startsWith('nw:') ? +window.name.split('|')[1] || 0 : 0 }; // how many courses in a row are won, for browsers that keep nothing else
export function travel(to) { window.name = `nw:${to || ''}|${bag.wins}`; try { to ? localStorage.setItem(KEY, to) : localStorage.removeItem(KEY); } catch { /* private mode */ } const u = new URL(location.href); if (u.searchParams.has('w')) { u.searchParams.set('w', to || ''); location.replace(u); } else location.reload(); }
// the colour of the stone and the bare ground there, for the shaders: the scans give the shape, the place gives the hue
const v3 = a => `vec3(${a.map(x => x.toFixed(3)).join(',')})`;
export const GROUND = here ? `const float TOUR=1.,SNOWH=${here.snow.toFixed(1)},ARID=${(here.arid || 0).toFixed(2)};
vec3 stone(vec3 c,vec3 p){ float l=dot(c,vec3(.3,.6,.1)),w=p.y+4.*sin(p.x*.011)+4.*sin(p.z*.013),b=.5+.5*sin(w*.19+2.*sin(w*.043)),e=.5+.5*sin(w*.031+1.7*sin(w*.012)); vec3 t=${v3(here.rock)}; t*=mix(vec3(1.),mix(vec3(.80,.74,.70),vec3(1.16,1.22,1.24),b*.45+e*.55),${(here.bands || 0).toFixed(2)}); return mix(c,l*t,.86); }
vec3 soil(vec3 c){ ${here.soil ? `float l=dot(c,vec3(.3,.6,.1)); return mix(c,(l*.8+.035)*${v3(here.soil)}*1.12,${(here.arid * .92).toFixed(3)});` : 'return c;'} }
` : 'const float TOUR=0.,SNOWH=0.,ARID=0.; vec3 stone(vec3 c,vec3 p){ return c; } vec3 soil(vec3 c){ return c; }\n';
export const TREELINE = here ? here.treeUp + 150 : 2350;
