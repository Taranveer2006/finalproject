// Blackjack Tests - Card, Deck and Hand (SCRUM-6)

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Card, Deck, Hand, Rank, Suit, CARDS_PER_DECK } from '../src/index.js';

const card = (rank, suit = Suit.SPADES) => new Card(rank, suit);

function handOf(...ranks) {
  const hand = new Hand();
  for (const rank of ranks) hand.addCard(card(rank));
  return hand;
}

// a repeatable random source so shuffles can be compared
function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

test('Card values: number cards, faces worth 10, ace worth 11', () => {
  assert.equal(card(Rank.SEVEN).getValue(), 7);
  assert.equal(card(Rank.TEN).getValue(), 10);
  for (const face of [Rank.JACK, Rank.QUEEN, Rank.KING]) assert.equal(card(face).getValue(), 10);
  assert.equal(card(Rank.ACE).getValue(), 11);
  assert.ok(card(Rank.ACE).isAce());
});

test('Card text and name, such as "K♠" and "King of Spades"', () => {
  assert.equal(card(Rank.KING).toString(), 'K♠');
  assert.equal(new Card(Rank.TEN, Suit.HEARTS).toString(), '10♥');
  assert.equal(new Card(Rank.ACE, Suit.DIAMONDS).getName(), 'Ace of Diamonds');
});

test('Card flips between face up and face down', () => {
  const c = card(Rank.FIVE);
  assert.equal(c.isFaceUp(), true);
  c.flip();
  assert.equal(c.isFaceUp(), false);
  c.flip();
  assert.equal(c.isFaceUp(), true);
});

test('Card rejects an unknown rank or suit', () => {
  assert.throws(() => new Card('1', Suit.SPADES), RangeError);
  assert.throws(() => new Card(Rank.ACE, 'STARS'), RangeError);
});

test('Card sprite position matches the sheet: rank column, suit row', () => {
  assert.deepEqual(new Card(Rank.ACE, Suit.SPADES).getSpritePosition(), { column: 0, row: 0 });
  assert.deepEqual(new Card(Rank.KING, Suit.CLUBS).getSpritePosition(), { column: 12, row: 3 });
});

test('Deck holds 52 unique cards', () => {
  const deck = new Deck();
  assert.equal(deck.cardsRemaining(), CARDS_PER_DECK);
  const seen = new Set();
  let next;
  while ((next = deck.draw()) !== null) seen.add(next.toString());
  assert.equal(seen.size, 52);
  assert.equal(deck.cardsRemaining(), 0);
});

test('Deck.draw() returns null when empty', () => {
  const deck = new Deck();
  for (let i = 0; i < 52; i++) deck.draw();
  assert.equal(deck.draw(), null);
});

test('Deck shuffle changes the order but keeps the same 52 cards', () => {
  const order = (deck) => {
    const out = [];
    let next;
    while ((next = deck.draw()) !== null) out.push(next.toString());
    return out;
  };
  const unshuffled = order(new Deck());
  const shuffled = order(new Deck({ random: seeded(42) }).shuffle());
  assert.notDeepEqual(shuffled, unshuffled);
  assert.deepEqual([...shuffled].sort(), [...unshuffled].sort());
});

test('Deck shuffle is repeatable with the same random source', () => {
  const a = Deck.shuffled({ random: seeded(7) });
  const b = Deck.shuffled({ random: seeded(7) });
  for (let i = 0; i < 52; i++) assert.equal(a.draw().toString(), b.draw().toString());
});

test('Deck supports several decks in one shoe', () => {
  assert.equal(new Deck({ numDecks: 2 }).cardsRemaining(), 104);
  assert.throws(() => new Deck({ numDecks: 0 }), RangeError);
});

// SCRUM-6 scenario: Ace counts correctly in the total
test('Hand: an ace and a 9 total 20', () => {
  assert.equal(handOf(Rank.ACE, Rank.NINE).getValue(), 20);
});

// SCRUM-6 scenario: Ace drops to 1 to avoid a bust
test('Hand: two aces total 12', () => {
  assert.equal(handOf(Rank.ACE, Rank.ACE).getValue(), 12);
});

test('Hand: aces drop one at a time only as needed', () => {
  assert.equal(handOf(Rank.ACE, Rank.SIX, Rank.KING).getValue(), 17);
  assert.equal(handOf(Rank.ACE, Rank.ACE, Rank.NINE).getValue(), 21);
  assert.equal(handOf(Rank.ACE, Rank.ACE, Rank.ACE, Rank.ACE).getValue(), 14);
});

test('Hand: soft and hard totals', () => {
  assert.equal(handOf(Rank.ACE, Rank.SIX).isSoft(), true);
  assert.equal(handOf(Rank.ACE, Rank.SIX, Rank.KING).isSoft(), false);
  assert.equal(handOf(Rank.TEN, Rank.SEVEN).isSoft(), false);
});

test('Hand: bust over 21', () => {
  assert.equal(handOf(Rank.KING, Rank.QUEEN, Rank.TWO).isBust(), true);
  assert.equal(handOf(Rank.KING, Rank.QUEEN).isBust(), false);
});

test('Hand: blackjack is 21 with the first two cards only', () => {
  assert.equal(handOf(Rank.ACE, Rank.KING).isBlackjack(), true);
  assert.equal(handOf(Rank.SEVEN, Rank.SEVEN, Rank.SEVEN).isBlackjack(), false);
});

test('Hand: split needs a pair of the same rank', () => {
  assert.equal(handOf(Rank.EIGHT, Rank.EIGHT).canSplit(), true);
  assert.equal(handOf(Rank.TEN, Rank.KING).canSplit(), false);
  assert.equal(handOf(Rank.EIGHT, Rank.EIGHT, Rank.TWO).canSplit(), false);
});

test('Hand: hidden cards are left out of the visible total and text', () => {
  const hand = handOf(Rank.NINE, Rank.SEVEN);
  hand.getCards()[1].flip();
  assert.equal(hand.getValue(), 16);
  assert.equal(hand.getVisibleValue(), 9);
  assert.equal(hand.hasHiddenCard(), true);
  assert.equal(hand.toString(), '9♠ ??');
});

test('Hand: getCards() is a copy and clear() empties the hand', () => {
  const hand = handOf(Rank.TWO, Rank.THREE);
  hand.getCards().push(card(Rank.KING));
  assert.equal(hand.size(), 2);
  hand.clear();
  assert.equal(hand.size(), 0);
  assert.equal(hand.getValue(), 0);
});
