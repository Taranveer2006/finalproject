// Blackjack Money - Chip Wallet

import { Subject } from '../shared/observer.js';
import { assertChipAmount, isChipAmount } from './chips.js';

// one player's chip balance; notifies observers whenever it changes
// event fields: change, balance, reason
export class Wallet extends Subject {
  #balance;

  constructor(startingChips = 0) {
    super();
    assertChipAmount(startingChips, 'Starting chips', { allowZero: true });
    this.#balance = startingChips;
  }

  getBalance() {
    return this.#balance;
  }

  canAfford(amt) {
    return isChipAmount(amt) && this.#balance >= amt;
  }

  // throws RangeError for an invalid amount or a balance outside the safe range
  add(amt, reason = '') {
    assertChipAmount(amt, 'Added chips');
    if (Number.isSafeInteger(this.#balance + amt)) {
      this.#balance += amt;
      this.notifyObservers({ change: amt, balance: this.#balance, reason });
      return;
    }
    throw new RangeError('The chip balance would be too large to store exactly.');
  }

  // returns false without changing the balance when funds are short
  remove(amt, reason = '') {
    assertChipAmount(amt, 'Removed chips');
    if (amt <= this.#balance) {
      this.#balance -= amt;
      this.notifyObservers({ change: -amt, balance: this.#balance, reason });
      return true;
    }
    return false;
  }
}
