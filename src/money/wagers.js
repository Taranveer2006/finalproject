// Blackjack Money - Bet Wrappers

import { mustOverride, preventDirectNew } from '../shared/abstract.js';
import { assertChipAmount } from './chips.js';
import { Wallet } from './Wallet.js';

// decorators extend Wager through BetDecorator into DoubleDownBet or SplitHandBet
// wrappers may nest: DoubleDownBet(SplitHandBet(Bet))

// abstract - represents chips committed to one hand
export class Wager {
  constructor() {
    preventDirectNew(new.target, Wager);
  }

  getAmount() {
    return mustOverride(this, 'getAmount');
  }

  getHand() {
    return mustOverride(this, 'getHand');
  }

  // wallet that placed this bet and receives its payout
  getWallet() {
    return mustOverride(this, 'getWallet');
  }

  isDoubled() {
    return mustOverride(this, 'isDoubled');
  }

  // whether this hand came from a split
  wasSplit() {
    return mustOverride(this, 'wasSplit');
  }
}

// basic bet - concrete component
export class Bet extends Wager {
  #wallet;
  #hand;
  #amount;

  constructor(wallet, hand, amount) {
    super();
    if (!(wallet instanceof Wallet)) throw new TypeError('A Bet requires a Wallet.');
    if (hand == null) throw new TypeError('A Bet requires a Hand.');
    assertChipAmount(amount, 'A bet');
    this.#wallet  = wallet;
    this.#hand    = hand;
    this.#amount  = amount;
  }

  getAmount() { return this.#amount; }
  getHand() { return this.#hand; }
  getWallet() { return this.#wallet; }
  isDoubled() { return false; }
  wasSplit() { return false; }
}

// abstract - forwards every call to its inner wager
export class BetDecorator extends Wager {
  #inner;

  constructor(inner) {
    super();
    preventDirectNew(new.target, BetDecorator);
    if (!(inner instanceof Wager)) throw new TypeError('Wrap a Wager with BetDecorator.');
    this.#inner = inner;
  }

  // available to child decorators
  getInner() { return this.#inner; }

  getAmount() { return this.#inner.getAmount(); }
  getHand() { return this.#inner.getHand(); }
  getWallet() { return this.#inner.getWallet(); }
  isDoubled() { return this.#inner.isDoubled(); }
  wasSplit() { return this.#inner.wasSplit(); }
}

// double the inner amount; a bet can be doubled once
export class DoubleDownBet extends BetDecorator {
  constructor(inner) {
    super(inner);
    if (inner.isDoubled()) throw new Error('This bet has already been doubled.');
  }

  getAmount() { return 2 * this.getInner().getAmount(); }
  isDoubled() { return true; }
}

// wager for a hand created from a pair; it cannot be blackjack
export class SplitHandBet extends BetDecorator {
  wasSplit() { return true; }
}
