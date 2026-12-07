// Blackjack UI - Game Table (SCRUM-6 dealing, SCRUM-29 rooms, wagers and round outcomes)
// Shows the joined room: dealer, five seats, your chips, wager form,
// Draw / Stay / Double / Split on your turn, each hand's outcome and next round.
// The server holds the game; this page asks it for the latest table about once a second,
// so every player in the room sees the same seats and cards. Solo bot moves
// also arrive over an event stream as soon as the server makes them.

import { SoloUpdates } from './solo-updates.js';

import {
  api, clearSession, getSession, LOBBY_MESSAGE, ROOM_JOINED,
} from './room-session.js';

const POLL_MS = 1000;

const els = {
  dealerCards: document.querySelector('#dealer-cards'),
  dealerText: document.querySelector('#dealer-text'),
  seats: document.querySelector('#seats'),
  deal: document.querySelector('[data-action="deal"]'),
  nextRound: document.querySelector('[data-action="next-round"]'),
  endGame: document.querySelector('[data-action="endgame"]'),
  replay: document.querySelector('[data-action="replay"]'),
  returnHome: document.querySelector('[data-action="return-home"]'),
  standings: document.querySelector('#final-standings'),
  status: document.querySelector('#table-status'),
  message: document.querySelector('#table-message'),
  roomCode: document.querySelector('#room-code-label'),
  roomCount: document.querySelector('#room-count'),
  balance: document.querySelector('#chip-balance'),
  bet: document.querySelector('#chip-bet'),
  betForm: document.querySelector('#bet-form'),
  betAmount: document.querySelector('#bet-amount'),
  unbet: document.querySelector('[data-action="unbet"]'),
  actionBar: document.querySelector('#action-bar'),
  leave: document.querySelector('#table-screen [data-action="home"]'),
};

const RESULT_TEXT = {
  WIN: 'Win',
  BLACKJACK: 'Blackjack!',
  PUSH: 'Push',
  LOSE: 'Lose',
  BUST: 'Bust',
};

let pollTimer = null;
let lastView = null;
let lastViewJson = null; // most recent rendered view; unchanged polls leave cards alone
const soloUpdates = new SoloUpdates({ getSession, onView: render, onClosed: roomClosed });
const shownCards = new Map(); // displayed card count by hand, so only new cards animate

// one card sprite from ui/assets/cards.png; face-down cards show the blue back
function cardElement(card, animate) {
  const el = document.createElement('span');
  el.className = 'card';
  el.setAttribute('role', 'img');
  if (!animate) el.classList.add('no-anim');
  if (card.faceUp) {
    el.style.setProperty('--col', card.column);
    el.style.setProperty('--row', card.row);
    el.setAttribute('aria-label', card.name);
    el.title = card.text;
  } else {
    el.style.setProperty('--col', 0);
    el.style.setProperty('--row', 4);
    el.setAttribute('aria-label', 'Face-down card');
    el.classList.add('is-face-down');
  }
  return el;
}

// render one hand's cards; its key keeps previously shown cards still
function cardElements(key, cards) {
  let seen = shownCards.get(key) ?? 0;
  if (cards.length < seen) seen = 0; // fewer cards means a fresh round began
  shownCards.set(key, cards.length);
  return cards.map((card, i) => cardElement(card, i >= seen));
}

// text line under a hand, such as "K♠ 7♦ · Total 17"; hidden totals show "?"
function handText(cards, total, emptyText) {
  if (cards.length === 0) return emptyText;
  const text = cards.map((card) => (card.faceUp ? card.text : '??')).join(' ');
  return `${text} · Total ${total ?? '?'}`;
}

// examples: "Win +10", "Lose -10", "Push"
function resultLine(hand, isBot) {
  const net = hand.paid - hand.bet;
  const p = document.createElement('p');
  p.className = 'hand-result';
  p.classList.add(net > 0 ? 'is-win' : net < 0 ? 'is-loss' : 'is-push');
  const label = isBot ? hand.result : RESULT_TEXT[hand.result];
  p.textContent = net === 0 ? label : `${label} ${net > 0 ? '+' : '-'}${Math.abs(net)}`;
  return p;
}

