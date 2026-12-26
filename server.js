// Murmelkreis – Server. Handys verbinden sich per HTTPS (Pflicht für die Sensoren).
// Server -> Handy: Server-Sent Events, Handy -> Server: POST. Bewusst kein WebSocket,
// weil iOS-Safari wss:// mit selbst signiertem Zertifikat ablehnen kann.
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const selfsigned = require('selfsigned');
const QRCode = require('qrcode');

const PORT = Number(process.env.PORT) || 8443;
const COLORS = ['#ff5d5d', '#4da3ff', '#ffd23f', '#43d17a', '#c77dff', '#ff9f43', '#2ed9d9', '#ff7ac6', '#b8e04a', '#c49a7a',
  '#8f8cff', '#f4f1e6', '#1fae8c', '#e0559a', '#8fd3ff', '#d9b310'];
const MAX_PLAYERS = 16;
const RUN = crypto.randomBytes(6).toString('hex'); // ändert sich bei jedem Start, damit alte Seiten sich neu laden
const ADMIN_ONLY = new Set(['measure', 'tapmode', 'swap', 'start', 'stop', 'lobby', 'more', 'less', 'set', 'kick', 'pause', 'reset', 'makeadmin']);
const MEASURE_MS = 9000;   // danach wird auch ohne fehlende Handys ausgewertet
const GRACE_MS = 8000;     // so lange darf ein Handy kurz weg sein
const PICK_MS = 180000;    // … und so lange, während jemand ein Foto aussucht (iPhones trennen dabei)
const MIN_GAP = 20;        // Grad; engere Nachbarn gelten als unsicher (bei großen Runden weniger)

// ---------- Netzwerk & Zertifikat ----------
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const a of list)
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) {
        let score = 0;
        if (/wlan|wi-?fi|wireless/i.test(name)) score = 3;
        else if (/^(ethernet|lan|en|eth)/i.test(name)) score = 2;
        if (/vethernet|wsl|virtual|vmware|docker|nord|vpn|tailscale|zerotier/i.test(name)) score = -1;
        out.push({ name, ip: a.address, score });
      }
  return out.sort((a, b) => b.score - a.score);
}

function certificate(ips) {
  const dir = path.join(__dirname, 'cert');
  const key = path.join(dir, 'key.pem'), crt = path.join(dir, 'cert.pem'), meta = path.join(dir, 'ips.txt');
  const want = ips.join(',');
  const fresh = fs.existsSync(crt) && fs.existsSync(key) && fs.existsSync(meta) &&
    fs.readFileSync(meta, 'utf8') === want && Date.now() - fs.statSync(crt).mtimeMs < 300 * 864e5;
  if (!fresh) {
    fs.mkdirSync(dir, { recursive: true });
    const pems = selfsigned.generate([{ name: 'commonName', value: 'Murmelkreis' }], {
      days: 365, keySize: 2048, algorithm: 'sha256',
      extensions: [
        { name: 'extKeyUsage', serverAuth: true },
        { name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, ...ips.map(ip => ({ type: 7, ip }))] },
      ],
    });
    fs.writeFileSync(key, pems.private);
    fs.writeFileSync(crt, pems.cert);
    fs.writeFileSync(meta, want);
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
}

// ---------- Spielzustand ----------
const players = new Map();  // key (geheim) -> Spieler
let phase = 'lobby';        // lobby | measure | tap | check | play | over
let seats = [];             // [{pid, angle}] – der jeweils nächste Eintrag sitzt LINKS
let warnings = [];          // Hinweise zur Messung
let balls = new Map();      // id -> {id, color, owner, seq}
let wanted = 1, loser = null; // Murmeln pro Runde, wer sie fallen ließ
let why = 'drop', booms = [];  // Grund fürs Ende: drop | bomb; bei wem es geknallt hat
let potato = 8;                // Heiße Kartoffel: so viele Sekunden darf man sie halten
let bombId = 0, fuse = 0, fuseTotal = 1, beat = 0, bombSince = 0;
let paused = false;
let goals = [];             // [{pid, kind}] – wer gerade welchen Zielkreis hat
const settings = { speed: 1, goal: 1, power: 1, front: 0, circles: 0, lose: 0, mix: 0, bomb: 0, lives: 0, team: 0, targets: 0, minus: 0, goalTime: 0,
  multi: 1, bombTime: 35, potatoTime: 8, bombAdd: 3, bombReset: 0, win: 0 }; // je 0 | 1 | 2, 1 = normal; front: 0 = Wand vorne, 1 = offen;
