'use strict';
// Only a salted hash of the secret code is stored here, never the code itself.
const CODE_SALT = 'de31b984b346693b9e879fb1fc0cd230';
const CODE_HASH = '63d57c683eaf71bb58da8fe4260f9a04dd62b6c6a9aa82f9a60b8173224ee995';
let creativeOn = false; // forgotten on reload, so the code is needed again
const make = {el: 'fire', lvl: 1, finish: 'normal', stars: 0, count: 1};

async function codeMatches(text) {
  const bytes = hex => Uint8Array.from(hex.match(/../g), h => parseInt(h, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: bytes(CODE_SALT), iterations: 200000}, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('') === CODE_HASH;
}
async function redeem() {
  const field = $('#secret'), text = field?.value.trim();
  if (!text) return;
  field.value = '';
  try {
    if (!await codeMatches(text)) return toast('Wrong code');
  } catch (e) { return toast('The code works only on https'); }
  creativeOn = true; render(); creativeMenu();
}
function creativeMenu() {
  if (!creativeOn) return;
  const top = $('#modal').scrollTop;
  const chips = (key, list) => `<div class="chips">${list.map(([v, label]) => `<button class="${make[key] === v ? 'on' : ''}" data-act="pick" data-key="${key}" data-value="${v}">${label}</button>`).join('')}</div>`;
  openModal(`<div class="creative" style="display:contents"><h2>Creative menu</h2>
    <h3>Coins · 🪙${S.coins}</h3>
    <div class="row">${[1000, 10000, 100000].map(n => `<button class="btn" data-act="addcoins" data-n="${n}">+${n}</button>`).join('')}</div>
    <h3>Tokens · 🎟️${S.tokens}</h3>
    <div class="row">${[10, 100].map(n => `<button class="btn" data-act="addtokens" data-n="${n}">+${n}</button>`).join('')}</div>
    <h3>Packs</h3>
    <div class="row">${PACKS.map(p => `<button class="btn alt" data-act="addpack" data-id="${p.id}">${p.name} (${S.packs[p.id] || 0})</button>`).join('')}</div>
    <h3>XP potions</h3>
    <div class="row">${POTIONS.map(p => `<button class="btn alt" data-act="addpotion" data-id="${p.id}">+10 × ${p.xp} XP (${S.potions[p.id]})</button>`).join('')}</div>
    <h3>Cards</h3>
    <div class="row"><label>Level <input id="makeLvl" type="number" min="1" max="${MAX_LEVEL}" inputmode="numeric" value="${make.lvl}"></label></div>
    ${chips('finish', Object.entries(FINISHES).map(([k, f]) => [k, f.name]))}
    ${chips('stars', [0, 1, 2, 3].map(n => [n, n ? '★'.repeat(n) : 'No stars']))}
    ${chips('count', [1, 3, 10].map(n => [n, `${n}×`]))}
    ${chips('el', Object.entries(ELEMENTS).map(([k, e]) => [k, `${e.icon} ${e.name}`]))}
    <div class="muted">Tap a creature to add it. Total cards: ${S.cards.length}</div>
    <div class="grid">${SPECIES.filter(s => s.el === make.el).sort((a, b) => a.rarity - b.rarity).map(s => `<button class="slot" data-act="addcard" data-id="${s.id}" title="${s.name}" style="--r:${RARITIES[s.rarity].color}">
      <img loading="lazy" src="${creatureArt(s)}" alt="${s.name}"><span class="rar"></span></button>`).join('')}</div>
    <button class="btn" data-act="close">Close</button></div>`);
  $('#modal').scrollTop = top;
}
// The buttons do nothing unless the code was entered.
const creative = change => el => { if (!creativeOn) return; change(el.dataset); save(); creativeMenu(); };
Object.assign(actions, {
  redeem,
  creative: creativeMenu,
  pick: creative(d => { make[d.key] = d.key === 'stars' || d.key === 'count' ? Number(d.value) : d.value; }),
  addcoins: creative(d => { S.coins = Math.min(1000000000, S.coins + Number(d.n)); }),
  addtokens: creative(d => { S.tokens += Number(d.n); }),
  addpack: creative(d => { S.packs[d.id] = (S.packs[d.id] || 0) + 1; toast(`${packById(d.id).name} added`); }),
  addpotion: creative(d => { S.potions[d.id] += 10; }),
  addcard: creative(d => {
    for (let i = 0; i < make.count; i++) S.cards.push({id: S.nextId++, sp: d.id, lvl: make.lvl, xp: 0, finish: make.finish, stars: make.stars});
    if (!S.seen.includes(d.id)) S.seen.push(d.id);
    toast(`${make.count}× ${byId(d.id).name} added`);
  })
});
document.addEventListener('input', e => {
  if (e.target.id === 'makeLvl') make.lvl = Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(e.target.value)) || 1));
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'secret') redeem(); });
