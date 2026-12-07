// Blackjack Cards - Shoe of Cards

import { Card, RANKS, SUITS } from './Card.js';

export const CARDS_PER_DECK = 52;

// one or more standard 52-card decks
// random is any function returning a number in [0, 1); tests pass a fixed one
export class Deck {
  #cards = [];
  #random;
  #numDecks;

  constructor({ numDecks = 1, random = Math.random } = {}) {
    if (!Number.isInteger(numDecks) || numDecks < 1 || numDecks > 8) {
      throw new RangeError('numDecks must be a whole number from 1 through 8.');
    }
    if (typeof random !== 'function') throw new TypeError('random must be a function.');
    this.#numDecks = numDecks;
    this.#random = random;
    this.reset();
  }

  // refill with every card face up, in suit and rank order (not shuffled)
  reset() {
    this.#cards = [];
    for (let deck = 0; deck < this.#numDecks; deck++) {
      for (const suit of SUITS) {
        for (const rank of RANKS) this.#cards.push(new Card(rank, suit));
      }
    }
  }

  // Fisher-Yates shuffle: every order is equally likely
  shuffle() {
    for (let i = this.#cards.length - 1; i > 0; i--) {
      const j = Math.floor(this.#random() * (i + 1));
      [this.#cards[i], this.#cards[j]] = [this.#cards[j], this.#cards[i]];
    }
    return this;
  }

  // take the top card; returns null when the deck is empty (Dealer checks for this)
  draw() {
    return this.#cards.pop() ?? null;
  }

  cardsRemaining() {
    return this.#cards.length;
  }

  // a new shuffled deck in one call
  static shuffled(options = {}) {
    return new Deck(options).shuffle();
  }
}
