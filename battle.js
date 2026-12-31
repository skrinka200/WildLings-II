'use strict';
/* ---------- battle rules, shared by battle routes and friend duels ---------- */
const ENERGY_MAX = 4;
const RULES = 3; // both players of a duel need the same rules
const FATIGUE_ROUND = 25;
const MOVES = {
  attack:  {code:'a', icon:'⚔️', name:'Attack',  cost:0, gain:1, mult:1,   hint:'+1 ⚡'},
  ability: {code:'s', icon:'✨', name:'Ability', cost:2, gain:0, mult:1.6, hint:'strong hit + effect'},
  defend:  {code:'d', icon:'🛡️', name:'Defend',  cost:0, gain:1, mult:0,   hint:'blocks 65% · +1 ⚡'},
  break:   {code:'b', icon:'🔨', name:'Break',   cost:1, gain:0, mult:0.8, hint:'beats Defend'},
  focus:   {code:'f', icon:'🔋', name:'Focus',   cost:0, gain:2, mult:0,   hint:'+2 ⚡, no hit'}
};
// What the ability of each element does on top of the damage. A defending target stops the effect on it.
const EFFECTS = {
  fire:     ['Burn',       'enemy loses 8% HP for 2 rounds'],
  water:    ['Refresh',    'heals itself 18% HP'],
  wind:     ['Tailwind',   'gets 1 ⚡ back'],
  nature:   ['Leech',      'heals half of the damage dealt'],
  electric: ['Shock',      'enemy loses 1 ⚡'],
  ice:      ['Chill',      'enemy hits 30% weaker for 2 rounds'],
  earth:    ['Stone skin', 'takes 30% less damage for 2 rounds'],
  shadow:   ['Execute',    '+50% damage if enemy is under 40% HP'],
  light:    ['Cleanse',    'removes own bad effects, heals 10% HP'],
  poison:   ['Poison',     'enemy loses 6% HP for 3 rounds'],
  metal:    ['Pierce',     'ignores enemy defense'],
  psychic:  ['Expose',     'enemy takes 30% more damage for 2 rounds']
};
const BADGES = {burn:'🔥 Burn', poison:'☠️ Poison', chill:'❄️ Chilled', stone:'🪨 Stone skin', expose:'🔮 Exposed'};
const noEffects = () => ({burn:0, poison:0, chill:0, stone:0, expose:0});

const fighter = c => ({c, sp: byId(c.sp), max: stats(c).hp, hp: stats(c).hp, energy: 1, guarded: 0, fx: noEffects()});
const newBattle = (teams, first, random) => ({teams, active:[0, 0], round: 0, first, random});
const activeCard = (b, side) => b.teams[side][b.active[side]];
const alive = (b, side) => b.teams[side].filter(f => f.hp > 0).length;
const battleWinner = b => !alive(b, 0) ? 1 : !alive(b, 1) ? 0 : null;
const firstSide = b => (b.first + b.round) % 2;
const elementMult = (a, t) => ELEMENTS[a.sp.el].strong.includes(t.sp.el) ? 1.5 : ELEMENTS[t.sp.el].strong.includes(a.sp.el) ? 0.75 : 1;
function canUse(b, side, move) {
  const f = activeCard(b, side);
  if (move.startsWith('switch')) { const i = Number(move.slice(6)); return i !== b.active[side] && b.teams[side][i]?.hp > 0; }
  return f.energy >= MOVES[move].cost;
}
function damage(att, tgt, move, guard, roll) {
  const pierce = move === 'ability' && att.sp.el === 'metal';
  let raw = stats(att.c).pow * MOVES[move].mult * elementMult(att, tgt) * roll;
  if (att.fx.chill) raw *= 0.7;
  if (move === 'ability' && att.sp.el === 'shadow' && tgt.hp < tgt.max * 0.4) raw *= 1.5;
  if (tgt.fx.expose) raw *= 1.3;
  if (tgt.fx.stone) raw *= 0.7;
  if (guard) raw *= move === 'break' ? 1.6 : 1 - guard;
  const K = guardK(tgt.c);
  return Math.max(2, Math.round(pierce ? raw : raw * K / (K + stats(tgt.c).def)));
}
const snapshot = b => ({active: b.active.slice(), teams: b.teams.map(t => t.map(f => ({...f, fx: {...f.fx}})))});

