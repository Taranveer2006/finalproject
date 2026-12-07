// Blackjack Tests - Chip Desk

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  Bet, DoubleDownBet, HouseFactory, Observer, RoundResult, SixToFive, SplitHandBet,
  TableBets, ThreeToTwo, Wallet,
} from '../src/index.js';
import { FakeCard, FakeHand, hand } from './fakes.js';

const buildCashier = (rules) => new HouseFactory().createCashier(rules);

// place the wager first, then add these cards to the hand
function makeBetHand(cashier, wallet, amt, ...ranks) {
  const h = new FakeHand();
  assert.equal(cashier.placeBet(wallet, h, amt), true);
  for (const rank of ranks) h.addCard(new FakeCard(rank));
  return h;
}

test('story 3: a 100-chip wager leaves a 1,000-chip wallet at 900', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(1000);
  const h       = new FakeHand();
  assert.equal(cashier.placeBet(wallet, h, 100), true);
  assert.equal(wallet.getBalance(), 900);
  assert.equal(cashier.getBet(h), 100);
});

test('story 3: an unaffordable wager is refused and leaves 50 chips', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(50);
  const h       = new FakeHand();
  assert.equal(cashier.placeBet(wallet, h, 100), false);
  assert.equal(wallet.getBalance(), 50);
  assert.equal(cashier.hasBet(h), false);
  assert.equal(cashier.checkBet(wallet, 100), 'Your balance is 50 chips.');
});

test('story 3: a winning 100-chip wager returns 200', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(1000);
  const h       = makeBetHand(cashier, wallet, 100, '10', '9');
  const [payment] = cashier.payEveryone(hand('10', '8'));
  assert.equal(payment.result, RoundResult.WIN);
  assert.equal(payment.paid, 200);
  assert.equal(wallet.getBalance(), 1100);
});

test('story 3: doubling raises a 100-chip wager to 200', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(1000);
  const h       = makeBetHand(cashier, wallet, 100, '5', '6');
  assert.equal(cashier.doubleDown(h), true);
  assert.equal(cashier.getBet(h), 200);
  assert.equal(wallet.getBalance(), 800);
  // give it another card, then settle the doubled 200-chip wager
  h.addCard(new FakeCard('10'));
  const [payment] = cashier.payEveryone(hand('10', '9'));
  assert.equal(payment.paid, 400);
  assert.equal(wallet.getBalance(), 1200);
});

test('story 3: splitting a pair of 8s creates two 100-chip wagers', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(1000);
  const first   = makeBetHand(cashier, wallet, 100, '8', '8');
  const second  = new FakeHand();
  assert.equal(cashier.split(first, second), true);
  assert.equal(cashier.getBet(first), 100);
  assert.equal(cashier.getBet(second), 100);
  assert.equal(wallet.getBalance(), 800);
});

test('payouts: blackjack pays 3:2, a push returns the wager, losses pay zero', () => {
  const cashier = buildCashier();
  const wallet = new Wallet(1000);
  makeBetHand(cashier, wallet, 100, 'A', 'K');
  makeBetHand(cashier, wallet, 100, '10', '8');
  makeBetHand(cashier, wallet, 100, '10', '7');
  makeBetHand(cashier, wallet, 100, '10', '6', '9');
  assert.equal(wallet.getBalance(), 600);

  const lines = cashier.payEveryone(hand('10', '8'));
  assert.deepEqual(lines.map((l) => [l.result, l.paid]), [
    [RoundResult.BLACKJACK, 250],
    [RoundResult.PUSH, 100],
    [RoundResult.LOSE, 0],
    [RoundResult.BUST, 0],
  ]);
  assert.equal(wallet.getBalance(), 950);
});

test('payouts round down to chips and support the 6:5 rule', () => {
  assert.equal(new ThreeToTwo().payoutFor(25, RoundResult.BLACKJACK), 25 + 37);
  assert.equal(new SixToFive().payoutFor(100, RoundResult.BLACKJACK), 220);
  assert.equal(new SixToFive().payoutFor(100, RoundResult.WIN), 200);
  assert.throws(() => new ThreeToTwo().payoutFor(100, 'MAYBE'), RangeError);
  assert.throws(() => new ThreeToTwo().payoutFor(2.5, RoundResult.WIN), RangeError);
});

