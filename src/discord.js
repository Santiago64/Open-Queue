'use strict';
// Discord Rich Presence: muestra en tu perfil de Discord que estás en Open Queue (sala, campeón, nick) y un botón
// para unirse a tu canal de voz. Habla con la app de Discord de tu PC por su canal local (IPC), sin bots ni internet.
// Usa por defecto la aplicación de Discord de Open Queue (su Application ID no es secreto). Como opción avanzada se puede
// poner el Application ID de una aplicación propia (https://discord.com/developers/applications).
const net = require('net');
const path = require('path');
const crypto = require('crypto');

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;
const DEFAULT_CLIENT_ID = '1576326196734468208';
// Nombre de la imagen subida en la aplicación de Discord de Open Queue (Rich Presence > Recursos de arte).
// Con una aplicación propia se usa "logo", como dice la ayuda.
const DEFAULT_ASSET = 'icono-open-queue';
const REPO_URL = 'https://github.com/Santiago64/Open-Queue';
const VOICE_RE = /^https:\/\/(discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[A-Za-z0-9-]{2,40}\/?$/;

function ipcPaths(i) {
  if (process.platform === 'win32') return [`\\\\?\\pipe\\discord-ipc-${i}`];
  const base = (process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || process.env.TEMP || '/tmp').replace(/\/$/, '');
  return [
    path.join(base, `discord-ipc-${i}`),
    path.join(base, 'app', 'com.discordapp.Discord', `discord-ipc-${i}`), // Flatpak
    path.join(base, 'snap.discord', `discord-ipc-${i}`), // Snap
  ];
}

function encode(op, obj) {
  const data = Buffer.from(JSON.stringify(obj), 'utf8');
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(data.length, 4);
  return Buffer.concat([head, data]);
}

class DiscordIpc {
  constructor(clientId, log) {
    this.clientId = String(clientId);
    this.sock = null;
    this.ready = false;
    this.buf = Buffer.alloc(0);
    this.log = log || (() => {});
    this.onReady = null;
    this.onClose = null;
    this.onEvent = null; // (evt, data) eventos que manda Discord (ACTIVITY_JOIN_REQUEST...)
    this.onError = null; // (cmd, message) un comando nuestro que Discord rechazó
    this._pending = new Map(); // nonce -> cmd
  }

  async connect() {
    const all = [];
    for (let i = 0; i < 10; i++) all.push(...ipcPaths(i));
    for (const p of all) {
      const sock = await new Promise((resolve) => {
        const s = net.createConnection(p);
        s.once('connect', () => resolve(s));
        s.once('error', () => resolve(null));
      });
      if (sock) { this._attach(sock); return true; }
    }
    return false;
  }

  _attach(sock) {
    this.sock = sock;
    sock.on('data', (d) => this._data(d));
    sock.on('error', () => {});
    sock.on('close', () => { const was = this.sock; this.sock = null; this.ready = false; if (was && this.onClose) this.onClose(); });
    sock.write(encode(OP_HANDSHAKE, { v: 1, client_id: this.clientId }));
  }

  _data(d) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 8) {
      const op = this.buf.readInt32LE(0);
      const len = this.buf.readInt32LE(4);
      if (this.buf.length < 8 + len) return;
      let msg = null;
      try { msg = JSON.parse(this.buf.slice(8, 8 + len).toString('utf8')); } catch (_) {}
      this.buf = this.buf.slice(8 + len);
      if (op === OP_CLOSE) { this.log('discord: cerrado', msg && msg.message); this.close(); return; }
      if (!msg) continue;
      const cmd = msg.nonce && this._pending.get(msg.nonce);
      if (msg.nonce) this._pending.delete(msg.nonce);
      if (msg.evt === 'READY') { this.ready = true; if (this.onReady) this.onReady(); }
      else if (msg.evt === 'ERROR') { this.log('discord: error', msg.data && msg.data.message); if (this.onError) this.onError(cmd || msg.cmd, (msg.data && msg.data.message) || ''); }
      else if (msg.cmd === 'DISPATCH' && msg.evt && this.onEvent) this.onEvent(msg.evt, msg.data || {});
    }
  }

  command(cmd, args, evt) {
    if (!this.sock || !this.ready) return false;
    const nonce = String(Date.now()) + Math.random().toString(16).slice(2);
    this._pending.set(nonce, cmd);
    if (this._pending.size > 50) this._pending.delete(this._pending.keys().next().value);
    const frame = { cmd, args: args || {}, nonce };
    if (evt) frame.evt = evt;
    this.sock.write(encode(OP_FRAME, frame));
    return true;
  }

  setActivity(activity) { return this.command('SET_ACTIVITY', { pid: process.pid, activity: activity || null }); }

  close() {
    const s = this.sock;
    this.sock = null; this.ready = false;
    if (s) { try { s.end(); s.destroy(); } catch (_) {} }
  }
}

