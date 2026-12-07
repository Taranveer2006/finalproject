// Blackjack Money - Bet Table

import { Wager } from './wagers.js';

// iterator - use for (const bet of tableBets)
export class TableBets {
  // preserve seating order; place a split hand beside its original
  #bets = [];

  get size() {
    return this.#bets.length;
  }

  findByHand(hand) {
    return this.#bets.find((bet) => hand === bet.getHand());
  }

  // append to the table or insert directly after another bet
  add(bet, after) {
    if (!(bet instanceof Wager)) throw new TypeError('Only Wagers can be added to TableBets.');
    if (this.findByHand(bet.getHand())) throw new Error('This hand already has a bet.');
    const index = after === undefined ? -1 : this.#bets.indexOf(after);
    if (after !== undefined && index === -1) throw new Error('The after bet is not on this table.');
    this.#bets.splice(index === -1 ? this.#bets.length : index + 1, 0, bet);
  }

  // replace a bet with a wrapper for the same hand
  replace(oldBet, newBet) {
    const index = this.#bets.indexOf(oldBet);
    if (index === -1) throw new Error('The bet is not on this table.');
    if (newBet.getHand() !== oldBet.getHand()) {
      throw new Error('A replacement must keep the original hand.');
    }
    this.#bets[index] = newBet;
  }

  // remove a wager from the table; return false if it is absent
  remove(bet) {
    const index = this.#bets.indexOf(bet);
    if (index === -1) return false;
    this.#bets.splice(index, 1);
    return true;
  }

  clear() {
    this.#bets = [];
  }

  // iterate over a snapshot so changes do not affect this pass
  [Symbol.iterator]() {
    const snapshot = [...this.#bets];
    return snapshot[Symbol.iterator]();
  }
}
