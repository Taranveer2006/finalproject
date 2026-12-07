// Blackjack Dealer - Card Holder

import { mustOverride, preventDirectNew } from '../shared/abstract.js';

// abstract - common base for a player or dealer with a hand
// hand must offer addCard, getCards, getValue, isSoft, isBust, isBlackjack and clear
export class Participant {
  #name;
  #hand;

  constructor(name, hand) {
    preventDirectNew(new.target, Participant);
    if (typeof name !== 'string' || name.trim().length === 0) {
      throw new TypeError('Give each participant a non-empty name.');
    }
    if (hand == null) throw new TypeError('A participant needs a Hand.');
    this.#name = name;
    this.#hand = hand;
  }

  getName() {
    return this.#name;
  }

  receiveCard(card) {
    this.#hand.addCard(card);
  }

  getHand() {
    return this.#hand;
  }

  resetHand() {
    this.#hand.clear();
  }

  // has this player finished the round?
  isTurnOver() {
    mustOverride(this, 'isTurnOver');
  }
}
