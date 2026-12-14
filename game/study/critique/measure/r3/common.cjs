// shared helpers for the round-3 logic critic repros: node <file>.cjs (from anywhere)
const path = require('path');
const LIVE = path.join(__dirname, '..', '..', '..', '..', 'live');
const SIM = require(path.join(LIVE, 'sim.js'));
const run = (S, n, inp) => { for (let i = 0; i < n; i++) SIM.step(S, typeof inp === 'function' ? inp(i, S) : (inp || {})); return S; };
const sec = (S, s, inp) => run(S, Math.round(s * 120), inp);
const go = (id, S) => { S = S || SIM.spawn(0); if (S.clearT < 0) S.clearT = 0; S.travel = { to: id, t0: S.t }; return run(S, 360); };
const clearFarm = () => { const S = SIM.spawn(0); S.z.forEach((z) => { z.deadT = 0.001; }); run(S, 2); S.talk = []; S.intro = 99; S.z.forEach((z) => { z.deadT = 0.001; }); return S; };
const rich = (S) => { for (const k in S.store) S.store[k] = 99; return S; };
const F = SIM.LOCS.farm;
const r = (v) => Math.round(v);
// a save → load round trip like index.html (persist / loadSave)
const reload = (S) => Object.assign(SIM.create(S.loc), JSON.parse(JSON.stringify(Object.assign({}, S, { ev: [], b: [], edit: null, dev: 0 }))), { ev: [], b: [], edit: null });
module.exports = { SIM, run, sec, go, clearFarm, rich, F, r, reload, LIVE };