// lose: 0 = Ende bei der ersten verlorenen Murmel, 1 = erst wenn alle weg sind
// circles: Kreise gleichzeitig, 0 = automatisch einer pro Murmel
const SETTING_MAX = { speed: 2, goal: 2, power: 2, front: 1, circles: 8, lose: 1, mix: 1, bomb: 2, lives: 5, team: 1, targets: 4, minus: 4, goalTime: 5, multi: 1, bombTime: 90, potatoTime: 30, bombAdd: 30, bombReset: 1, win: 1 };
const SETTING_MIN = { bombTime: 5, potatoTime: 3 };
// multi: eine Murmel darf mehrere Kreise sammeln, ohne abgegeben zu werden; bombTime: Bombe knallt spätestens nach s;
// potatoTime: Haltezeit der Kartoffel in s; bombAdd: Extra-Sekunden pro Kreis; bombReset: Kreis stellt den Zünder ganz zurück
// win: wer mit Leben gewinnt, 0 = wer übrig bleibt, 1 = wer die meisten Punkte hat (ohne Leben zählen immer die Punkte)
// Auswahlstufen: Minuspunkte pro Patzer und Sekunden, bis ein Kreis abläuft (0 = aus)
const MINUS = [0, 1, 2, 3, 5], GOAL_TIME = [0, 10, 15, 20, 30, 60];
let drops = [];             // pids in der Reihenfolge, in der Murmeln runterfielen
// Murmel-Mix: Sorten mit eigenem Verhalten (Physik im Client), eigenen Kreisen und Punkten
const KINDS = { s: { color: '#2ed9d9', points: 3 }, m: { color: '#ffd23f', points: 2 }, l: { color: '#ff7ac6', points: 1 } };
// Diese Regeln gelten immer für eine ganze Runde und werden beim Start übernommen:
// mix: Murmelsorten, bomb: 1 = tickende Bombe, 2 = heiße Kartoffel, lives: Leben (0 = aus), team: gemeinsame Punkte und Leben
let rules = { mix: 0, bomb: 0, lives: 0, team: 0, minus: 0, goalTime: 0, win: 0 };
let slow = [];              // pids, bei denen ein Kreis abgelaufen ist
let circle = [];            // alle Plätze der Runde; seats enthält nur, wer noch drin ist
let out = [], winners = [];
let team = { score: 0, lives: 0, record: 0, isRecord: false };
let passes = 0, nextPid = 1, nextBall = 1, measureId = 0, measureTimer = null;

// ---------- Einstellungen dauerhaft speichern ----------
const SETTINGS_FILE = process.env.SETTINGS_FILE || path.join(__dirname, 'einstellungen.json');
const DEFAULTS = { ...settings };
const records = {}; // Team-Rekord je Einstellung und Gruppengröße
const valid = (k, x) => Object.hasOwn(SETTING_MAX, k) && Number.isInteger(x) && x >= (SETTING_MIN[k] || 0) && x <= SETTING_MAX[k];
try {
  const saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  for (const [k, x] of Object.entries(saved.settings || {})) if (valid(k, x)) settings[k] = x;
  if (saved.records && typeof saved.records === 'object') Object.assign(records, saved.records);
  if (Number.isInteger(saved.wanted) && saved.wanted >= 1 && saved.wanted <= 8) wanted = saved.wanted;
} catch {} // noch keine oder kaputte Datei: Standard
function save() {
  try { fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ wanted, settings, records }, null, 2)); }
  catch (e) { console.error('Einstellungen konnten nicht gespeichert werden:', e.message); }
}

// Admin ist, wer zuerst da war. Geht er, übernimmt die Person, die am längsten dabei ist.
const admin = () => [...players.values()].find(p => p.admin);
function setAdmin(p) {
  for (const q of players.values()) q.admin = q === p;
  paused = false; // die Pause gehört zum offenen Menü des bisherigen Admins
}
function ensureAdmin() {
  const next = !admin() && [...players.values()].find(p => p.res);
  if (next) setAdmin(next);
}
const byPid = pid => [...players.values()].find(p => p.pid === pid);
const send = (p, msg) => { if (p && p.res) p.res.write(`data: ${JSON.stringify(msg)}\n\n`); };
const broadcast = msg => { for (const p of players.values()) send(p, msg); };
const stateMsg = () => ({
  t: 'state', phase, seats, warnings, passes, measureId, wanted, pics: picState(), loser, why, drops, booms, slow, bombId, paused, rules, team, out, winners, goals, settings, adminName: admin()?.name || '',
  players: [...players.values()].map(p => ({ pid: p.pid, name: p.name, color: p.color, score: p.score || 0, lives: p.lives || 0, admin: !!p.admin, online: !!p.res })),
});
const pushState = () => broadcast(stateMsg());