const TXT = {
  es: { lobby: 'En sala', queue: 'Buscando partida', ready: 'Partida encontrada', cs: 'Eligiendo campeón', game: 'Jugando', post: 'Fin de partida', voice: '🎧 Unirse al voice', app: 'Open Queue', party: 'Sala' },
  en: { lobby: 'In lobby', queue: 'In queue', ready: 'Match found', cs: 'Champion select', game: 'Playing', post: 'Post game', voice: '🎧 Join the voice', app: 'Open Queue', party: 'Lobby' },
};

// Código que Discord le pasa a quien pide unirse. No es el id de la sala del cliente (ese no sale de tu PC).
function joinSecret(partyId) { return crypto.createHash('sha256').update('oq-join:' + String(partyId)).digest('hex').slice(0, 32); }

// Arma la actividad a partir del estado de la app. Devuelve null si no hay nada que mostrar.
// opts.noSecrets: Discord rechazó el "Pedir unirse" (se vuelve a los botones).
function buildActivity(engine, cfg, opts) {
  const s = engine.s || {};
  const tx = TXT[cfg.lang] || TXT.es;
  const phases = { Lobby: 'lobby', Matchmaking: 'queue', ReadyCheck: 'ready', ChampSelect: 'cs', InProgress: 'game', GameStart: 'game', Reconnect: 'game', WaitingForStats: 'post', PreEndOfGame: 'post', EndOfGame: 'post' };
  const ph = phases[s.phase];
  if (!s.connected || !ph) return null;
  const queueId = (s.champSelect && s.champSelect.queueId) || (s.lobby && s.lobby.queueId) || engine._csQueue || null;
  const queue = queueId ? engine.queueName(queueId) : '';
  const me = s.champSelect && (s.champSelect.myTeam || []).find((p) => p.isMe);
  const champ = Number((me && (me.championId || me.intent)) || engine._gameChamp || 0) || 0;
  const champName = champ ? engine.champName(champ) : '';
  const act = { details: [tx[ph], ph === 'game' && champName ? champName : '', queue].filter(Boolean).join(' · ').slice(0, 128) };
  const nick = cfg.showNick !== false ? (engine._myName || '') : '';
  const members = (s.lobby && s.lobby.members) || 1;
  act.state = (nick ? `${nick}` : tx.app).slice(0, 128);
  if (['lobby', 'queue', 'ready'].includes(ph) && engine._partyId) act.party = { id: String(engine._partyId).slice(0, 64), size: [Math.max(1, members), 5] };
  const logo = cfg.clientId && String(cfg.clientId) !== DEFAULT_CLIENT_ID ? 'logo' : DEFAULT_ASSET;
  act.assets = champ
    ? { large_image: `https://cdn.communitydragon.org/latest/champion/${champ}/square`, large_text: champName || 'League of Legends', small_image: logo, small_text: 'Open Queue' }
    : { large_image: logo, large_text: 'Open Queue' };
  if (engine._phaseSince) act.timestamps = { start: engine._phaseSince };
  const buttons = [];
  if (cfg.voiceLink && VOICE_RE.test(cfg.voiceLink)) buttons.push({ label: tx.voice, url: cfg.voiceLink });
  buttons.push({ label: tx.app, url: REPO_URL });
  // "Pedir unirse" de Discord: solo en la sala y si queda lugar. Discord no deja mandar botones y unirse a la vez,
  // así que mientras se ofrece unirse no van los botones (en la cola, champ select y partida vuelven).
  const canJoin = (cfg.join || 'ask') !== 'off' && ph === 'lobby' && engine._partyId && members < 5 && !(opts && opts.noSecrets);
  if (canJoin) act.secrets = { join: joinSecret(engine._partyId) };
  else act.buttons = buttons.slice(0, 2);
  act.instance = false;
  return act;
}

// Mantiene la presencia al día con poca frecuencia (Discord limita los cambios) y se reconecta si Discord se abre después.
class Presence {
  constructor(engine, store, opts) {
    this.engine = engine;
    this.store = store;
    this.opts = opts || {};
    this.ipc = null;
    this.status = 'off'; // off | noId | connecting | noDiscord | on
    this._last = '';
    this._timer = null;
    this._retry = null;
    this._lastSent = 0;
    this._noSecrets = false;
    engine.on('state', () => this.schedule());
    // El dueño de la sala respondió una solicitud de "Pedir unirse": se le avisa a Discord.
    engine.on('discordRespond', (r) => { if (this.ipc && r && r.userId) this.ipc.command(r.accept ? 'SEND_ACTIVITY_JOIN_INVITE' : 'CLOSE_ACTIVITY_REQUEST', { user_id: String(r.userId) }); });
    this.apply();
  }

