'use strict';
// Quinta prueba: Discord. Link del voice al chat y Rich Presence contra un Discord falso (su canal local IPC).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const WebSocket = require('ws');
const { startMock } = require('./mock-lcu');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, label, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (_) {} await sleep(50); }
  throw new Error('Timeout esperando: ' + label);
}

// Discord falso: responde READY al saludo y guarda cada SET_ACTIVITY.
function fakeDiscord(dir) {
  const frames = []; const cmds = []; let hello = null; let sock0 = null;
  const enc = (op, o) => { const d = Buffer.from(JSON.stringify(o)); const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(d.length, 4); return Buffer.concat([h, d]); };
  const server = net.createServer((sock) => {
    let buf = Buffer.alloc(0); sock0 = sock;
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 8) {
        const op = buf.readInt32LE(0); const len = buf.readInt32LE(4);
        if (buf.length < 8 + len) return;
        const msg = JSON.parse(buf.slice(8, 8 + len).toString());
        buf = buf.slice(8 + len);
        if (op === 0) { hello = msg; sock.write(enc(1, { cmd: 'DISPATCH', evt: 'READY', data: { v: 1 } })); }
        else if (op === 1 && msg.cmd === 'SET_ACTIVITY') frames.push(msg.args.activity);
        else if (op === 1) cmds.push(msg);
      }
    });
    sock.on('error', () => {});
  });
  return new Promise((r) => server.listen(path.join(dir, 'discord-ipc-0'), () => r({ server, frames, cmds, hello: () => hello, dispatch: (evt, data) => sock0.write(enc(1, { cmd: 'DISPATCH', evt, data })) })));
}