// Plays one round with the moves of both sides and returns what happened, step by step.
function playRound(b, moves) {
  const events = [], order = [firstSide(b), 1 - firstSide(b)];
  const log = (text, hit, sound) => events.push({text, hit, sound, view: snapshot(b)});
  const used = [0, 1].map(side => canUse(b, side, moves[side]) ? moves[side] : 'attack');
  // 1. switching is always first, so the new card takes the hit
  order.forEach(side => {
    if (!used[side].startsWith('switch')) return;
    const old = activeCard(b, side);
    Object.assign(old.fx, {chill:0, stone:0, expose:0});
    old.guarded = 0;
    b.active[side] = Number(used[side].slice(6));
    log(`🔄 <b>${old.sp.name}</b> goes back, <b>${activeCard(b, side).sp.name}</b> steps in`, null, 'flip');
  });
  const cards = [0, 1].map(side => activeCard(b, side));
  // 2. guards are up before any hit; defending twice in a row is much weaker
  const guard = [0, 0];
  order.forEach(side => {
    const f = cards[side];
    if (used[side] !== 'defend') { if (!used[side].startsWith('switch')) f.guarded = 0; return; }
    guard[side] = f.guarded ? 0.3 : 0.65;
    f.guarded = 1;
    f.energy = Math.min(ENERGY_MAX, f.energy + 1);
    log(`🛡️ <b>${f.sp.name}</b> defends (${Math.round(guard[side] * 100)}%)`, null, 'block');
  });
  // 3. the other moves, in turn order
  order.forEach(side => {
    const move = used[side], att = cards[side], other = 1 - side, tgt = cards[other];
    if (move === 'defend' || move.startsWith('switch') || att.hp === 0 || tgt.hp === 0) return;
    const M = MOVES[move];
    att.energy = Math.min(ENERGY_MAX, att.energy - M.cost + M.gain);
    if (move === 'focus') return log(`🔋 <b>${att.sp.name}</b> focuses: +2 ⚡`, null, 'coin');
    const g = guard[other], mult = elementMult(att, tgt), dmg = damage(att, tgt, move, g, 0.9 + b.random() * 0.2);
    tgt.hp = Math.max(0, tgt.hp - dmg);
    const stopped = g && move !== 'break';
    let extra = stopped ? ' · blocked' : g ? ' · GUARD BROKEN' : '';
    if (mult > 1) extra += ' · super effective'; else if (mult < 1) extra += ' · weak hit';
    if (move === 'ability') {
      const el = att.sp.el, heal = n => { att.hp = Math.min(att.max, att.hp + Math.round(n)); };
      if (el === 'water') heal(att.max * 0.18);
      else if (el === 'nature') heal(dmg / 2);
      else if (el === 'wind') att.energy = Math.min(ENERGY_MAX, att.energy + 1);
      else if (el === 'earth') att.fx.stone = 3;
      else if (el === 'light') { Object.assign(att.fx, {burn:0, poison:0, chill:0, expose:0}); heal(att.max * 0.1); }
      else if (!stopped) {
        if (el === 'fire') tgt.fx.burn = 2;
        if (el === 'poison') tgt.fx.poison = 3;
        if (el === 'electric') tgt.energy = Math.max(0, tgt.energy - 1);
        if (el === 'ice') tgt.fx.chill = 3;
        if (el === 'psychic') tgt.fx.expose = 3;
      }
      if (!stopped || ['water', 'nature', 'wind', 'earth', 'light'].includes(el)) extra += ` · ${EFFECTS[el][0]}`;
    }
    log(`${M.icon} <b>${att.sp.name}</b> ${move === 'ability' ? att.sp.ability : M.name}: <b>−${dmg}</b>${extra}`, other,
      stopped ? 'block' : move === 'ability' ? 'ability' : 'attack');
  });
  // 4. end of the round: damage over time, fatigue, effects run out
  b.round++;
  order.forEach(side => {
    const f = activeCard(b, side);
    if (f.hp === 0) return;
    const tick = (share, name) => { const n = Math.max(1, Math.round(f.max * share)); f.hp = Math.max(0, f.hp - n); log(`${name} <b>${f.sp.name}</b>: −${n}`, side); };
    if (f.fx.burn) tick(0.08, '🔥 Burn hurts');
    if (f.fx.poison && f.hp) tick(0.06, '☠️ Poison hurts');
    if (b.round >= FATIGUE_ROUND && f.hp) tick(0.04 * (1 + b.round - FATIGUE_ROUND), '⌛ Fatigue hits');
    Object.keys(f.fx).forEach(k => { if (f.fx[k]) f.fx[k]--; });
  });
  // 5. a knocked out card is replaced by the next one
  order.forEach(side => {
    const f = activeCard(b, side);
    if (f.hp > 0) return;
    const next = b.teams[side].findIndex(x => x.hp > 0);
    if (next >= 0) b.active[side] = next;
    log(`💥 <b>${f.sp.name}</b> is knocked out!${next >= 0 ? ` <b>${b.teams[side][next].sp.name}</b> steps in` : ''}`);
  });
  return events;
}

