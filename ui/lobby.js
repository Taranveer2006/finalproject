// Blackjack UI - Create or Join a Room (SCRUM-29)
// The lobby screen: enter a name, then create a room or join one with its code.
// Taranveer's Single Player / Multiplayer buttons will lead here: Multiplayer
// should call showScreen('lobby'). Until then, Play on the title screen opens it.

import { NAME_MAX_LENGTH, ROOM_CODE_LENGTH, RoomManager } from '../src/rooms/RoomManager.js';
import { api, LOBBY_MESSAGE, ROOM_JOINED, setSession } from './room-session.js';

const els = {
  name: document.querySelector('#player-name'),
  code: document.querySelector('#room-code'),
  create: document.querySelector('[data-action="create-room"]'),
  join: document.querySelector('[data-action="join-room"]'),
  message: document.querySelector('#lobby-message'),
};

els.name.maxLength = NAME_MAX_LENGTH;
els.code.maxLength = ROOM_CODE_LENGTH;

function showMessage(text) {
  els.message.textContent = text;
  els.message.hidden = !text;
}

// lock both buttons while a request is out, so a double-click cannot create two rooms
function setBusy(busy) {
  els.create.disabled = busy;
  els.join.disabled = busy;
}

function enterRoom({ code, playerId }) {
  setSession({ code, playerId });
  showMessage('');
  els.code.value = '';
  window.dispatchEvent(new CustomEvent(ROOM_JOINED));
  window.showScreen?.('table');
}

// the same name check the server uses, so the message appears at once
function nameOrError() {
  const checked = RoomManager.checkName(els.name.value);
  if (checked.error) {
    showMessage(checked.error);
    els.name.focus();
  }
  return checked;
}

async function createRoom() {
  const checked = nameOrError();
  if (checked.error) return;
  setBusy(true);
  const res = await api('POST', '/api/rooms', { name: checked.name });
  setBusy(false);
  if (res.ok) enterRoom(res.data);
  else showMessage(res.data?.error ?? 'Could not create a room.');
}

async function joinRoom() {
  const checked = nameOrError();
  if (checked.error) return;
  const code = RoomManager.normalizeCode(els.code.value);
  if (code.length === 0) {
    showMessage('Enter a room code');
    els.code.focus();
    return;
  }
  setBusy(true);
  const res = await api('POST', `/api/rooms/${encodeURIComponent(code)}/players`, { name: checked.name });
  setBusy(false);
  if (res.ok) enterRoom(res.data);
  else showMessage(res.data?.error ?? 'Could not join that room.');
}

els.create.addEventListener('click', createRoom);
els.join.addEventListener('click', joinRoom);

// Enter in the code box joins; Enter in the name box joins if a code is typed, otherwise creates
els.code.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); joinRoom(); }
});
els.name.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  if (els.code.value.trim()) joinRoom(); else createRoom();
});

// show codes in capitals as they are typed
els.code.addEventListener('input', () => {
  els.code.value = els.code.value.toUpperCase().replace(/\s+/g, '');
});

window.addEventListener(LOBBY_MESSAGE, (event) => showMessage(event.detail ?? ''));
