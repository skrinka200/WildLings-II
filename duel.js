'use strict';
/* ---------- friend duels ---------- */
// Both players pick a move at the same time. Both phones get the same teams, seed and moves,
// so they calculate exactly the same fight.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// The whole fight is rebuilt from the seed and the moves of both players.
const moveFromCode = code => /^[0-5]$/.test(code) ? 'switch' + code : Object.keys(MOVES).find(k => MOVES[k].code === code) || 'attack';
const codeFromMove = move => move.startsWith('switch') ? move.slice(6) : MOVES[move].code;
function duelState(duel) {
  const random = seeded(duel.seed);
  return newBattle([duel.host_team, duel.guest_team].map(team => team.map(fighter)), random() < 0.5 ? 0 : 1, random);
}

async function ensureSession() {
  if (!tradeClient) throw new Error('Supabase client is not configured');
  const {data:{session}} = await tradeClient.auth.getSession();
  if (!session) {
    const {error} = await tradeClient.auth.signInAnonymously();
    if (error) throw error;
  }
}
async function duelCall(name, args) {
  await ensureSession();
  const {data, error} = await tradeClient.rpc(name, args);
  if (error) throw error;
  return data;
}
function duelError(error) {
  const msg = error?.message || String(error);
  if (/invalid (move|team)/i.test(msg)) return 'V Supabase spusť znovu soubor supabase-duels.sql v SQL Editoru.';
  if (/anonymous|sign.?ups.*disabled/i.test(msg)) return 'Supabase: zapni Anonymous sign-ins v Authentication → Providers.';
  if (/function|schema cache|relation|does not exist/i.test(msg)) return 'V Supabase ještě spusť soubor supabase-duels.sql v SQL Editoru.';
  return msg;
}
const duelTeam = () => S.team.map(id => S.cards.find(c => c.id === id)).filter(Boolean)
  .map(c => ({sp: c.sp, lvl: c.lvl, finish: c.finish, stars: starsOf(c), v: RULES}));
const validTeam = team => Array.isArray(team) && team.length > 0 && team.length <= MAX_SLOTS &&
  team.every(c => c.v === RULES && byId(c.sp) && FINISHES[c.finish] && c.lvl >= 1 && c.lvl <= MAX_LEVEL);

function duelPanel() {
  const ready = S.team.length > 0;
  const head = '<div class="panel duel"><b>⚔️ Battle a friend</b>';
  if (S.duel) return `${head}<p class="muted">You have a duel running in room ${esc(S.duel.code)}.</p>
    <button class="btn wide" data-act="duelback">Return to the duel</button></div>`;
  return `${head}
    <p class="muted">${ready ? 'Create a room and send the code, or type the code you got.' : 'Choose your team first.'}</p>
    ${S.duelCode ? `<button class="btn wide" data-act="duelresume">Open your room ${esc(S.duelCode)}</button>`
      : `<button class="btn wide" data-act="duelcreate" ${ready ? '' : 'disabled'}>Create room</button>`}
    <div class="joinrow"><input type="text" id="duelCode" maxlength="5" placeholder="CODE" autocomplete="off" autocapitalize="characters" aria-label="Room code">
      <button class="btn alt" data-act="dueljoin" ${ready ? '' : 'disabled'}>Join</button></div></div>`;
}

