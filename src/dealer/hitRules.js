// Blackjack Dealer - Dealer Hit Rules

import { mustOverride, preventDirectNew } from '../shared/abstract.js';

export const DEALER_STANDS_ON = 17;

// abstract - decides when the dealer takes another card
export class DealerHitRule {
  constructor() {
    preventDirectNew(new.target, DealerHitRule);
  }

  shouldHit(hand) {
    mustOverride(this, 'shouldHit');
  }
}

// standard: hit below the cutoff and stand at or above it
export class StandOnAll17 extends DealerHitRule {
  #standThreshold;

  constructor(standThreshold = DEALER_STANDS_ON) {
    super();
    if (
      !Number.isInteger(standThreshold)
      || standThreshold < 2
      || standThreshold > 21
    ) {
      throw new RangeError('standThreshold must be an integer from 2 through 21.');
    }
    this.#standThreshold = standThreshold;
  }

  getStandThreshold() {
    return this.#standThreshold;
  }

  shouldHit(hand) {
    return hand.getValue() < this.#standThreshold;
  }
}

// soft 17 also draws (an ace counts as 11, as in A + 6)
export class HitSoft17 extends DealerHitRule {
  shouldHit(hand) {
    const total = hand.getValue();
    return total < DEALER_STANDS_ON
      || (total === DEALER_STANDS_ON && hand.isSoft());
  }
}
