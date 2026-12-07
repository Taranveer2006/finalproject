// Blackjack UI - Which Room This Tab Is In (SCRUM-29)
// Each browser tab is its own player. The room code and player id are kept in
// sessionStorage so a refresh keeps you at your seat; if storage is blocked,
// they are kept in memory for as long as the page stays open.

const KEY = 'blackjack-room';
let inMemory = null;

// fired on window when this tab creates or joins a room
export const ROOM_JOINED = 'room:joined';
// fired on window with a message for the lobby, such as "That room has closed."
export const LOBBY_MESSAGE = 'lobby:message';

export function getSession() {
  try {
    const saved = window.sessionStorage.getItem(KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    // storage unavailable: fall back to memory
  }
  return inMemory;
}

export function setSession(session) {
  inMemory = session;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // memory copy is enough
  }
}

export function clearSession() {
  inMemory = null;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}

// call the room API in scripts/app.js; never throws, returns { ok, status, data }
export async function api(method, path, body) {
  try {
    const res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'Cannot reach the game server. Is npm start running?' } };
  }
}
