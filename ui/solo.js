// SCRUM-51: create a private game without entering or sharing a room code.
import { RoomManager } from '../src/rooms/RoomManager.js';
import { api, ROOM_JOINED, setSession } from './room-session.js';

const buttons = document.querySelectorAll('[data-action="single-player"]');
let busy = false;

async function playSolo(setup) {
  if (busy) return;
  const name = setup.querySelector('[data-solo-name]');
  const message = setup.querySelector('[data-solo-message]');
  const checked = RoomManager.checkName(name.value);
  if (checked.error) {
    message.textContent = checked.error;
    name.focus();
    return;
  }
  busy = true;
  buttons.forEach(button => { button.disabled = true; });
  message.textContent = '';
  const res = await api('POST', '/api/rooms', { name: checked.name, solo: true });
  busy = false;
  buttons.forEach(button => { button.disabled = false; });
  if (!res.ok) {
    message.textContent = res.data?.error ?? 'Could not start a solo game.';
    return;
  }
  setSession(res.data);
  window.dispatchEvent(new CustomEvent(ROOM_JOINED));
  window.showScreen?.('table');
}

for (const setup of document.querySelectorAll('[data-solo-setup]')) {
  if (setup.tagName === 'FORM') {
    setup.addEventListener('submit', event => { event.preventDefault(); playSolo(setup); });
  } else {
    setup.querySelector('[data-action="single-player"]').addEventListener('click', () => playSolo(setup));
    setup.querySelector('[data-solo-name]').addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); playSolo(setup); }
    });
  }
}
