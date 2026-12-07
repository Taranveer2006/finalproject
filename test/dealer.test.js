// Blackjack Tests - House Dealer

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Dealer, HitSoft17, HouseFactory, StandOnAll17 } from '../src/index.js';
import { FakeCard, FakeDeck, FakeHand, hand } from './fakes.js';

function prepareDealer(upRank, holeRank, rules) {
  const houseDealer = new HouseFactory().createDealer(new FakeHand(), rules);
  houseDealer.receiveCard(new FakeCard(upRank));
  houseDealer.receiveHoleCard(new FakeCard(holeRank));
  return houseDealer;
}

test('one card is visible while the hole card and full total stay hidden', () => {
  const houseDealer = prepareDealer('K', '7');
  const [up, hole] = houseDealer.getHand().getCards();
  assert.equal(up.isFaceUp(), true);
  assert.equal(hole.isFaceUp(), false);
  assert.equal(houseDealer.hasHiddenCard(), true);
  assert.equal(houseDealer.getShownTotal(), null);
  assert.equal(houseDealer.isTurnOver(), false);
});

test('dealer reveals its hole card and draws up to at least 17', () => {
  const houseDealer = prepareDealer('10', '2');
  const shoe = new FakeDeck(['3', '4', '9']);
  houseDealer.playTurn(shoe);
  assert.equal(houseDealer.hasHiddenCard(), false);
  assert.equal(houseDealer.getShownTotal(), 19); // sum 10 + 2 + 3 + 4
  assert.equal(shoe.cardsRemaining(), 1);
  assert.ok(houseDealer.getHand().getCards().every((card) => card.isFaceUp()));
  assert.equal(houseDealer.isTurnOver(), true);
});

test('a hard 17 makes the dealer stop without drawing', () => {
  const houseDealer = prepareDealer('10', '7');
  const shoe = new FakeDeck(['5']);
  houseDealer.playTurn(shoe);
  assert.equal(houseDealer.getShownTotal(), 17);
  assert.equal(shoe.cardsRemaining(), 1);
});

test('the dealer may go over 21', () => {
  const houseDealer = prepareDealer('10', '6');
  houseDealer.playTurn(new FakeDeck(['K']));
  assert.equal(houseDealer.getHand().isBust(), true);
  assert.equal(houseDealer.isTurnOver(), true);
});

test('soft 17 stands normally and hits when the rule says so', () => {
  const standingDealer = prepareDealer('A', '6');
  const standDeck = new FakeDeck(['2']);
  standingDealer.playTurn(standDeck);
  assert.equal(standingDealer.getShownTotal(), 17);
  assert.equal(standDeck.cardsRemaining(), 1);

  const drawingDealer = prepareDealer('A', '6', { dealerHitsSoft17: true });
  drawingDealer.playTurn(new FakeDeck(['2']));
  assert.equal(drawingDealer.getShownTotal(), 19);
});

test('either hit strategy can be selected', () => {
  assert.equal(new StandOnAll17().shouldHit(hand('A', '6')), false);
  assert.equal(new HitSoft17().shouldHit(hand('A', '6')), true);
  assert.equal(new HitSoft17().shouldHit(hand('10', '7')), false);
  assert.equal(new StandOnAll17(15).shouldHit(hand('10', '5')), false);
  assert.throws(() => new StandOnAll17(30), RangeError);
});

test('an empty deck stops the dealer turn with an error', () => {
  const houseDealer = prepareDealer('2', '3');
  assert.throws(() => houseDealer.playTurn(new FakeDeck([])), /No cards remain/);
});

test('resetting clears the dealer between rounds', () => {
  const houseDealer = prepareDealer('K', 'Q');
  houseDealer.resetHand();
  assert.equal(houseDealer.getHand().getCards().length, 0);
});

test('a dealer needs a valid hit rule', () => {
  assert.throws(() => new Dealer(new FakeHand(), null), TypeError);
});