test('split wagers settle separately and A + K is not blackjack', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(1000);
  const first   = makeBetHand(cashier, wallet, 100, 'A', 'A');
  const second  = new FakeHand();
  assert.equal(cashier.split(first, second), true);

  // move the other ace over, then give both hands one card
  first.clear();
  first.addCard(new FakeCard('A'));
  first.addCard(new FakeCard('K'));
  second.addCard(new FakeCard('A'));
  second.addCard(new FakeCard('5'));

  const lines = cashier.payEveryone(hand('10', '9'));
  assert.deepEqual(lines.map((l) => [l.hand, l.result, l.paid]), [
    [first, RoundResult.WIN, 200],  // a split 21 returns 2x the bet
    [second, RoundResult.LOSE, 0],  // soft 16 loses to 19
  ]);
  assert.equal(wallet.getBalance(), 1000);
});

test('wagers use whole chips and stay within table limits', () => {
  const cashier = buildCashier({ minBet: 10, maxBet: 500 });
  const wallet = new Wallet(1000);
  assert.equal(cashier.checkBet(wallet, 5), 'The minimum bet is 10 chips.');
  assert.equal(cashier.checkBet(wallet, 600), 'The maximum bet is 500 chips.');
  assert.equal(cashier.checkBet(wallet, 10.5), 'A bet must use a positive whole number of chips.');
  assert.equal(cashier.checkBet(wallet, -10), 'A bet must use a positive whole number of chips.');
  assert.equal(cashier.checkBet(wallet, '100'), 'A bet must use a positive whole number of chips.');
  assert.equal(cashier.checkBet(wallet, 500), null);
  assert.equal(cashier.placeBet(wallet, new FakeHand(), 5), false);
  assert.equal(wallet.getBalance(), 1000);
});

test('each hand can hold one wager', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(1000);
  const h       = new FakeHand();
  assert.equal(cashier.placeBet(wallet, h, 100), true);
  assert.equal(cashier.placeBet(wallet, h, 100), false);
  assert.equal(wallet.getBalance(), 900);
});

test('double down needs two cards, sufficient chips and one use', () => {
  const cashier    = buildCashier();
  const rich       = new Wallet(1000);
  const threeCards = makeBetHand(cashier, rich, 100, '2', '3', '4');
  assert.equal(cashier.doubleDown(threeCards), false);

  const twoCards = makeBetHand(cashier, rich, 100, '5', '6');
  assert.equal(cashier.doubleDown(twoCards), true);
  assert.equal(cashier.doubleDown(twoCards), false);

  const poor = new Wallet(150);
  const poorHand = makeBetHand(cashier, poor, 100, '5', '6');
  assert.equal(cashier.doubleDown(poorHand), false);
  assert.equal(poor.getBalance(), 50);

  assert.equal(cashier.doubleDown(new FakeHand()), false); // this hand has no wager
});

test('split needs a pair, sufficient chips and one use', () => {
  const cashier = buildCashier();
  const wallet = new Wallet(1000);

  const notPair = makeBetHand(cashier, wallet, 100, '8', '9');
  assert.equal(cashier.split(notPair, new FakeHand()), false);

  const pair = makeBetHand(cashier, wallet, 100, '8', '8');
  assert.equal(cashier.split(pair, pair), false); // cannot split a hand into itself
  const other = new FakeHand();
  assert.equal(cashier.split(pair, other), true);
  other.addCard(new FakeCard('8'));
  other.addCard(new FakeCard('8'));
  assert.equal(cashier.split(other, new FakeHand()), false); // another split is disallowed

  const poor = new Wallet(100);
  const poorPair = makeBetHand(cashier, poor, 100, '8', '8');
  assert.equal(cashier.split(poorPair, new FakeHand()), false);
  assert.equal(poor.getBalance(), 0);
});

test('refunds return all wagers and empty the table', () => {
  const cashier = buildCashier();
  const a       = new Wallet(1000);
  const b       = new Wallet(1000);
  cashier.placeBet(a, new FakeHand(), 100);
  cashier.placeBet(b, new FakeHand(), 50);
  assert.equal(cashier.refundAll(), 150);
  assert.equal(a.getBalance(), 1000);
  assert.equal(b.getBalance(), 1000);
  assert.deepEqual(cashier.payEveryone(hand('10', '8')), []);
});

test('invalid arguments raise errors instead of returning false', () => {
  const cashier = buildCashier();
  assert.throws(() => cashier.placeBet({ balance: 100 }, new FakeHand(), 10), TypeError);
  assert.throws(() => cashier.placeBet(new Wallet(100), null, 10), TypeError);
  assert.throws(() => buildCashier({ minBet: 100, maxBet: 10 }), RangeError);
  assert.throws(() => buildCashier({ blackjackPayout: 2 }), RangeError);
});