/* ---------- battle screen ---------- */
// Both sides fall together when fatigue hits them in the same round: the higher HP share wins.
function finalWinner(b) {
  if (alive(b, 0) || alive(b, 1)) return battleWinner(b);
  return b.first;
}
function openBattle(title) {
  openModal(`<div class="bt">
    <div class="bt-head"><b>${title}</b><button class="bt-q" data-act="bthelp" aria-label="Rules">?</button></div>
    <div class="bt-help" id="bthelp" hidden>
      <p>Each round both sides choose one move. <b>Switching</b> happens first, then <b>Defend</b>, then the hits.</p>
      <p>🛡️ Defend stops Attack and Ability · 🔨 Break punishes Defend · 🔋 Focus charges up but leaves you open.</p>
      <p>Element advantage: 1.5× damage. After round ${FATIGUE_ROUND} fatigue hurts both sides.</p>
      ${Object.entries(EFFECTS).map(([k, [n, d]]) => `<div>${ELEMENTS[k].icon} <b>${n}</b> – ${d}</div>`).join('')}</div>
    <div class="bt-turn" id="btturn"></div>
    <div class="bt-arena"><div class="bt-side" id="me"></div><div class="bt-side" id="foe"></div></div>
    <div class="intent" id="intent"></div>
    <div class="bt-log" id="log">Choose your move.</div>
    <div class="bt-moves" id="moves"></div>
    <div id="btswitch"></div>
    <div class="row center" id="bbtn"></div></div>`);
}
function sideHTML(view, side, label) {
  const f = view.teams[side][view.active[side]], E = ELEMENTS[f.sp.el];
  return `<div class="bt-who">${label}</div>
    <div class="bt-card ${f.hp ? '' : 'ko'}" style="--r:${RARITIES[f.sp.rarity].color}"><img src="${creatureArt(f.sp)}" alt=""><span>Lv ${f.c.lvl}</span></div>
    <b class="bt-name">${E.icon} ${f.sp.name}</b>
    <div class="hpbar ${f.hp < f.max * 0.3 ? 'low' : ''}"><i style="width:${100 * f.hp / f.max}%"></i></div>
    <small>❤️ ${f.hp}/${f.max}</small>
    <div class="energy" title="Energy">${'⚡'.repeat(f.energy)}<span>${'⚡'.repeat(ENERGY_MAX - f.energy)}</span></div>
    <div class="bt-fx">${Object.entries(f.fx).filter(([, n]) => n).map(([k, n]) => `<i>${BADGES[k]} ${n}</i>`).join('')}</div>
    <div class="bt-dots">${view.teams[side].map((x, i) => `<i class="${i === view.active[side] ? 'on' : ''} ${x.hp ? '' : 'ko'}" title="${x.sp.name}">${ELEMENTS[x.sp.el].icon}</i>`).join('')}</div>`;
}
function drawBattle(view, mySide, foeName) {
  $('#me').innerHTML = sideHTML(view, mySide, 'You');
  $('#foe').innerHTML = sideHTML(view, 1 - mySide, esc(foeName));
}
function drawTurn(b, mySide) {
  const a = activeCard(b, mySide), t = activeCard(b, 1 - mySide);
  const tag = m => `<em class="${m > 1 ? 'good' : m < 1 ? 'bad' : ''}">${m}×</em>`;
  $('#btturn').innerHTML = `<span>Round ${b.round + 1} · ${firstSide(b) === mySide ? '<b>you hit first</b>' : 'enemy hits first'}</span>
    <span>Your hits ${tag(elementMult(a, t))} · Enemy hits ${tag(elementMult(t, a))}</span>`;
}
// The move buttons with the expected damage, and the bench to switch to.
function drawControls(b, mySide, off) {
  const f = activeCard(b, mySide), t = activeCard(b, 1 - mySide);
  $('#moves').innerHTML = Object.entries(MOVES).map(([key, m]) => {
    const hit = m.mult ? `~${damage(f, t, key, 0, 1)} dmg` : '';
    return `<button class="move ${key}" data-move="${key}" ${off || !canUse(b, mySide, key) ? 'disabled' : ''}>
      <b>${m.icon} ${key === 'ability' ? esc(f.sp.ability) : m.name}</b>
      <small>${[hit, m.cost ? `costs ${m.cost} ⚡` : ''].filter(Boolean).join(' · ') || m.hint}</small>
      <small class="what">${key === 'ability' ? `${EFFECTS[f.sp.el][0]}: ${EFFECTS[f.sp.el][1]}` : hit ? m.hint : ''}</small></button>`;
  }).join('');
  const bench = b.teams[mySide].map((x, i) => ({x, i})).filter(({i}) => i !== b.active[mySide]);
  $('#btswitch').innerHTML = !bench.length ? '' : `<div class="bt-label">🔄 Switch card (uses your turn)</div><div class="bt-bench">${bench.map(({x, i}) =>
    `<button data-move="switch${i}" ${off || x.hp === 0 ? 'disabled' : ''}><img src="${creatureArt(x.sp)}" alt=""><span><b>${ELEMENTS[x.sp.el].icon} ${x.sp.name}</b>
      <small>${x.hp ? `❤️ ${x.hp}/${x.max} · hits ${elementMult(x, t)}×` : 'knocked out'}</small></span></button>`).join('')}</div>`;
}
const pause = ms => new Promise(done => setTimeout(done, ms));
// Shows the events of a round one after another. Returns false when the screen was closed.
async function showRound(events, mySide, foeName, run) {
  let text = '';
  for (const e of events) {
    text += `<div>${e.text}</div>`;
    $('#log').innerHTML = text;
    drawBattle(e.view, mySide, foeName);
    if (e.sound) sfx(e.sound);
    if (e.hit != null) $('#' + (e.hit === mySide ? 'me' : 'foe')).classList.add('hit');
    await pause(850);
    if (run !== battleRun) return false;
  }
  return true;
}
function clearControls() { $('#moves').innerHTML = ''; $('#btswitch').innerHTML = ''; $('#intent').innerHTML = ''; $('#btturn').innerHTML = ''; }

