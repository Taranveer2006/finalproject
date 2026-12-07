// Blackjack Tests - Creating and Joining Rooms (SCRUM-29)

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  Card, GameState, RoomError, RoomManager, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, Suit,
} from '../src/index.js';

const CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

  // use low cards to avoid a dealt blackjack ending the round immediately
function lowDeck() {
  const queue = ['2', '3', '4', '5', '6', '2', '3', '4', '5', '6', '2', '3'].map((r) => new Card(r, Suit.CLUBS));
  return { draw: () => queue.shift() ?? null, cardsRemaining: () => queue.length };
}

// SCRUM-29 scenario: Player creates a room
test('creating a room gives a 6-character code and seats the creator as host', () => {
  const rooms = new RoomManager();
  const result = rooms.createRoom('Sam');

  assert.equal(result.ok, true);
  assert.match(result.room.getRoomCode(), CODE_PATTERN);
  assert.equal(result.room.getHostId(), result.player.getId());
  assert.equal(result.player.getSeatNumber(), 0);
  assert.equal(result.player.getName(), 'Sam');

  const view = result.room.getStateFor(result.player.getId());
  assert.equal(view.you.isHost, true);
  assert.equal(view.canDeal, false, 'nobody has bet yet');
  assert.equal(result.room.placeBet(result.player.getId(), 10).ok, true);
  assert.equal(result.room.getStateFor(result.player.getId()).canDeal, true, 'the host can deal (SCRUM-6)');
});

// SCRUM-29 scenario: Player joins a room with a code
test('joining with a code seats the player in the next empty seat, seen by everyone', () => {
  const rooms = new RoomManager();
  const { room, player: host } = rooms.createRoom('Sam');
  rooms.joinRoom(room.getRoomCode(), 'Ana');

  const result = rooms.joinRoom(room.getRoomCode(), 'Jay');
  assert.equal(result.ok, true);
  assert.equal(result.room, room);
  assert.equal(result.player.getSeatNumber(), 2);

  // the host's screen shows Jay in seat 3 (index 2)
  const hostView = room.getStateFor(host.getId());
  assert.equal(hostView.seats[2].name, 'Jay');
  assert.equal(hostView.seats[2].isYou, false);
  // Jay's own screen marks the seat as his, and he cannot deal
  const jayView = room.getStateFor(result.player.getId());
  assert.equal(jayView.seats[2].isYou, true);
  assert.equal(jayView.canDeal, false);
});

test('room codes are matched without regard to case or spaces', () => {
  const rooms = new RoomManager();
  const { room } = rooms.createRoom('Sam');
  const typed = ` ${room.getRoomCode().toLowerCase()} `;
  assert.equal(rooms.joinRoom(typed, 'Jay').ok, true);
});

// SCRUM-29 scenario: Room is full
test('a sixth player is told "This room is full" and is not seated', () => {
  const rooms = new RoomManager();
  const { room } = rooms.createRoom('P1');
  for (const name of ['P2', 'P3', 'P4', 'P5']) assert.equal(rooms.joinRoom(room.getRoomCode(), name).ok, true);
  assert.equal(room.isFull(), true);

  const result = rooms.joinRoom(room.getRoomCode(), 'Late');
  assert.deepEqual(result, { ok: false, error: RoomError.ROOM_FULL });
  assert.equal(RoomError.ROOM_FULL, 'This room is full');
  assert.equal(room.getPlayers().length, 5);
});

// SCRUM-29 scenario: Room code does not exist
test('an unknown code gives "Room not found"', () => {
  const rooms = new RoomManager();
  const result = rooms.joinRoom('ZZZ999', 'Jay');
  assert.deepEqual(result, { ok: false, error: 'Room not found' });
});

// SCRUM-29 scenario: Name is required
test('an empty name gives "Enter a name" and no room is created or joined', () => {
  const rooms = new RoomManager();
  assert.deepEqual(rooms.createRoom('   '), { ok: false, error: 'Enter a name' });
  assert.equal(rooms.roomCount(), 0);

  const { room } = rooms.createRoom('Sam');
  assert.deepEqual(rooms.joinRoom(room.getRoomCode(), ''), { ok: false, error: 'Enter a name' });
  assert.equal(room.getPlayers().length, 1);
});

