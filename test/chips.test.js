// Blackjack Tests - Chip balance display (SCRUM-52)

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BlackjackGame, Card, Player, Suit, Wallet } from '../src/index.js';
import { GameRoom } from '../src/rooms/GameRoom.js';

// a deck whose draw() returns cards in the given order
function stackedDeck(ranks) {
  const queue = ranks.map((rank) => new Card(rank, Suit.CLUBS));
  return { draw: () => queue.shift() ?? null, cardsRemaining: () => queue.length };
}

function seatOf(view, name) {
  return view.seats.find((seat) => seat?.name === name);
}

test('a new player starts with 1,000 chips and a net of 0', () => {
  const room = new GameRoom({ code: 'CHIP01', host: new Player({ id: 'sam', name: 'Sam' }) });
  const sam = seatOf(room.getStateFor('sam'), 'Sam');
  assert.equal(sam.balance, 1000);
  assert.equal(sam.net, 0);
  assert.equal(sam.outOfChips, false);
});

test('a bet that is still in play does not count as a loss', () => {
  const room = new GameRoom({ code: 'CHIP02', host: new Player({ id: 'sam', name: 'Sam' }) });
  assert.equal(room.placeBet('sam', 100).ok ?? true, true);
  const sam = seatOf(room.getStateFor('sam'), 'Sam');
  assert.equal(sam.balance, 900);
  assert.equal(sam.net, 0);
});

test('the net shows the loss once the round is settled', () => {
  // Sam 10+6 = 16 and stands; dealer 10+9 = 19
  const game = new BlackjackGame({ hostId: 'sam', deckFactory: () => stackedDeck(['10', '10', '6', '9']) });
  const room = new GameRoom({ code: 'CHIP03', host: new Player({ id: 'sam', name: 'Sam' }), game });
  room.placeBet('sam', 200);
  game.dealInitialCards('sam');
  game.act('sam', 'stand');
  const sam = seatOf(room.getStateFor('sam'), 'Sam');
  assert.equal(sam.balance, 800);
  assert.equal(sam.net, -200);
});

test('a player below the table minimum is marked out of chips and cannot bet', () => {
  const host = new Player({ id: 'sam', name: 'Sam' });
  const room = new GameRoom({ code: 'CHIP04', host });
  room.join(new Player({ id: 'jay', name: 'Jay', wallet: new Wallet(5) }));
  const view = room.getStateFor('sam');
  assert.equal(seatOf(view, 'Jay').outOfChips, true);
  assert.equal(seatOf(view, 'Jay').net, -995);
  assert.equal(seatOf(view, 'Sam').outOfChips, false);
  assert.equal(room.getStateFor('jay').you.canBet, false);
});