function badge(src, alt) {
  const img = document.createElement('img');
  img.className = 'badge';
  img.src = src;
  img.alt = alt;
  return img;
}

function renderHand(seat, index, hand, handIndex) {
  const div = document.createElement('div');
  div.className = 'hand';
  div.classList.toggle('is-active', hand.active);

  const cards = document.createElement('div');
  cards.className = 'cards';
  const label = seat.hands.length > 1 ? `${seat.name}'s hand ${handIndex + 1}` : `${seat.name}'s cards`;
  cards.setAttribute('aria-label', label);
  cards.append(...cardElements(`seat${index}-hand${handIndex}`, hand.cards));

  const text = document.createElement('p');
  text.className = 'hand-text';
  if (seat.waiting) text.textContent = 'In next round';
  else if (hand.cards.length === 0 && seat.outOfChips) text.textContent = 'Out of chips';
  else if (hand.cards.length === 0) text.textContent = seat.bet > 0 ? 'Bet placed' : 'No bet yet';
  else text.textContent = handText(hand.cards, hand.total, '') + (hand.doubled ? ' · Doubled' : '');

  div.append(cards, text);
  if (hand.result) div.append(resultLine(hand, seat.isBot));
  return div;
}

// "1,250 (+250)", "800 (−200)", "1,000 (+0)"
function chipText(balance, net) {
  const sign = net < 0 ? '\u2212' : '+';
  return `${balance.toLocaleString('en-US')} (${sign}${Math.abs(net).toLocaleString('en-US')})`;
}

function renderSeat(seat, index, view) {
  const li = document.createElement('li');
  li.className = 'seat';
  li.dataset.seat = index;

  if (seat === null) {
    li.classList.add('is-empty');
    li.innerHTML = '<p class="seat-name">Empty</p>';
    return li;
  }

  li.classList.toggle('is-you', seat.isYou);
  li.classList.toggle('is-turn', view.turn?.seat === index);

  const header = document.createElement('div');
  header.className = 'seat-header';
  const name = document.createElement('p');
  name.className = 'seat-name';
  name.textContent = seat.name;
  header.append(name);
  if (seat.isBot) {
    const bot = document.createElement('span');
    bot.className = 'bot-badge';
    bot.textContent = 'BOT';
    header.append(bot);
  }
  if (seat.isYou) header.append(badge('./assets/badge-you.png', 'You'));
  if (seat.isHost) header.append(badge('./assets/badge-host.png', 'Host'));

  const chips = document.createElement('p');
  chips.className = 'seat-chips';
  // SCRUM-52: balance with the net win or loss for the game, signed so it never relies on color
  chips.textContent = `Chips ${chipText(seat.balance, seat.net)}` + (seat.bet > 0 ? ` · Bet ${seat.bet}` : '');
  li.classList.toggle('is-out', seat.outOfChips);

  li.append(header, ...seat.hands.map((hand, i) => renderHand(seat, index, hand, i)), chips);
  return li;
}

function statusFor(view) {
  const { you } = view;
  const host = view.hostName ?? 'the host';
  if (view.state === 'WAITING_FOR_PLAYERS') {
    if (you.canBet) return `Place your bet (${view.minBet}–${view.maxBet} chips).`;
    if (you.bet === 0 && you.balance < view.minBet) return 'Not enough chips to bet. Watch from your seat.';
    if (view.canDeal) return 'You are the host. Deal after everyone has bet.';
    return `Bet placed. Waiting for ${host} to deal.`;
  }
  if (view.state === 'ROUND_OVER') {
    const end = you.canNextRound ? 'Choose Play next round to continue.' : `Waiting for ${host} to open the next round.`;
    const mine = view.seats[you.seat]?.hands.filter((hand) => hand.result) ?? [];
    if (mine.length === 0) return `Round complete. ${end}`;
    const net = mine.reduce((sum, hand) => sum + hand.paid - hand.bet, 0);
    const summary = net > 0 ? `You gained ${net} chips.` : net < 0 ? `You lost ${-net} chips.` : 'You finished even.';
    return `${summary} ${end}`;
  }
  const seat = view.seats[you.seat];
  if (seat?.waiting) return 'Play is underway. You will receive cards next round.';
  if (you.actions.hit) {
    const which = seat.hands.length > 1 ? ` (hand ${view.turn.hand + 1} of ${seat.hands.length})` : '';
    return `Your turn${which}: hit or stand.`;
  }
  const playing = view.turn ? view.seats[view.turn.seat]?.name : null;
  if (!you.inRound) return `You skipped this round. ${playing ? `${playing} is taking a turn.` : ''}`.trim();
  return playing ? `Waiting for ${playing}'s turn.` : 'The dealer is taking a turn.';
}