test('names are trimmed and limited to 12 characters', () => {
  assert.deepEqual(RoomManager.checkName('  Jay  '), { name: 'Jay' });
  assert.deepEqual(RoomManager.checkName('A'.repeat(12)), { name: 'A'.repeat(12) });
  assert.deepEqual(RoomManager.checkName('A'.repeat(13)), { error: RoomError.NAME_TOO_LONG });
  assert.deepEqual(RoomManager.checkName(undefined), { error: RoomError.NAME_REQUIRED });
});

test('every open room gets a different code', () => {
  let n = 0;
  const repeating = () => [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.5][n++ % 13];
  const rooms = new RoomManager({ random: repeating });
  const a = rooms.createRoom('A').room.getRoomCode();
  const b = rooms.createRoom('B').room.getRoomCode();
  assert.notEqual(a, b, 'a clash is detected and a new code is drawn');
});

// SCRUM-29 conversation: joining mid-round sits out until the next round
test('a player who joins during a round waits and gets no cards until the next deal', () => {
  const rooms = new RoomManager({ deckFactory: lowDeck });
  const { room, player: host } = rooms.createRoom('Sam');
  room.placeBet(host.getId(), 10);
  room.startGame(host.getId());
  assert.equal(room.getGame().getState(), GameState.PLAYER_TURNS);

  const { player: late } = rooms.joinRoom(room.getRoomCode(), 'Late');
  assert.equal(late.isWaitingForNextRound(), true);
  assert.equal(late.getHand().size(), 0);
  assert.equal(room.getStateFor(host.getId()).seats[1].waiting, true);
});

test('a player who joins before the deal plays in the first round', () => {
  const rooms = new RoomManager({ deckFactory: lowDeck });
  const { room, player: host } = rooms.createRoom('Sam');
  const { player: jay } = rooms.joinRoom(room.getRoomCode(), 'Jay');
  assert.equal(jay.isWaitingForNextRound(), false);
  room.placeBet(jay.getId(), 10);
  room.startGame(host.getId());
  assert.equal(jay.getHand().size(), 2);
});

test('only the host can start the round', () => {
  const rooms = new RoomManager();
  const { room } = rooms.createRoom('Sam');
  const { player: jay } = rooms.joinRoom(room.getRoomCode(), 'Jay');
  room.placeBet(jay.getId(), 10);
  assert.equal(room.startGame(jay.getId()), false);
  assert.equal(jay.getHand().size(), 0);
});

test('leaving frees the seat, passes host on, and closes an empty room', () => {
  const rooms = new RoomManager();
  const { room, player: host } = rooms.createRoom('Sam');
  const { player: jay } = rooms.joinRoom(room.getRoomCode(), 'Jay');

  assert.equal(rooms.leaveRoom(room.getRoomCode(), host.getId()), true);
  assert.equal(room.getHostId(), jay.getId(), 'Jay becomes host');
  assert.equal(room.getStateFor(jay.getId()).seats[0], null);

  assert.equal(rooms.leaveRoom(room.getRoomCode(), jay.getId()), true);
  assert.equal(rooms.getRoom(room.getRoomCode()), null, 'room closes when empty');
  assert.equal(rooms.leaveRoom(room.getRoomCode(), jay.getId()), false);
});

test('the state sent to a player never reveals the dealer\'s face-down card', () => {
  const rooms = new RoomManager({ deckFactory: lowDeck });
  const { room, player: host } = rooms.createRoom('Sam');
  room.placeBet(host.getId(), 10);
  room.startGame(host.getId());
  const view = room.getStateFor(host.getId());
  assert.deepEqual(view.dealer.cards[1], { faceUp: false });
  assert.equal(view.dealer.total, null);
  assert.equal(view.seats[0].cards.length, 2);
  assert.equal(typeof view.seats[0].total, 'number');
  const holeCard = room.getGame().getDealer().getHand().getCards()[1];
  assert.ok(!JSON.stringify(view.dealer).includes(holeCard.getName()), 'hole card is not in the data');
});