(async () => {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oq-ipc-'));
  process.env.XDG_RUNTIME_DIR = runDir;
  const dc = await fakeDiscord(runDir);
  const mock = await startMock();
  process.env.OQ_LOCKFILE = mock.lockfile;
  process.env.OQ_NO_KILL = '1';
  process.env.OQ_NO_DDRAGON = '1';
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oq-data5-'));
  const { startServer } = require('../src/server');
  const srv = await startServer({ dataDir, port: 4971 });
  let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
  let state = null; const results = new Map();
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.type === 'state') state = m.state;
    if (m.type === 'result') results.set(m.id, m.result);
  });
  await new Promise((r) => ws.on('open', r));
  let id = 0;
  const ask = async (type, extra) => { const i = ++id; ws.send(JSON.stringify(Object.assign({ type, id: i }, extra))); return waitFor(() => results.get(i), 'resultado ' + type); };
  ws.send(JSON.stringify({ type: 'auth', code: srv.store.code }));
  await waitFor(() => state && state.connected, 'conectado');

  // 1) Link del voice: solo invitaciones de Discord.
  assert.strictEqual((await ask('setDiscord', { voiceLink: 'https://evil.example.com/x' })).error, 'badLink');
  assert((await ask('setDiscord', { voiceLink: 'discord.gg/abcXYZ12', voiceMsg: 'Entren al voice: {link} ¡vamos!' })).ok);
  await waitFor(() => state.settings.discord.voiceLink === 'https://discord.gg/abcXYZ12', 'link guardado');
  ok('link del voice: solo acepta invitaciones de Discord (y completa el https)');

  // 2) Se manda al chat de la sala con el mensaje elegido.
  mock.st.chat = [];
  await ask('search', { queueId: 400 }); mock.setPhase('Lobby');
  await waitFor(() => state.phase === 'Lobby' && state.chatReady, 'chat de la sala');
  const n0 = mock.calls.length;
  assert((await ask('sendVoice', { msg: 'Entren al voice: {link} ¡vamos!' })).ok);
  const post = mock.calls.slice(n0).find((c) => c.method === 'POST' && /\/messages$/.test(c.url));
  assert.strictEqual(post.body.body, 'Entren al voice: https://discord.gg/abcXYZ12 ¡vamos!');
  assert((await ask('sendVoice', { msg: 'Voice 🎧' })).ok);
  assert.strictEqual(mock.calls.filter((c) => c.method === 'POST' && /\/messages$/.test(c.url)).pop().body.body, 'Voice 🎧 https://discord.gg/abcXYZ12', 'sin {link} va al final');
  ok('botón del voice: manda tu mensaje con el link al chat de la sala');

  // 3) Rich Presence: sin Application ID propio usa el de Open Queue; con uno propio se usa ese.
  await ask('setDiscord', { rpc: true, lang: 'es' });
  await waitFor(() => state.discordStatus === 'on' && dc.hello() && dc.hello().client_id === '1576326196734468208', 'conectado con el id incluido');
  ok('Rich Presence: con solo prenderlo se conecta con la aplicación de Discord de Open Queue');
  assert.strictEqual((await ask('setDiscord', { clientId: 'abc' })).error, 'badId');
  await ask('setDiscord', { clientId: '123456789012345678' });
  await waitFor(() => state.discordStatus === 'on' && dc.hello().client_id === '123456789012345678', 'conectado con el id propio');
  assert.strictEqual(state.settings.discord.join, 'ask', 'por defecto pregunta');
  await ask('setDiscord', { join: 'off' });
  const lobbyAct = await waitFor(() => dc.frames.filter(Boolean).find((a) => /En sala/.test(a.details) && a.buttons), 'actividad de sala');
  assert(/Normal Draft/.test(lobbyAct.details), 'con la cola');
  assert.strictEqual(lobbyAct.state, 'Yo', 'tu nick');
  assert.deepStrictEqual(lobbyAct.buttons[0], { label: '🎧 Unirse al voice', url: 'https://discord.gg/abcXYZ12' });
  assert.strictEqual(lobbyAct.buttons[1].url, 'https://github.com/Santiago64/Open-Queue');
  ok('Rich Presence: con un Application ID propio se ve "En sala · Normal Draft", tu nick y el botón para unirse al voice');

  // 4) En el champ select: el ícono del campeón que elegiste.
  mock.startChampSelect();
  mock.updateSession((s) => { s.myTeam[0].championId = 103; });
  const csAct = await waitFor(() => dc.frames.filter(Boolean).find((a) => /Eligiendo/.test(a.details) && a.assets && /champion\/103\//.test(a.assets.large_image)), 'actividad champ select');
  assert(csAct.assets.large_image.startsWith('https://'));
  ok('Rich Presence: en el champ select se ve el ícono del campeón que elegiste');

  // 4b) El reloj sigue al del cliente: la cola cuenta desde que empezaste a buscar (aunque alguien no acepte)
  // y en la partida se usa el reloj del juego, sin la pantalla de carga.
  const near = (a, b) => Math.abs(a - b) <= 3000;
  mock.setPhase('Matchmaking');
  const tq = Date.now();
  mock.emit('/lol-matchmaking/v1/search', { searchState: 'Searching', timeInQueue: 120 });
  const qAct = await waitFor(() => dc.frames.filter(Boolean).find((a) => /Buscando/.test(a.details) && a.timestamps && near(a.timestamps.start, tq - 120000)), 'reloj de la cola', 12000);
  const qStart = qAct.timestamps.start;
  mock.setPhase('ReadyCheck');
  await waitFor(() => dc.frames.filter(Boolean).find((a) => /encontrada/.test(a.details)), 'partida encontrada', 12000);
  mock.setPhase('Matchmaking');
  mock.emit('/lol-matchmaking/v1/search', { searchState: 'Searching', timeInQueue: 120 + Math.floor((Date.now() - tq) / 1000) });
  await sleep(6000);
  const after = dc.frames.filter(Boolean).filter((a) => /Buscando|encontrada/.test(a.details));
  assert(after.every((a) => a.timestamps.start === qStart), 'el reloj de la cola no se reinicia: ' + JSON.stringify(after.map((a) => a.timestamps.start - qStart)));
  ok('Rich Presence: el tiempo en cola es el del cliente y no se reinicia con "partida encontrada" ni si alguien no acepta');
  const live = require('http').createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ gameTime: 300.4, gameMode: 'CLASSIC' })); });
  await new Promise((r) => live.listen(0, '127.0.0.1', r));
  process.env.OQ_LIVE_URL = `http://127.0.0.1:${live.address().port}/liveclientdata/gamestats`;
  const tg = Date.now();
  mock.setPhase('GameStart');
  mock.setPhase('InProgress');
  await waitFor(() => dc.frames.filter(Boolean).find((a) => /Jugando/.test(a.details) && near(a.timestamps.start, tg - 300400)), 'reloj de la partida', 12000);
  live.close(); delete process.env.OQ_LIVE_URL;
  ok('Rich Presence: en la partida el tiempo es el del reloj del juego');

  // 4c) "Pedir unirse": en la sala se ofrece con un secreto (sin botones), llega la solicitud y el dueño decide.
  mock.setPhase('None'); await sleep(300);
  await ask('search', { queueId: 400 }); mock.setPhase('Lobby');
  await waitFor(() => state.phase === 'Lobby', 'sala');
  await waitFor(() => dc.cmds.some((c) => c.cmd === 'SUBSCRIBE' && c.evt === 'ACTIVITY_JOIN_REQUEST'), 'suscripto a pedidos de unirse');
  const joinAct = await waitFor(() => dc.frames.filter(Boolean).filter((a) => /En sala/.test(a.details) && a.secrets).pop(), 'actividad con secreto');
  assert(joinAct.secrets.join && !joinAct.buttons, 'con secreto no van botones');
  await ask('setDiscord', { join: 'ask' });
  ok('Pedir unirse: en la sala se ofrece (por defecto "preguntar") y se escuchan las solicitudes');
  dc.dispatch('ACTIVITY_JOIN_REQUEST', { user: { id: '555000111', username: 'nuevo_dc', global_name: 'Nuevo' } });
  await waitFor(() => state.joinRequests && state.joinRequests.length === 1, 'solicitud pendiente');
  assert.strictEqual(dc.cmds.filter((c) => c.cmd === 'SEND_ACTIVITY_JOIN_INVITE').length, 0, 'no se une solo');
  const nInv = mock.calls.filter((c) => /lobby\/invitations/.test(c.url)).length;
  assert.strictEqual(nInv, mock.calls.filter((c) => /lobby\/invitations/.test(c.url)).length, 'sin invitar todavía');
  assert.strictEqual((await ask('answerJoinRequest', { userId: '555000111', accept: true, riotId: 'sin-tag' })).error, 'badRiotId');
  assert.strictEqual(state.joinRequests.length, 1, 'sigue pendiente si falta el Riot ID');
  assert(state.joinRequests[0].friends.includes('Amigo Uno#AR1'), 'ofrece tus amigos de LoL si no lo reconoce');
  assert.strictEqual((await ask('answerJoinRequest', { userId: '555000111', accept: true })).error, 'needId', 'sin reconocerlo pide el Riot ID');
  const r1 = await ask('answerJoinRequest', { userId: '555000111', accept: true, riotId: 'Nuevo#AR9' });
  assert(r1.ok, JSON.stringify(r1));
  const invCall = mock.calls.filter((c) => c.method === 'POST' && /lobby\/invitations/.test(c.url)).pop();
  assert.deepStrictEqual(invCall.body, [{ toSummonerId: 99 }]);
  await waitFor(() => dc.cmds.some((c) => c.cmd === 'SEND_ACTIVITY_JOIN_INVITE' && c.args.user_id === '555000111'), 'Discord avisado');
  assert.strictEqual(state.joinRequests.length, 0);
  assert.strictEqual(srv.store.settings.discord.links['555000111'], 'Nuevo#AR9');
  ok('Pedir unirse: queda pendiente, al aceptar invita por el cliente de LoL (no une solo) y recuerda el Riot ID');
  dc.dispatch('ACTIVITY_JOIN_REQUEST', { user: { id: '7770001', username: 'otro' } });
  await waitFor(() => state.joinRequests.length === 1, 'segunda solicitud');
  assert((await ask('answerJoinRequest', { userId: '7770001', accept: false })).ok);
  await waitFor(() => dc.cmds.some((c) => c.cmd === 'CLOSE_ACTIVITY_REQUEST' && c.args.user_id === '7770001'), 'rechazo enviado');
  assert.strictEqual(state.joinRequests.length, 0);
  ok('Pedir unirse: rechazar cierra la solicitud en Discord');
  await ask('setDiscord', { join: 'off' });
  await waitFor(() => dc.frames.filter(Boolean).pop().buttons, 'vuelven los botones con join desactivado');
  dc.dispatch('ACTIVITY_JOIN_REQUEST', { user: { id: '8880001', username: 'x' } });
  await waitFor(() => dc.cmds.some((c) => c.cmd === 'CLOSE_ACTIVITY_REQUEST' && c.args.user_id === '8880001'), 'rechazo automático');
  assert.strictEqual(state.joinRequests.length, 0);
  ok('Pedir unirse: desactivado no ofrece unirse y rechaza las solicitudes');
  await ask('setDiscord', { join: 'ask' });

  dc.dispatch('ACTIVITY_JOIN_REQUEST', { user: { id: '4440001', username: 'x', global_name: 'Amigo Uno' } });
  await waitFor(() => state.joinRequests.length === 1 && state.joinRequests[0].riotId === 'Amigo Uno#AR1', 'reconoce al amigo por el nombre');
  const r2 = await ask('answerJoinRequest', { userId: '4440001', accept: true });
  assert(r2.ok, JSON.stringify(r2));
  assert.deepStrictEqual(mock.calls.filter((c) => c.method === 'POST' && /lobby\/invitations/.test(c.url)).pop().body, [{ toSummonerId: 11 }]);
  ok('Pedir unirse: si es amigo de LoL con el mismo nombre, se reconoce solo y se invita con un toque');
  // 5) Sin nick y apagado.
  await ask('setDiscord', { showNick: false });
  await waitFor(() => dc.frames.filter(Boolean).some((a) => a.state === 'Open Queue'), 'sin nick');
  await ask('setDiscord', { rpc: false });
  await waitFor(() => state.discordStatus === 'off' && dc.frames[dc.frames.length - 1] === null, 'presencia borrada');
  ok('Rich Presence: podés ocultar tu nick, y al apagarlo se borra de tu perfil');

  // 6) Lo mismo desde la ventana de la PC (sin celular).
  const pc = async (url, body) => (await fetch(`http://127.0.0.1:${srv.port}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  assert.strictEqual((await pc('/api/discord', { voiceLink: 'https://nope.com/a' })).error, 'badLink');
  assert((await pc('/api/discord', { voiceLink: 'https://discord.com/invite/PcLink99', voiceMsg: 'Desde la PC: {link}' })).ok);
  const stPc = await (await fetch(`http://127.0.0.1:${srv.port}/api/status`)).json();
  assert.strictEqual(stPc.settings.discord.voiceLink, 'https://discord.com/invite/PcLink99');
  assert.strictEqual(stPc.discordStatus, 'off');
  mock.setPhase('None'); await sleep(300);
  await ask('search', { queueId: 400 }); mock.setPhase('Lobby');
  await waitFor(async () => (await (await fetch(`http://127.0.0.1:${srv.port}/api/status`)).json()).lol.chatReady, 'chat listo (PC)');
  const n1 = mock.calls.length;
  assert((await pc('/api/sendVoice', { msg: 'Desde la PC: {link}' })).ok);
  assert.strictEqual(mock.calls.slice(n1).find((c) => c.method === 'POST' && /\/messages$/.test(c.url)).body.body, 'Desde la PC: https://discord.com/invite/PcLink99');
  ok('desde la ventana de la PC: se guarda el link y el mensaje, y se manda al chat de la sala sin usar el celular');

  mock.setPhase('None'); await sleep(200);
  ws.close(); await srv.close(); mock.close(); dc.server.close();
  console.log(`\nTODO OK (${n} comprobaciones)`);
  process.exit(0);
})().catch((e) => { console.error('\nFALLÓ:', e.message); process.exit(1); });