function giveBall(ball, pid, entry) {
  ball.owner = pid;
  ball.seq++;
  ball.charged = 0; // eingesammelte Kreise, zählen erst beim Weitergeben
  if (ball.id === bombId) {
    bombSince = Date.now();
    if (rules.bomb === 2) { potato = Math.max(Math.min(2.5, settings.potatoTime), potato * .94); fuse = fuseTotal = potato; beat = 0; } // jedes Mal kürzer
  }
  send(byPid(pid), { t: 'ball', id: ball.id, color: ball.color, img: ball.img, kind: ball.kind, seq: ball.seq, ...entry });
}
function dropBalls() {
  paused = false;
  balls.clear();
  goals = [];
  bombId = 0;
  broadcast({ t: 'clear' });
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const ballsOf = pid => [...balls.values()].filter(b => b.owner === pid).length;
// Zufällig unter den Leuten mit den wenigsten Murmeln
function luckySeat() {
  const least = Math.min(...seats.map(s => ballsOf(s.pid)));
  return pick(seats.filter(s => ballsOf(s.pid) === least)).pid;
}
// Kreise zufällig nachfüllen – möglichst bei Leuten ohne Murmel, damit sie danach rufen müssen
function syncGoals(notPid) {
  goals = goals.filter(g => seats.some(s => s.pid === g.pid));
  const want = settings.circles ? Math.min(phase === 'play' ? share(settings.circles) : settings.circles, seats.length)
    : seats.length ? Math.max(1, Math.min(balls.size, seats.length - 1)) : 0;
  const inPlay = [...new Set([...balls.values()].map(b => b.kind))];
  goals = goals.filter(g => inPlay.includes(g.kind)).slice(0, want); // Sorte ganz weg: Kreis auch
  while (goals.length < want && inPlay.length) {
    // Nur Sorten, die es gerade gibt, und die seltenste zuerst
    const number = k => goals.filter(g => g.kind === k).length, least = Math.min(...inPlay.map(number));
    const kind = pick(inPlay.filter(k => number(k) === least));
    const free = seats.map(s => s.pid).filter(p => !goals.some(g => g.pid === p));
    const other = free.filter(p => p !== notPid), empty = other.filter(p => !ballsOf(p));
    const lacks = other.filter(p => ![...balls.values()].some(b => b.owner === p && b.kind === kind));
    goals.push({ pid: pick([empty, lacks, other, free].find(a => a.length)), kind, left: rules.goalTime ? (Number(process.env.GOAL_SECONDS) || GOAL_TIME[rules.goalTime]) + (passes ? 0 : 3) : null });
  }
  broadcast({ t: 'goals', goals });
}
function addBall(kind = 'm') {
  if (!seats.length) return;
  const pid = luckySeat();
  const ball = { id: nextBall, kind, color: rules.mix ? KINDS[kind].color : COLORS[(nextBall + 1) % COLORS.length], owner: 0, seq: 0 };
  const pics = [...own.balls.keys()];
  if (pics.length) ball.img = deal('kugel', pics); // auch hier: alle gleich oft
  nextBall++;
  balls.set(ball.id, ball);
  giveBall(ball, pid, {});
}
function removePlayer(p) {
  players.delete(p.key);
  if (p.admin) paused = false; // sonst käme niemand mehr aus der Pause
  ensureAdmin();
  circle = circle.filter(s => s.pid !== p.pid);
  const i = seats.findIndex(s => s.pid === p.pid);
  if (i >= 0) {
    seats.splice(i, 1);
    if (seats.length) {
      for (const b of balls.values()) if (b.owner === p.pid) giveBall(b, luckySeat(), {});
      if (phase === 'play') { shrink(); syncGoals(); if (out.length && seats.length === 1) endRound(null); }
    }
  }
  if (!players.size || (!seats.length && (phase === 'play' || phase === 'check' || phase === 'over' || phase === 'tap'))) { dropBalls(); seats = []; phase = 'lobby'; }
  if (phase === 'measure') maybeFinishMeasure();
  if (phase === 'tap') maybeFinishTap();
  pushState();
}

function startMeasure() {
  dropBalls();
  phase = 'measure'; seats = []; warnings = []; measureId++;
  for (const p of players.values()) p.heading = undefined;
  clearTimeout(measureTimer);
  measureTimer = setTimeout(finishMeasure, MEASURE_MS);
}
function maybeFinishMeasure() {
  if ([...players.values()].every(p => p.heading !== undefined)) finishMeasure();
}
function finishMeasure() {
  if (phase !== 'measure') return;
  clearTimeout(measureTimer);
  const all = [...players.values()];
  const good = all.filter(p => p.heading != null).sort((a, b) => a.heading - b.heading);
  const bad = all.filter(p => p.heading == null);
  // Alle schauen zur Mitte: Wer links von mir sitzt, hat die nächstgrößere Himmelsrichtung.
  seats = good.map(p => ({ pid: p.pid, angle: p.heading }));
  warnings = [];
  const minGap = Math.min(MIN_GAP, 180 / good.length);
  if (good.length > 1) good.forEach((p, i) => {
    const q = good[(i + 1) % good.length];
    const gap = (q.heading - p.heading + 360) % 360;
    if (gap < minGap) warnings.push(`${p.name} und ${q.name} liegen nur ${Math.round(gap)}° auseinander – bitte prüfen.`);
  });
  for (const p of good) if (p.spread > 8) warnings.push(`Der Kompass von ${p.name} schwankt stark.`);
  for (const p of bad) {
    warnings.push(`${p.name} hat keinen Kompasswert – Platz bitte von Hand setzen.`);
    seats.push({ pid: p.pid, angle: 0 });
  }
  if (bad.length) evenAngles();
  phase = 'check';
  pushState();
}
const evenAngles = () => seats.forEach((s, i) => { s.angle = i * 360 / seats.length; });
function maybeFinishTap() {
  // Bleibt nur noch eine Person übrig, ist ihr Platz klar
  if (players.size > 1 && seats.length === players.size - 1)
    seats.push({ pid: [...players.values()].find(p => !seats.some(s => s.pid === p.pid)).pid, angle: 0 });
  if (seats.length && seats.length === players.size) { evenAngles(); phase = 'check'; }
}

// Eigene Bilder, GIFs und Sprüche liegen nur im Arbeitsspeicher: Endet das Spiel am PC, sind sie weg.
const TYPES = { '.gif': 'image/gif', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const own = { balls: new Map(), gifs: new Map(), lines: new Map() }; // Bilder: Name -> {key, data}, Sprüche: Text -> {key}; key = Handy, von dem es kommt
const MAX_PICS = 40, MAX_OWN = 5, PIC_BYTES = 300000;
const GIF_BYTES = 5e6, MAX_LINES = 60, MAX_OWN_LINES = 10, LINE_LENGTH = 80;
const ownCount = (map, p) => [...map.values()].filter(x => x.key === p.key).length;
const listOwn = (map, field) => [...map].map(([id, x]) => ({ [field]: id, pid: players.get(x.key)?.pid || 0 }));
const picState = () => listOwn(own.balls, 'name');
const extrasMsg = () => ({ t: 'extras', gifs: listOwn(own.gifs, 'name'), lines: listOwn(own.lines, 'text') });
function removeOwn(p, map, id) { // eigene Sachen, der Admin alle
  return map.has(id) && (p.admin || map.get(id).key === p.key) && map.delete(id);
}
function addLine(p, raw) {
  const text = String(raw ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, LINE_LENGTH);
  const no = !text ? 'Schreib erst einen Spruch.' : own.lines.has(text) ? 'Den Spruch gibt es schon.'
    : own.lines.size >= MAX_LINES ? `Es sind schon ${MAX_LINES} Sprüche da. Lösch erst einen.`
    : !p.admin && ownCount(own.lines, p) >= MAX_OWN_LINES ? `Du hast schon ${MAX_OWN_LINES} Sprüche. Lösch erst einen.` : '';
  if (no) return send(p, { t: 'lineinfo', text: no });
  own.lines.set(text, { key: p.key });
  send(p, { t: 'lineinfo', ok: true, text: 'Hinzugefügt ✓' });
  broadcast(extrasMsg());
}
// Dateityp am Inhalt erkennen, nicht am Namen
function imageType(d) {
  const at = (i, s) => d.length > 12 && d.toString('latin1', i, i + s.length) === s;
  return at(0, 'GIF87a') || at(0, 'GIF89a') ? '.gif' : at(0, 'RIFF') && at(8, 'WEBP') ? '.webp' : at(0, '\xff\xd8\xff') ? '.jpg' : null;
}
function savePic(p, data, gif) {
  const map = gif ? own.gifs : own.balls, type = imageType(data);
  if (map.size >= MAX_PICS) return [409, `Es sind schon ${MAX_PICS} Bilder da. Lösch erst eins.`];
  if (!p.admin && ownCount(map, p) >= MAX_OWN) return [409, `Du hast schon ${MAX_OWN} Bilder. Lösch erst eins.`];
  if (!type || (!gif && type !== '.jpg')) return [400, 'Das ist kein Bild.'];
  map.set(crypto.randomBytes(8).toString('hex') + type, { key: p.key, data });
  if (gif) broadcast(extrasMsg()); else pushState();
  return [204, ''];
}
// Wie ein gemischter Kartenstapel: Erst wenn alles einmal dran war, wird neu gemischt
const decks = {};
function deal(name, list) {
  const id = JSON.stringify(list), d = decks[name]?.id === id ? decks[name] : (decks[name] = { id, rest: [], last: null });
  if (!d.rest.length) {
    d.rest = [...list];
    for (let i = d.rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d.rest[i], d.rest[j]] = [d.rest[j], d.rest[i]]; }
    if (d.rest.length > 1 && d.rest.at(-1) === d.last) d.rest.unshift(d.rest.pop()); // nie zweimal direkt hintereinander
  }
  return (d.last = d.rest.pop());
}
function sendBoom(pid) {
  let texts = {};
  try { texts = JSON.parse(fs.readFileSync(path.join(__dirname, 'sprueche.json'), 'utf8')); }
  catch (e) { console.error('sprueche.json ist nicht lesbar:', e.message); }
  const lines = (key, fallback) => { const l = Array.isArray(texts[key]) ? texts[key].filter(x => typeof x === 'string' && x) : []; return l.length ? l : [fallback]; };
  send(byPid(pid), {
    t: 'boom', pic: deal('bild', ['explosion', 'affe', ...own.gifs.keys()]),
    line: deal('spruch', [...new Set([...lines('sprueche', 'Du hast alles ruiniert, du Loser!'), ...own.lines.keys()])]), end: deal('schluss', lines('affeZumSchluss', 'Schäm dich.')),
  });
}
// Fliegen Leute raus, werden Murmeln und Kreise im gleichen Verhältnis weniger (mindestens 1)
let startPlayers = 0, startBalls = 0;
const share = n => Math.max(1, Math.ceil(n * seats.length / Math.max(1, startPlayers)));
function shrink() {
  const extra = [...balls.keys()].filter(id => id !== bombId); // die Bombe bleibt im Spiel
  while (balls.size > share(startBalls) && extra.length) {
    const id = extra.splice(Math.floor(Math.random() * extra.length), 1)[0];
    balls.delete(id);
    broadcast({ t: 'remove', id });
  }
}
function endRound(pid, reason = 'drop') {
  if (!rules.team && circle.length > 1) {
    if (rules.lives && !rules.win) { if (seats.length === 1) winners = [seats[0].pid]; }
    else { // die meisten Punkte, auch wer schon raus ist; bei Gleichstand mehrere, haben alle gleich viel, niemand
      const score = s => byPid(s.pid)?.score || 0, top = Math.max(...circle.map(score));
      const best = circle.filter(s => score(s) === top);
      if (best.length < circle.length) winners = best.map(s => s.pid);
    }
  }
  if (rules.team) {
    // Neuere Regeln nur anhängen, wenn sie an sind – sonst gingen alte Rekorde verloren
    const { targets, minus, goalTime, multi, bombTime, potatoTime, bombAdd, bombReset, win, ...base } = settings;
    const extra = [targets && 't' + targets, minus && 'm' + minus, goalTime && 'g' + goalTime, !multi && 'x',
      rules.bomb && [bombTime, potatoTime, bombAdd, bombReset].join('/') !== '35/8/3/0' && 'b' + [bombTime, potatoTime, bombAdd, bombReset].join('/')].filter(Boolean);
    const k = [circle.length, wanted, ...Object.values(base), ...extra].join('-'), old = records[k] || 0;
    team.isRecord = team.score > old;
    if (team.isRecord) { records[k] = team.score; save(); }
    team.record = Math.max(old, team.score);
  }
  loser = pid; why = reason; phase = 'over';
  seats = circle.map(s => ({ ...s }));
  dropBalls(); pushState();
  if (pid) sendBoom(pid);
}
// Minuspunkte für einen Patzer
function fine(pid) {
  const p = byPid(pid), minus = MINUS[rules.minus];
  if (!minus || !p) return;
  p.score = (p.score || 0) - minus; team.score -= minus;
  broadcast({ t: 'score', pid, score: p.score, team: team.score });
}
// Zieht ein Leben ab, wirft notfalls raus. true = die Runde ist vorbei
function hurt(pid, reason, msg) {
  const p = byPid(pid);
  msg.hearts = rules.team ? --team.lives : p ? --p.lives : 0;
  if (rules.team && team.lives <= 0) { endRound(pid, reason); return true; }
  if (!rules.team && msg.hearts <= 0) {
    out.push(pid);
    seats = seats.filter(s => s.pid !== pid);
    if (seats.length < 2) { endRound(pid, reason); return true; }
    for (const o of balls.values()) if (o.owner === pid) giveBall(o, luckySeat(), {});
    shrink();
    sendBoom(pid);
  }
  return false;
}
// Niemand hat rechtzeitig eine Murmel zu diesem Kreis gebracht
function goalExpired(g) {
  goals = goals.filter(x => x !== g);
  slow.push(g.pid);
  fine(g.pid);
  const msg = { t: 'lost', pid: g.pid, why: 'circle', minus: MINUS[rules.minus] };
  if (!rules.lives) return endRound(g.pid, 'circle');
  if (hurt(g.pid, 'circle', msg)) return;
  syncGoals(g.pid); pushState(); broadcast(msg);
}
// Eine Murmel ist runtergefallen oder explodiert
function loseBall(b, reason) {
  const pid = b.owner, wasBomb = b.id === bombId, msg = { t: 'lost', pid, why: reason, minus: MINUS[rules.minus] };
  fine(pid);
  (reason === 'bomb' ? booms : drops).push(pid);
  balls.delete(b.id);
  broadcast({ t: 'remove', id: b.id });
  if (rules.lives) {
    if (hurt(pid, reason, msg)) return;
    if (balls.size < share(startBalls)) addBall(b.kind); // Ersatz kommt sofort
  } else if (!settings.lose || !balls.size) return endRound(pid, reason);
  msg.left = balls.size;
  if (wasBomb) armBomb(rules.lives ? 3 : 1);
  syncGoals();
  pushState();
  broadcast(msg);
}

// ---------- Tickende Bombe ----------
function armBomb(extra) {
  bombId = pick([...balls.keys()]);
  potato = settings.potatoTime;
  fuseTotal = rules.bomb === 2 ? potato : Number(process.env.BOMB_SECONDS) || settings.bombTime * (1 / 3 + Math.random() * 2 / 3); // keiner weiß, wie lange
  fuse = fuseTotal + extra; beat = 0; bombSince = Date.now();
  broadcast({ t: 'bomb', id: bombId });
}
let lastTick = Date.now();
setInterval(() => {
  const dt = (Date.now() - lastTick) / 1000; lastTick += dt * 1000; // echte Zeit, Timer sind ungenau
  if (phase !== 'play' || paused) return;
  for (const g of [...goals]) if (g.left !== null && (g.left -= dt) <= 0) { goalExpired(g); if (phase !== 'play') return; }
  const b = balls.get(bombId);
  if (!b) return;
  fuse -= dt; beat -= dt;
  // Wer sie gerade erst bekommen hat, darf noch kurz reagieren – aber nicht endlos
  if (fuse <= 0 && (Date.now() - bombSince > 1200 || fuse < -3)) {
    return loseBall(b, 'bomb');
  }
  if (beat <= 0) {
    const heat = Math.max(0, Math.min(1, 1 - fuse / fuseTotal));
    beat = (rules.bomb === 2 ? .6 : 1) * (1 - .85 * heat); // tickt immer schneller
    send(byPid(b.owner), { t: 'tick', heat, left: rules.bomb === 2 ? Math.max(0, fuse) : null });
  }
}, 50);

function handle(p, m) {
  if (ADMIN_ONLY.has(m.t) && !p.admin) return;
  switch (m.t) {
    case 'set':
      if (!valid(m.k, m.v)) return;
      settings[m.k] = m.v; save();
      if (m.k === 'circles' && phase === 'play') syncGoals();
      pushState();
      return;
    case 'makeadmin': {
      const q = byPid(m.pid);
      if (!q?.res || q === p) return;
      setAdmin(q);
      return pushState();
    }
    case 'reset':
      Object.assign(settings, DEFAULTS); wanted = 1; save();
      if (phase === 'play') syncGoals();
      return pushState();
    case 'extras': return send(p, extrasMsg());
    case 'addline': return addLine(p, m.text);
    case 'delline': if (removeOwn(p, own.lines, m.text)) broadcast(extrasMsg()); return;
    case 'delgif': if (removeOwn(p, own.gifs, m.name)) broadcast(extrasMsg()); return;
    case 'picking':
      p.picking = m.on === true;
      // Die Meldung kann auch erst ankommen, wenn die Verbindung schon weg ist
      if (p.picking && !p.res && phase !== 'play') { clearTimeout(p.timer); p.timer = setTimeout(() => removePlayer(p), PICK_MS); }
      return;
    case 'delpic': if (removeOwn(p, own.balls, m.name)) pushState(); return;
    case 'pause': paused = phase === 'play' && m.on === true; return pushState();
    case 'kick': {
      const q = byPid(m.pid);
      if (!q || q === p) return;
      clearTimeout(q.timer);
      send(q, { t: 'kicked' });
      const r = q.res; q.res = null; if (r) r.end();
      return removePlayer(q);
    }
    case 'measure': startMeasure(); return pushState();
    case 'heading':
      if (phase !== 'measure' || m.measureId !== measureId) return;
      p.heading = Number.isFinite(m.heading) ? ((m.heading % 360) + 360) % 360 : null;
      p.spread = Number(m.spread) || 0;
      return maybeFinishMeasure();
    case 'tapmode': dropBalls(); clearTimeout(measureTimer); phase = 'tap'; warnings = [];
      seats = [{ pid: p.pid, angle: 0 }]; // der Admin ist immer der Anfang
      maybeFinishTap(); return pushState();
    case 'tap':
      if (phase !== 'tap' || seats.some(s => s.pid === p.pid)) return;
      seats.push({ pid: p.pid, angle: 0 }); maybeFinishTap(); return pushState();
    case 'untap':
      if (phase === 'tap' && seats.length > 1 && seats.at(-1).pid === p.pid) { seats.pop(); pushState(); }
      return;
    case 'swap': {
      if (phase !== 'check') return;
      const a = seats.find(s => s.pid === m.a), b = seats.find(s => s.pid === m.b);
      if (a && b) { [a.pid, b.pid] = [b.pid, a.pid]; warnings = []; pushState(); }
      return;
    }
    case 'start':
      if (!['check', 'over', 'play'].includes(phase) || !seats.length) return;
      if (phase === 'check') circle = seats.map(s => ({ ...s }));
      else seats = circle.map(s => ({ ...s }));
      if (!seats.length) return;
      for (const q of players.values()) { // im Spiel gilt wieder die kurze Frist
        q.picking = false;
        if (!q.res) { clearTimeout(q.timer); q.timer = setTimeout(() => removePlayer(q), GRACE_MS); }
      }
      for (const k in rules) rules[k] = settings[k];
      phase = 'play'; passes = 0; loser = null; winners = []; drops = []; booms = []; slow = []; out = []; dropBalls();
      team = { score: 0, lives: rules.lives, record: 0, isRecord: false };
      for (const q of players.values()) { q.score = 0; q.lives = rules.lives; }
      pushState();
      if (rules.mix) {
        // mindestens eine von jeder Sorte, bei zwei Leuten nur zwei Murmeln
        const order = Object.keys(KINDS).sort(() => Math.random() - .5);
        for (let i = 0; i < Math.max(wanted, Math.min(3, seats.length)); i++) addBall(order[i % 3]);
      } else for (let i = 0; i < wanted; i++) addBall();
      startPlayers = seats.length; startBalls = balls.size;
      if (rules.bomb) armBomb(3);
      return syncGoals();
    case 'hit': {
      const b = balls.get(m.id);
      if (phase !== 'play' || !b || b.owner !== p.pid || b.seq !== m.seq || (b.charged && !settings.multi) || !goals.some(g => g.pid === p.pid && g.kind === b.kind)) return;
      b.charged++;
      if (b.id === bombId) { // Kreis verschafft Zeit
        if (settings.bombReset) {
          if (rules.bomb === 2) fuseTotal = potato = settings.potatoTime;
          fuse = Math.max(fuse, fuseTotal);
        } else fuse += settings.bombAdd;
        beat = 0;
      }
      goals = goals.filter(g => g.pid !== p.pid);
      return syncGoals(p.pid);
    }
    case 'stop': if (phase === 'play') endRound(null); return;
    case 'drop': {
      const b = balls.get(m.id);
      if (phase !== 'play' || !b || b.owner !== p.pid || b.seq !== m.seq) return;
      return loseBall(b, 'drop');
    }
    case 'lobby': dropBalls(); clearTimeout(measureTimer); phase = 'lobby'; seats = []; warnings = []; return pushState();
    case 'more': if (phase !== 'play' && wanted < 8) { wanted++; save(); pushState(); } return;
    case 'less': if (phase !== 'play' && wanted > 1) { wanted--; save(); pushState(); } return;
    case 'pass': {
      const b = balls.get(m.id);
      // seq macht wiederholte Sendungen (nach Netzfehler) unschädlich
      if (phase !== 'play' || !b || b.owner !== p.pid || b.seq !== m.seq) return;
      const i = seats.findIndex(s => s.pid === p.pid), n = seats.length;
      const to = i < 0 ? null
        : m.edge === 'left' ? seats[(i + 1) % n]
        : m.edge === 'right' ? seats[(i - 1 + n) % n]
        : m.edge === 'throw' ? seats.find(s => s.pid === m.to) : null;
      if (!to || to.pid === p.pid) return giveBall(b, p.pid, {});
      passes++;
      if (b.charged) {
        const plus = b.charged * (rules.mix ? KINDS[b.kind].points : 1);
        p.score = (p.score || 0) + plus; team.score += plus;
        broadcast({ t: 'score', pid: p.pid, score: p.score, team: team.score });
      }
      return giveBall(b, to.pid, { edge: m.edge, from: p.pid, pos: Number(m.pos) || 0, vx: Number(m.vx) || 0, vy: Number(m.vy) || 0 });
    }
  }
}

// ---------- HTTP ----------
const ips = lanAddresses();
if (!ips.length) { console.error('Kein Netzwerk gefunden. Bitte mit dem WLAN verbinden.'); process.exit(1); }
const url = `https://${process.env.HOST_IP || ips[0].ip}:${PORT}`;
const cleanKey = k => (typeof k === 'string' && /^[\w-]{8,64}$/.test(k) ? k : null);

const server = https.createServer(certificate(ips.map(i => i.ip).sort()), async (req, res) => {
  const u = new URL(req.url, 'https://x');
  if (req.method === 'GET' && u.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    const html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
    return res.end(html.replace('%RUN%', RUN));
  }
  if (req.method === 'GET' && /^\/(gifs|kugeln)\//.test(u.pathname)) {
    let name = '';
    try { name = decodeURIComponent(u.pathname.split('/')[2]); } catch {}
    const pic = (u.pathname.startsWith('/gifs/') ? own.gifs : own.balls).get(name);
    if (!pic) { res.writeHead(404); return res.end(); }
    // no-store: Auch die Handys heben die Bilder nicht auf
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    return res.end(pic.data);
  }
  if (req.method === 'GET' && u.pathname === '/affe.jpg') {
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=86400' });
    return fs.createReadStream(path.join(__dirname, 'public', 'affe.jpg')).pipe(res);
  }
  if (req.method === 'GET' && u.pathname === '/qr.svg') {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 2 });
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
    return res.end(svg);
  }
  if (req.method === 'GET' && u.pathname === '/events') {
    const key = cleanKey(u.searchParams.get('key'));
    if (!key) { res.writeHead(400); return res.end(); }
    if (u.searchParams.get('run') !== RUN) { // Seite von einem früheren Start
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      return res.end('data: {"t":"reload"}\n\n');
    }
    let p = players.get(key);
    if (!p && players.size >= MAX_PLAYERS) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      return res.end('data: {"t":"full"}\n\n');
    }
    if (!p) {
      const used = new Set([...players.values()].map(q => q.color));
      p = { key, pid: nextPid++, color: COLORS.find(c => !used.has(c)) || COLORS[nextPid % COLORS.length] };
      players.set(key, p);
    }
    p.name = (u.searchParams.get('name') || '').trim().slice(0, 14) || `Spieler ${p.pid}`;
    clearTimeout(p.timer);
    if (p.res) p.res.end();
    p.res = res;
    ensureAdmin();
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    send(p, { t: 'hello', pid: p.pid, url, balls: [...balls.values()].filter(b => b.owner === p.pid) });
    pushState();
    res.on('close', () => {
      if (p.res !== res) return;
      p.res = null;
      p.timer = setTimeout(() => removePlayer(p), p.picking && phase !== 'play' ? PICK_MS : GRACE_MS);
      pushState();
    });
    return;
  }
  if (req.method === 'POST' && (u.pathname === '/kugel' || u.pathname === '/gif')) {
    const gif = u.pathname === '/gif', parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > (gif ? GIF_BYTES : PIC_BYTES)) req.destroy(); else parts.push(d); });
    req.on('end', () => {
      const p = players.get(cleanKey(u.searchParams.get('key')));
      const [code, text] = p ? savePic(p, Buffer.concat(parts), gif) : [403, 'Bitte neu beitreten.'];
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text);
    });
    return;
  }
  if (req.method === 'POST' && u.pathname === '/send') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      let m; try { m = JSON.parse(body); } catch { m = null; }
      const p = m && players.get(cleanKey(m.key));
      if (p) handle(p, m);
      res.writeHead(p ? 204 : 400); res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
});
server.keepAliveTimeout = 120000;   // spart den TLS-Aufbau bei jeder Murmelübergabe
server.on('connection', s => s.setNoDelay(true));
setInterval(() => { for (const p of players.values()) if (p.res) p.res.write(':\n\n'); }, 5000);
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} ist belegt – läuft das Spiel schon?` : e);
  process.exit(1);
});
server.listen(PORT, '0.0.0.0', async () => {
  console.log(await QRCode.toString(url, { type: 'terminal', small: true }));
  console.log(`Murmelkreis läuft:  ${url}\nQR-Code mit den Handys scannen (gleiches WLAN).`);
  const rest = ips.filter(i => !url.includes(i.ip));
  if (rest.length) console.log('Falls das nicht klappt, andere Adressen: ' + rest.map(i => `${i.ip} (${i.name})`).join(', '));
  console.log('Wer zuerst beitritt, ist Admin und kann das im Spiel weitergeben.');
  console.log('Beenden mit Strg+C.');
});