function renderFinalStandings(view) {
  els.standings.replaceChildren();

  for (const player of view.finalStandings) {
    const row = document.createElement('div');
    row.className = 'standing-row';

    row.classList.toggle('standing-winner', player.isWinner);

    const rank = document.createElement('span');
    rank.className = 'standing-rank';
    rank.textContent = `${player.rank}.`;

    const name = document.createElement('div');
    name.className = 'standing-name';
    name.textContent = player.name;

    const balance = document.createElement('span');
    balance.className = 'standing-balance';
    balance.textContent = player.balance.toLocaleString();

    if (player.isWinner) {
      const winner = document.createElement('div');
      winner.className = 'winner-banner';
      winner.setAttribute('role', 'img');
      winner.setAttribute('aria-label', 'Winner');

      name.append(winner);
    }

    row.append(rank, name, balance);
    els.standings.append(row);
  }

  els.replay.disabled = !view.canPlayAgain;
}


function render(view) {
  if (view.solo) soloUpdates.connect(getSession());
  const json = JSON.stringify(view);
  if (json === lastViewJson) return; // nothing changed since the last poll: keep the cards as they are
  const previousState = lastView?.state;
  lastViewJson = json;
  lastView = view;
  els.endGame.disabled = !view.canEndGame;

  if (view.state === 'GAME_OVER') {
    renderFinalStandings(view);
    if (previousState !== 'GAME_OVER') {
      window.showScreen?.('endgame');
    }
    return;
  }
  if (previousState === 'GAME_OVER') {
    window.showScreen?.('table');
  }

  els.roomCode.textContent = view.code;
  document.querySelector('#room-code-info').hidden = view.solo;
  document.querySelector('#solo-label').hidden = !view.solo;
  const seated = view.seats.filter(Boolean).length;
  els.roomCount.textContent = `${seated} / ${view.maxPlayers} players`;

  els.dealerCards.replaceChildren(...cardElements('dealer', view.dealer.cards));
  els.dealerText.textContent = handText(view.dealer.cards, view.dealer.total, '');
  els.seats.replaceChildren(...view.seats.map((seat, i) => renderSeat(seat, i, view)));

  const { you } = view;
  els.balance.textContent = you.balance;
  els.bet.textContent = you.bet > 0 ? `Bet ${you.bet}` : '';
  // SCRUM-72: table buttons stay on screen; ones that are not available right now are disabled
  els.betForm.hidden = false;
  for (const control of els.betForm.querySelectorAll('button, input')) control.disabled = !you.canBet;
  els.betAmount.min = view.minBet;
  els.betAmount.max = Math.min(view.maxBet, you.balance);
  els.unbet.hidden = !(view.state === 'WAITING_FOR_PLAYERS' && you.bet > 0);

  // SCRUM-30: during a round the buttons stay on screen for everyone in it,
  // disabled (not hidden) when it is not their turn
  els.actionBar.hidden = false;
  for (const button of els.actionBar.querySelectorAll('[data-move]')) {
    button.disabled = !you.actions[button.dataset.move];
  }

  els.deal.hidden = false;
  els.deal.disabled = !view.canDeal;
  els.nextRound.hidden = false;
  els.nextRound.disabled = !you.canNextRound;
  els.status.textContent = statusFor(view);
}

function showMessage(text) {
  els.message.textContent = text;
  els.message.hidden = text === '';
}