  cfg() { return (this.store.settings && this.store.settings.discord) || {}; }

  // El ID propio (si lo pusiste) manda; si está vacío se usa el de Open Queue.
  clientId() { const c = this.cfg(); return String(c.clientId || this.opts.clientId || process.env.OQ_DISCORD_CLIENT_ID || DEFAULT_CLIENT_ID).trim(); }

  // Se llama al cambiar los ajustes.
  apply() {
    const c = this.cfg();
    const id = this.clientId();
    if (!c.rpc) return this._stop('off');
    if (!/^\d{15,22}$/.test(id)) return this._stop('noId');
    if (this.ipc && this.ipc.clientId === id) { this._last = ''; this.schedule(); return; }
    this._stop('connecting');
    this._connect();
  }

  async _connect() {
    clearTimeout(this._retry);
    const id = this.clientId();
    const ipc = new DiscordIpc(id);
    this.ipc = ipc;
    this.status = 'connecting'; this._emit();
    this._noSecrets = false;
    ipc.onReady = () => {
      if (this.ipc !== ipc) return;
      this.status = 'on'; this._last = ''; this._emit(); this.schedule(true);
      ipc.command('SUBSCRIBE', {}, 'ACTIVITY_JOIN_REQUEST');
    };
    ipc.onEvent = (evt, data) => {
      if (this.ipc !== ipc || evt !== 'ACTIVITY_JOIN_REQUEST' || !data.user || !data.user.id) return;
      if ((this.cfg().join || 'ask') === 'off') { ipc.command('CLOSE_ACTIVITY_REQUEST', { user_id: String(data.user.id) }); return; }
      if (this.engine.discordJoinRequest) this.engine.discordJoinRequest(data.user);
    };
    // Si Discord no acepta el "Pedir unirse" (por ejemplo, la aplicación no lo tiene habilitado), se vuelve a los botones.
    ipc.onError = (cmd) => {
      if (this.ipc !== ipc || cmd !== 'SET_ACTIVITY' || !this._sentSecrets || this._noSecrets) return;
      this._noSecrets = true; this.engine.s.discordJoinOk = false; this._last = ''; this._emit(); this.schedule(true);
    };
    ipc.onClose = () => { if (this.ipc !== ipc) return; this.status = 'noDiscord'; this._emit(); this._retry = setTimeout(() => this.cfg().rpc && this._connect(), 20000); };
    const ok = await ipc.connect();
    if (this.ipc !== ipc) { ipc.close(); return; }
    if (!ok) { this.status = 'noDiscord'; this._emit(); this._retry = setTimeout(() => this.cfg().rpc && this._connect(), 20000); }
  }

  _stop(status) {
    clearTimeout(this._retry); clearTimeout(this._timer);
    if (this.ipc) { try { this.ipc.setActivity(null); } catch (_) {} this.ipc.close(); }
    this.ipc = null; this._last = '';
    this.status = status; this._emit();
  }

  _emit() { this.engine.s.discordStatus = this.status; if (this.engine._emitState) this.engine._emitState(); }

  // Discord acepta pocos cambios seguidos: como mucho uno cada 5 segundos.
  schedule(now) {
    if (!this.ipc || !this.ipc.ready) return;
    clearTimeout(this._timer);
    const wait = now ? 0 : Math.max(0, 5000 - (Date.now() - this._lastSent));
    this._timer = setTimeout(() => this._send(), Math.max(wait, now ? 0 : 300));
  }

  _send() {
    if (!this.ipc || !this.ipc.ready) return;
    const act = buildActivity(this.engine, this.cfg(), { noSecrets: this._noSecrets });
    const key = JSON.stringify(act && Object.assign({}, act, { timestamps: undefined })) + (act && act.timestamps ? act.timestamps.start : '');
    if (key === this._last) return;
    this._last = key;
    this._lastSent = Date.now();
    this._sentSecrets = !!(act && act.secrets);
    this.ipc.setActivity(act);
  }

  stop() { this._stop('off'); }
}

module.exports = { Presence, DiscordIpc, buildActivity, joinSecret, VOICE_RE, ipcPaths, DEFAULT_CLIENT_ID, DEFAULT_ASSET };