let duelBusy = false;
async function duelCreate() {
  if (duelBusy || S.duel || !duelTeam().length) return;
  duelBusy = true;
  try {
    S.duelCode = await duelCall('duel_create', {p_name: S.name, p_team: duelTeam()});
    save(); render(); duelWait();
  } catch (error) { toast(duelError(error)); }
  finally { duelBusy = false; }
}
function duelWait() {
  const code = S.duelCode, run = ++battleRun;
  openModal(`<h2>Waiting for your friend…</h2><div>Send them this code:</div><div class="roomcode">${esc(code)}</div>
    <p class="muted">The room stays open for one hour. You can leave this screen and come back.</p>
    <div class="row center"><button class="btn" data-act="duelcopy">Copy code</button>
      <button class="btn alt" data-act="close">Back</button><button class="btn danger" data-act="duelcancel">Cancel room</button></div>`);
  let warned = false;
  const forget = message => { if (S.duelCode === code) { S.duelCode = ''; save(); } closeModal(); if (message) toast(message); };
  async function poll() {
    if (run !== battleRun || S.duelCode !== code) return;
    try {
      const duel = await duelCall('duel_get', {p_code: code});
      if (run !== battleRun) return;
      if (!duel) return forget('The room has expired');
      if (duel.guest_team) { S.duelCode = ''; return duelPlay(duel, 0); }
    } catch (error) { if (!warned) toast(duelError(error)); warned = true; }
    setTimeout(poll, 2000);
  }
  poll();
}
async function duelCancel() {
  const code = S.duelCode;
  S.duelCode = ''; save(); closeModal();
  try { await duelCall('duel_cancel', {p_code: code}); } catch (error) { toast(duelError(error)); }
}
async function duelJoin() {
  const code = ($('#duelCode')?.value || '').trim().toUpperCase();
  if (code.length !== 5) return toast('Type the 5-letter code');
  if (duelBusy || S.duel || !duelTeam().length) return;
  duelBusy = true;
  try { duelPlay(await duelCall('duel_join', {p_code: code, p_name: S.name, p_team: duelTeam()}), 1); }
  catch (error) { toast(duelError(error)); }
  finally { duelBusy = false; }
}
async function duelBack() {
  if (duelBusy || !S.duel) return;
  duelBusy = true;
  const {code, side} = S.duel;
  try {
    const duel = await duelCall('duel_get', {p_code: code});
    if (duel) duelPlay(duel, side);
    else { S.duel = null; save(); render(); toast('The room has expired'); }
  } catch (error) { toast(duelError(error)); }
  finally { duelBusy = false; }
}
const CLAIM_AFTER = 90; // seconds without a move before the duel can be claimed
// mySide: 0 = I created the room, 1 = I joined it
function duelPlay(duel, mySide) {
  if (!validTeam(duel.host_team) || !validTeam(duel.guest_team)) {
    S.duel = null; save(); closeModal(); return toast('Both players need the newest version of the game');
  }
  if (typeof duel.host_moves !== 'string') {
    save(); closeModal(); return toast('V Supabase spusť znovu soubor supabase-duels.sql v SQL Editoru.');
  }
  const code = duel.code, theirSide = 1 - mySide, run = ++battleRun;
  S.duel = {code, side: mySide}; save(); render();
  const rival = mySide ? duel.host_name : duel.guest_name;
  openBattle(`You vs ${esc(rival)}`);
  const state = duelState(duel);
  let latest = duel, sending = false, animating = false, over = false;
  const open = () => run === battleRun;
  const played = d => Math.min(d.host_moves.length, d.guest_moves.length);
  const moves = i => [moveFromCode(latest.host_moves[i]), moveFromCode(latest.guest_moves[i])];
  // rounds that happened before this screen was opened are replayed at once
  while (state.round < played(duel) && battleWinner(state) === null) playRound(state, moves(state.round));

  function finish(won, note) {
    if (over) return;
    over = true;
    if (S.duel?.code === code) { S.stats[won ? 'pvpWins' : 'pvpLosses']++; S.duel = null; save(); }
    sfx(won ? 'win' : 'lose');
    clearControls();
    $('#log').innerHTML = `<h2>${won ? '🏆 You won!' : '💀 You lost'}</h2>${note ? `${note}<br>` : ''}Friend duels: ${S.stats.pvpWins} won · ${S.stats.pvpLosses} lost`;
    $('#bbtn').innerHTML = '<button class="btn" data-act="close">Close</button>';
  }
  function controls() {
    if (over || animating) return;
    if (battleWinner(state) !== null) return finish(finalWinner(state) === mySide);
    if (latest.quit === 0 || latest.quit === 1) return finish(latest.quit === theirSide, latest.quit === theirSide ? 'Your friend left the duel.' : '');
    const mine = (mySide ? latest.guest_ready : latest.host_ready) > state.round;
    const theirs = (mySide ? latest.host_ready : latest.guest_ready) > state.round;
    drawTurn(state, mySide);
    drawControls(state, mySide, mine || sending);
    $('#intent').innerHTML = mine || sending ? `Move chosen. Waiting for ${esc(rival)}…` : theirs ? `${esc(rival)} is ready!` : 'Both choose at the same time.';
    const claim = mine && !theirs && latest.idle >= CLAIM_AFTER;
    $('#bbtn').innerHTML = `${claim ? '<button class="btn" data-act="duelclaim">Friend is gone · claim win</button>' : ''}
      <button class="btn alt" data-act="close">Leave</button><button class="btn danger" data-act="duelquit">Give up</button>`;
  }
  async function update(next) {
    if (!open() || over) return;
    if (!next) { if (S.duel?.code === code) { S.duel = null; save(); } closeModal(); return toast('The room has expired'); }
    // an answer that arrives late must not take the duel back
    if (played(next) >= played(latest)) latest = next;
    if (animating) return;
    animating = true;
    while (state.round < played(latest) && battleWinner(state) === null) {
      drawControls(state, mySide, true); $('#intent').innerHTML = '';
      if (!await showRound(playRound(state, moves(state.round)), mySide, rival, run)) return;
    }
    animating = false; drawBattle(snapshot(state), mySide, rival); controls();
  }
  battleMove = async move => {
    if (!open() || over || sending || animating || !canUse(state, mySide, move)) return;
    sending = true; controls();
    try {
      const next = await duelCall('duel_move', {p_code: code, p_round: state.round, p_move: codeFromMove(move)});
      sending = false; await update(next);
    } catch (error) { sending = false; toast(duelError(error)); controls(); }
  };
  async function poll() {
    if (!open() || over) return;
    if (!sending && !animating) {
      try { await update(await duelCall('duel_get', {p_code: code})); }
      catch (error) { /* try again on the next turn */ }
    }
    setTimeout(poll, 1500);
  }
  duelActions = {
    quit: async () => update(await duelCall('duel_quit', {p_code: code})),
    claim: async () => update(await duelCall('duel_claim', {p_code: code}))
  };
  drawBattle(snapshot(state), mySide, rival); controls(); poll();
}
let duelActions;
const duelAction = name => () => duelActions?.[name]().catch(error => toast(duelError(error)));

Object.assign(actions, {
  duelcreate: duelCreate, duelresume: duelWait, duelcancel: duelCancel, dueljoin: duelJoin,
  duelback: duelBack, duelquit: duelAction('quit'), duelclaim: duelAction('claim'),
  duelcopy() {
    navigator.clipboard?.writeText(S.duelCode).then(() => toast('Code copied'), () => toast('Write the code down: ' + S.duelCode));
  }
});
render();