/* ---------- battle routes ---------- */
let battleMove = null;
// The computer finishes a weak card, runs from a bad matchup and saves energy for abilities.
function foeChoice(b) {
  const f = activeCard(b, 1), t = activeCard(b, 0), r = Math.random();
  const ko = ['attack', 'ability', 'break'].find(m => canUse(b, 1, m) && damage(f, t, m, 0, 0.95) >= t.hp);
  if (ko && r < 0.85) return ko;
  if (elementMult(t, f) > 1 && r < 0.3) {
    const i = b.teams[1].findIndex((x, n) => n !== b.active[1] && x.hp > 0 && elementMult(t, x) <= 1);
    if (i >= 0) return 'switch' + i;
  }
  if (f.energy >= 2) return r < 0.6 ? 'ability' : r < 0.75 ? 'break' : r < 0.9 ? 'attack' : 'defend';
  if (f.energy === 0) return r < 0.5 ? 'attack' : r < 0.75 ? 'focus' : 'defend';
  return r < 0.5 ? 'attack' : r < 0.65 ? 'break' : r < 0.8 ? 'focus' : 'defend';
}
function intentText(b, move) {
  const f = activeCard(b, 1);
  if (move.startsWith('switch')) return `🔄 Switch to ${b.teams[1][Number(move.slice(6))].sp.name}`;
  return `${MOVES[move].icon} ${move === 'ability' ? `${esc(f.sp.ability)} (${EFFECTS[f.sp.el][0]})` : MOVES[move].name}`;
}
function fight(i) {
  const A = ARENAS[i], run = ++battleRun;
  const mine = S.team.map(id => S.cards.find(c => c.id === id)).filter(Boolean);
  if (!mine.length) return;
  const foes = Array.from({length: A.size}, (_, index) => {
    const boss = A.boss && index === A.size - 1;
    const sp = randomSpecies(boss ? RARITIES.length - 1 : pickRarity(A.odds), A.els);
    return fighter({sp: sp.id, lvl: boss ? A.lvl[1] : rnd(...A.lvl), finish: boss ? 'shiny' : 'normal'});
  });
  const b = newBattle([mine.map(fighter), foes], 0, Math.random);
  let busy = false, next = foeChoice(b);
  openBattle(A.name);
  $('#bbtn').innerHTML = '<button class="btn alt" data-act="close">Run away</button>';
  const ready = () => {
    drawBattle(snapshot(b), 0, 'Enemy'); drawTurn(b, 0); drawControls(b, 0, false);
    $('#intent').innerHTML = `Enemy will: <b>${intentText(b, next)}</b>`;
  };
  battleMove = async move => {
    if (run !== battleRun || busy || battleWinner(b) !== null || !canUse(b, 0, move)) return;
    busy = true; drawControls(b, 0, true);
    if (!await showRound(playRound(b, [move, next]), 0, 'Enemy', run)) return;
    if (battleWinner(b) !== null) return finish();
    busy = false; next = foeChoice(b); ready();
  };
  function finish() {
    const won = finalWinner(b) === 0;
    const coins = won ? A.coins : 10, xp = won ? A.xp : Math.round(A.xp / 6);
    const tokens = won ? tokenReward(A) : 0;
    S.coins += coins;
    S.tokens += tokens;
    S.stats[won ? 'wins' : 'losses']++;
    const dropped = won && A.vault && Math.random() < VAULT_CHANCE;
    if (dropped) S.packs.vault = (S.packs.vault || 0) + 1;
    const ups = [];
    mine.forEach(c => {
      if (!S.cards.includes(c) || c.lvl >= MAX_LEVEL) return;
      const from = c.lvl;
      addXp(c, xp);
      if (c.lvl > from) ups.push(`${byId(c.sp).name} → Lv ${c.lvl}`);
    });
    save();
    sfx(dropped ? 'legend' : won ? 'win' : 'lose');
    clearControls();
    $('#log').innerHTML = `<h2>${won ? '🏆 Victory!' : '💀 Defeat'}</h2>+🪙${coins} · +${xp} XP${tokens ? ` · +🎟️${tokens}` : ''}${ups.length ? '<br>⬆️ ' + ups.join(', ') : ''}${dropped ? '<div class="vault-drop">🎉 You got the Worldbreaker Vault with 100 cards! Open it in your inventory.</div>' : ''}`;
    $('#bbtn').innerHTML = `<button class="btn" data-fight="${i}">Fight again</button><button class="btn alt" data-act="close">Close</button>`;
  }
  ready();
}
actions.bthelp = () => { const help = $('#bthelp'); help.hidden = !help.hidden; };
