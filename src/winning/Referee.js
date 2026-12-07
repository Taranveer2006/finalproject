// Blackjack Winning - Round Judge

import { RoundResult } from '../shared/enums.js';

// singleton - has no state, so every room can share it
export class Referee {
  static #instance = null;
  static #building = false;

  // call Referee.getInstance()
  constructor() {
    if (Referee.#building) return;
    throw new TypeError('Referee can only be created with Referee.getInstance().');
  }

  static getInstance() {
    if (Referee.#instance !== null) return Referee.#instance;
    Referee.#building = true;
    try {
      Referee.#instance = Object.freeze(new Referee());
    } finally {
      Referee.#building = false;
    }
    return Referee.#instance;
  }

  // first applicable outcome: bust, both blackjacks, player blackjack, dealer blackjack,
  // dealer bust, then compare totals
  // split hands do not count as blackjack; pass wasSplit: true
  decide(playerHand, dealerHand, { wasSplit = false } = {}) {
    if (playerHand.isBust()) return RoundResult.BUST;

    const playerBJ = !wasSplit && playerHand.isBlackjack();
    const dealerBJ = dealerHand.isBlackjack();

    if (playerBJ && dealerBJ) return RoundResult.PUSH;
    if (playerBJ) return RoundResult.BLACKJACK;
    if (dealerBJ) return RoundResult.LOSE;
    if (dealerHand.isBust()) return RoundResult.WIN;

    const playerValue = playerHand.getValue();
    const dealerValue = dealerHand.getValue();
    if (playerValue > dealerValue) return RoundResult.WIN;
    if (playerValue < dealerValue) return RoundResult.LOSE;
    return RoundResult.PUSH;
  }
}
