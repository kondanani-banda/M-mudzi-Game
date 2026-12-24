// Direct device-to-device connection (WebRTC). The free PeerJS broker only
// introduces the two players; village data then travels between them.
import { Peer } from 'peerjs';

const PREFIX = 'mmudzi-village-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((n) => ALPHABET[n % ALPHABET.length]).join('');

const ERRORS = {
  'peer-unavailable': 'No village is waiting with that code',
  network: 'Cannot reach the meeting server. Check your internet',
  'server-error': 'The meeting server is unavailable. Try again later',
  'browser-incompatible': 'This device cannot make direct connections',
  webrtc: 'The two networks would not connect. Try another network',
};

export function connect({ code, onCode, onOpen, onData, onClose, onError }) {
  const host = !code;
  const room = host ? newCode() : code.trim().toUpperCase();
  // window.__peerOptions lets tests use a local meeting server.
  const options = window.__peerOptions || {};
  const peer = host ? new Peer(PREFIX + room, options) : new Peer(options);
  let link = null;
  let closed = false;

  const stop = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    peer.destroy();
  };
  const fail = (message) => { if (!closed) { stop(); onError(message); } };
  let timer = setTimeout(() => fail('Could not connect in time. Check the code and your internet'), host ? 20000 : 30000);

  const attach = (conn) => {
    link = conn;
    conn.on('open', () => { clearTimeout(timer); onOpen(); });
    conn.on('data', (data) => { if (link === conn) onData(data); });
    conn.on('close', () => { if (!closed) { stop(); onClose(); } });
    conn.on('error', () => fail(ERRORS.webrtc));
  };

  peer.on('open', () => {
    if (host) {
      clearTimeout(timer);
      onCode(room);
    } else {
      attach(peer.connect(PREFIX + room, { serialization: 'json', reliable: true }));
    }
  });
  // A room takes one visitor.
  peer.on('connection', (conn) => { if (link) conn.close(); else attach(conn); });
  peer.on('error', (err) => fail(ERRORS[err.type] || 'Connection problem'));

  return {
    send: (data) => { if (link?.open) link.send(data); },
    close: stop,
  };
}