// the room is gone (closed, or the server restarted): go back to the lobby
function roomClosed() {
  stopPolling();
  clearSession();
  window.dispatchEvent(new CustomEvent(LOBBY_MESSAGE, { detail: 'That room has closed. Create or join another.' }));
  window.showScreen?.('lobby');
}

async function refresh({ force = false } = {}) {
  if (!force && soloUpdates.isLive()) return;
  const session = getSession();
  if (!session) return;
  const res = await api('GET', `/api/rooms/${encodeURIComponent(session.code)}?playerId=${encodeURIComponent(session.playerId)}`);
  if (getSession()?.code !== session.code ||
    getSession()?.playerId !== session.playerId) return;
  if (!force && soloUpdates.isLive()) return; // an in-flight poll must not overwrite a live move
  if (res.status === 404 || (res.ok && !res.data.you)) return roomClosed();
  if (res.ok) render(res.data);
}

function startPolling() {
  stopPolling();
  refresh();
  pollTimer = window.setInterval(refresh, POLL_MS);
}

function stopPolling() {
  soloUpdates.close();
  if (pollTimer !== null) window.clearInterval(pollTimer);
  pollTimer = null;
  lastViewJson = null;
  lastView = null;
  shownCards.clear();
  showMessage('');
}

// send a table request (wager, deal, action, ...) and render its response
async function send(route, body = {}) {
  const session = getSession();
  if (!session) return;
  const res = await api('POST', `/api/rooms/${encodeURIComponent(session.code)}/${route}`, { playerId: session.playerId, ...body });
  if (getSession()?.code !== session.code ||
    getSession()?.playerId !== session.playerId) return;
  if (res.ok) {
    showMessage('');
    render(res.data);
  } else {
    showMessage(res.data?.error ?? 'Request failed. Please retry.');
    lastViewJson = null; // force a redraw to restore disabled buttons
    refresh({ force: true });
  }
}

els.betForm.addEventListener('submit', (event) => {
  event.preventDefault();
  send('bet', { amount: Number(els.betAmount.value) });
});

for (const chip of els.betForm.querySelectorAll('[data-chip]')) {
  chip.addEventListener('click', () => { els.betAmount.value = chip.dataset.chip; });
}

els.unbet.addEventListener('click', () => send('unbet'));

for (const button of els.actionBar.querySelectorAll('[data-move]')) {
  button.addEventListener('click', () => {
    for (const b of els.actionBar.querySelectorAll('[data-move]')) b.disabled = true; // prevent repeated clicks
    send('action', { action: button.dataset.move });
  });
}

// SCRUM-30 / SCRUM-72: keyboard shortcuts H (Hit), S (Stand) and D (Deal); a shortcut does nothing while its button is disabled
const SHORTCUTS = { h: '[data-move="hit"]', s: '[data-move="stand"]', d: '[data-action="deal"]' };
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable]')) return; // typing a name, code or bet
  const selector = SHORTCUTS[event.key?.toLowerCase()];
  if (!selector || document.querySelector('#table-screen')?.classList.contains('is-hidden')) return;
  const button = document.querySelector(`#table-screen ${selector}`);
  if (!button || button.hidden || button.disabled) return;
  event.preventDefault();
  button.click(); // same path as clicking, so it also locks against repeats
});

els.deal.addEventListener('click', () => {
  els.deal.disabled = true;
  send('deal');
});

els.nextRound.addEventListener('click', () => {
  els.nextRound.hidden = true;
  send('next');
});

els.endGame.addEventListener('click', () => send('endgame'));
els.replay.addEventListener('click', () => send('replay'));

// Back to title also leaves the room, freeing the seat for someone else
function leaveRoom() {
  const session = getSession();

  stopPolling();
  clearSession();

  if (session) {
    api('POST',
      `/api/rooms/${encodeURIComponent(session.code)}/leave`,
      { playerId: session.playerId }
    );
  }
}

els.leave.addEventListener('click', leaveRoom);

els.returnHome.addEventListener('click', () => {
  leaveRoom();
  window.showScreen?.('title');
});

window.addEventListener(ROOM_JOINED, startPolling);

// after a refresh, go straight back to your seat if you were in a room
if (getSession()) {
  startPolling();
  window.showScreen?.('table');
}
