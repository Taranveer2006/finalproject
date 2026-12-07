// Blackjack Dealer - House Dealer

import { Participant } from './Participant.js';
import { DealerHitRule } from './hitRules.js';

// follows one fixed house rule and makes no choices
// cards need isFaceUp() and flip(); a deck needs draw()
export class Dealer extends Participant {
  #strategy;

  // use HouseFactory.createDealer
  constructor(hand, hitRule, name = 'Dealer') {
    super(name, hand);
    if (!(hitRule instanceof DealerHitRule)) {
      throw new TypeError('Give a Dealer a DealerHitRule, for example new StandOnAll17().');
    }
    this.#strategy = hitRule;
  }

  // keep this card face down while dealing
  receiveHoleCard(card) {
    if (!card.isFaceUp()) {
      this.receiveCard(card);
      return;
    }
    card.flip();
    this.receiveCard(card);
  }

  hasHiddenCard() {
    return this.getHand().getCards().some((card) => card.isFaceUp() === false);
  }

  revealHoleCard() {
    for (const card of this.getHand().getCards()) {
      if (card.isFaceUp()) continue;
      card.flip();
    }
  }

  // return null when a card remains face down
  getShownTotal() {
    if (this.hasHiddenCard()) return null;
    return this.getHand().getValue();
  }

  shouldHit() {
    return this.#strategy.shouldHit(this.getHand());
  }

  isTurnOver() {
    if (this.hasHiddenCard()) return false;
    return !this.shouldHit();
  }

  // show the hidden card, then draw until the rule stops; an empty deck throws Error
  playTurn(deck) {
    this.revealHoleCard();
    while (this.shouldHit()) {
      const nextCard = deck.draw();
      if (nextCard == null) {
        throw new Error('No cards remain in the deck for the dealer turn.');
      }
      if (nextCard.isFaceUp() === false) nextCard.flip();
      this.receiveCard(nextCard);
    }
  }
}
