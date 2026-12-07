// Blackjack Tests - Dealing a Round (SCRUM-6)

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BlackjackGame, Card, Deck, GameState, Hand, HouseFactory, Player, Rank, Suit, Wallet,
} from '../src/index.js';

  // seats count as bettors, each wagering 10 chips so the host may deal
function seatPlayers(game, count) {
  const players = [];
  for (let i = 0; i < count; i++) {
    const player = new Player({ id: `p${i}`, name: `Player ${i + 1}` });
    game.seatPlayer(player);
    game.placeBet(player.getId(), 10);
    players.push(player);
  }
  return players;
}

// a deck whose draw() returns the given cards in order
function stackedDeck(cards) {
  const queue = [...cards];
  return { draw: () => queue.shift() ?? null, cardsRemaining: () => queue.length };
}

// SCRUM-6 scenario: Host deals to every seated player
test('host deals two face-up cards to each of 3 players and two to the dealer', () => {
  const game = new BlackjackGame({ hostId: 'p0' });
  const players = seatPlayers(game, 3);

  assert.equal(game.dealInitialCards('p0'), true);

  for (const player of players) {
    const cards = player.getHand().getCards();
    assert.equal(cards.length, 2);
    assert.ok(cards.every((card) => card.isFaceUp()));
    assert.match(cards[0].toString(), /^(A|[2-9]|10|J|Q|K)[♠♥♦♣]$/);
    assert.equal(typeof player.getHand().getValue(), 'number');
  }

  const dealerCards = game.getDealer().getHand().getCards();
  assert.equal(dealerCards.length, 2);
  assert.equal(dealerCards[0].isFaceUp(), true);
  assert.equal(dealerCards[1].isFaceUp(), false);
  assert.equal(game.getDealer().getShownTotal(), null, 'dealer total stays hidden');
  assert.equal(game.getState(), GameState.PLAYER_TURNS);
});

// SCRUM-6 scenario: Only the host can deal
test('a player who is not the host cannot deal', () => {
  const game = new BlackjackGame({ hostId: 'p0' });
  const players = seatPlayers(game, 2);

  assert.equal(game.canDeal('p1'), false);
  assert.equal(game.dealInitialCards('p1'), false);
  assert.equal(players[0].getHand().size(), 0, 'nothing was dealt');
  assert.equal(game.getState(), GameState.WAITING_FOR_PLAYERS);
  assert.equal(game.canDeal('p0'), true);
});

// SCRUM-6 scenario: Empty seats get no cards
test('only the 2 filled seats out of 5 receive cards', () => {
  const game = new BlackjackGame({ hostId: 'a' });
  const alice = new Player({ id: 'a', name: 'Alice' });
  const bob = new Player({ id: 'b', name: 'Bob' });
  game.seatPlayer(alice, 1);
  game.seatPlayer(bob, 3);
  game.placeBet('a', 10);
  game.placeBet('b', 10);

  game.dealInitialCards('a');

  const seats = game.getSeats();
  assert.equal(seats.filter((seat) => seat === null).length, 3);
  assert.equal(alice.getHand().size(), 2);
  assert.equal(bob.getHand().size(), 2);
  // 2 players x 2 + dealer 2 = 6 cards taken from a fresh 52-card deck
  assert.equal(game.getDeck().cardsRemaining(), 46);
});

// SCRUM-6 scenario: Every card in a deal is unique
test('none of the 8 cards dealt to 3 players and the dealer is a duplicate', () => {
  for (let round = 0; round < 50; round++) {
    const game = new BlackjackGame({ hostId: 'p0' });
    const players = seatPlayers(game, 3);
    game.dealInitialCards('p0');
    const dealt = [...players.flatMap((p) => p.getHand().getCards()),
      ...game.getDealer().getHand().getCards()];
    assert.equal(dealt.length, 8);
    assert.equal(new Set(dealt.map((c) => c.toString())).size, 8);
  }
});

test('cards go around the table twice in seat order, dealer last each pass', () => {
  const order = ['2', '3', '4', '5', '6', '7'].map((r) => new Card(r, Suit.CLUBS));
  const game = new BlackjackGame({ hostId: 'p0', deckFactory: () => stackedDeck(order) });
  const [first, second] = seatPlayers(game, 2);
  game.dealInitialCards('p0');

  assert.equal(first.getHand().toString(), '2♣ 5♣');
  assert.equal(second.getHand().toString(), '3♣ 6♣');
  assert.equal(game.getDealer().getHand().toString(), '4♣ ??');
});

test('the host cannot deal to an empty table or twice in one round', () => {
  const game = new BlackjackGame({ hostId: 'p0' });
  assert.equal(game.dealInitialCards('p0'), false, 'no players seated');
  seatPlayers(game, 1);
  assert.equal(game.dealInitialCards('p0'), true);
  assert.equal(game.dealInitialCards('p0'), false, 'round already under way');
});

test('seating: first empty seat, taken seats, a full table and leaving', () => {
  const game = new BlackjackGame({ hostId: 'p0' });
  const players = seatPlayers(game, 5);
  assert.deepEqual(players.map((p) => p.getSeatNumber()), [0, 1, 2, 3, 4]);
  assert.equal(game.seatPlayer(new Player({ id: 'late', name: 'Late' })), -1, 'table is full');
  assert.throws(() => game.seatPlayer(players[0]), /already seated/);

  assert.equal(game.removePlayer('p2'), true);
  assert.equal(game.getSeats()[2], null);
  assert.equal(players[2].getSeatNumber(), null);
  assert.equal(game.seatPlayer(new Player({ id: 'new', name: 'New' })), 2);
});

test('Player starts with 1,000 chips and an empty Hand', () => {
  const player = new Player({ id: 'x', name: 'Xia' });
  assert.ok(player.getWallet() instanceof Wallet);
  assert.equal(player.getWallet().getBalance(), 1000);
  assert.ok(player.getHand() instanceof Hand);
  assert.equal(player.getHand().size(), 0);
  assert.throws(() => new Player({ id: '', name: 'No id' }), TypeError);
});

// the real classes work with the dealer, betting and results code that already existed
test('real Hand and Deck work with Dealer, Cashier and Referee', () => {
  const game = new BlackjackGame({ hostId: 'p0', cashier: new HouseFactory().createCashier() });
  const player = new Player({ id: 'p0', name: 'Player 1' });
  game.seatPlayer(player);
  assert.deepEqual(game.placeBet('p0', 100), { ok: true });
  assert.equal(player.getWallet().getBalance(), 900);
  game.dealInitialCards('p0');
  while (game.getState() === GameState.PLAYER_TURNS) game.stand('p0');

  assert.equal(game.getState(), GameState.ROUND_OVER);
  assert.equal(game.getDealer().getHand().hasHiddenCard(), false);
  assert.ok(game.getDealer().getHand().getValue() >= 17 || player.getHand().isBlackjack());

  const [row] = game.getResults();
  assert.ok(['WIN', 'LOSE', 'PUSH', 'BLACKJACK', 'BUST'].includes(row.result));
  assert.equal(player.getWallet().getBalance(), 900 + row.paid);
});

test('BlackjackGame rejects a missing host', () => {
  assert.throws(() => new BlackjackGame({}), TypeError);
});

test('a shuffled Deck from Deck.shuffled() is used by default', () => {
  const game = new BlackjackGame({ hostId: 'p0' });
  seatPlayers(game, 1);
  game.dealInitialCards('p0');
  assert.ok(game.getDeck() instanceof Deck);
  assert.equal(new Card(Rank.ACE, Suit.HEARTS).toString(), 'A♥');
});