test('wallet observers hear about every balance change', () => {
  // observer that saves wallet updates
  class Recorder extends Observer {
    events = [];
    handleNotification(event) { this.events.push(event); }
  }
  const wallet = new Wallet(1000);
  const recorder = new Recorder();
  wallet.addObserver(recorder);

  const cashier = buildCashier();
  const h = makeBetHand(cashier, wallet, 100, '10', '9');
  cashier.payEveryone(hand('10', '8'));

  assert.deepEqual(recorder.events, [
    { change: -100, balance: 900, reason: 'bet' },
    { change: 200, balance: 1100, reason: RoundResult.WIN },
  ]);
  assert.ok(Object.isFrozen(recorder.events[0]));

  wallet.removeObserver(recorder);
  wallet.add(5);
  assert.equal(recorder.events.length, 2);
  assert.throws(() => wallet.addObserver(() => {}), TypeError);
});

test('wallets reject overdrafts and fractional chips', () => {
  const wallet = new Wallet(10);
  assert.equal(wallet.remove(20), false);
  assert.equal(wallet.getBalance(), 10);
  assert.throws(() => wallet.add(0.5), RangeError);
  assert.throws(() => wallet.remove(-5), RangeError);
  assert.throws(() => new Wallet(-1), RangeError);
});

test('bet wrappers can be nested', () => {
  const h     = new FakeHand();
  const plain = new Bet(new Wallet(0), h, 100);
  const both  = new DoubleDownBet(new SplitHandBet(plain));
  assert.equal(both.getAmount(), 200);
  assert.equal(both.wasSplit(), true);
  assert.equal(both.isDoubled(), true);
  assert.equal(both.getHand(), h);
  assert.throws(() => new DoubleDownBet(both), /already been doubled/);
});

test('the bet table iterates and keeps split wagers together', () => {
  const wallet = new Wallet(0);
  const [h1, h2, h3] = [new FakeHand(), new FakeHand(), new FakeHand()];
  const table = new TableBets();
  const b1 = new Bet(wallet, h1, 10);
  table.add(b1);
  table.add(new Bet(wallet, h2, 20));
  table.add(new Bet(wallet, h3, 30), b1);
  const order = [];
  for (const bet of table) order.push(bet.getAmount());
  assert.deepEqual(order, [10, 30, 20]);
  assert.equal(table.size, 3);
  assert.throws(() => table.add(new Bet(wallet, h1, 5)), /already has a bet/);
});

test('a hand cannot bet after cards arrive', () => {
  const cashier = buildCashier();
  const wallet = new Wallet(1000);
  assert.equal(cashier.placeBet(wallet, hand('10', '9'), 100), false);
  assert.equal(wallet.getBalance(), 1000);
});

test('splitting requires a fresh hand', () => {
  const cashier = buildCashier();
  const wallet  = new Wallet(1000);
  const pair    = makeBetHand(cashier, wallet, 100, '8', '8');
  assert.equal(cashier.split(pair, hand('10')), false);
  assert.equal(wallet.getBalance(), 900);
});

test('a non-hand is rejected before debiting chips', () => {
  const cashier = buildCashier();
  const wallet = new Wallet(1000);
  assert.throws(() => cashier.placeBet(wallet, {}, 100), TypeError);
  assert.equal(wallet.getBalance(), 1000);
});

test('a failing observer cannot interrupt a wager or payout', (t) => {
  t.mock.method(console, 'error', () => {});
  // observer that throws whenever it hears an update
  class Broken extends Observer {
    handleNotification() { throw new Error('display failed'); }
  }
  const cashier = buildCashier();
  const wallet = new Wallet(1000);
  wallet.addObserver(new Broken());
  makeBetHand(cashier, wallet, 100, '10', '9');
  const [payment] = cashier.payEveryone(hand('10', '8'));
  assert.equal(payment.paid, 200);
  assert.equal(wallet.getBalance(), 1100);
  assert.deepEqual(cashier.payEveryone(hand('10', '8')), []); // the same wager cannot be paid again
  assert.equal(console.error.mock.callCount(), 2);
});

test('wallet rejects balances beyond its safe limit', () => {
  const wallet = new Wallet(Number.MAX_SAFE_INTEGER);
  assert.throws(() => wallet.add(1), RangeError);
  assert.equal(wallet.getBalance(), Number.MAX_SAFE_INTEGER);
});
