// Blackjack Dealer - House Builder

import { Dealer } from './dealer/Dealer.js';
import { HitSoft17, StandOnAll17 } from './dealer/hitRules.js';
import { Cashier } from './money/Cashier.js';
import { SixToFive, ThreeToTwo } from './money/payoutRules.js';

// fill in omitted rules; the betting limits are sample values
export const DEFAULT_RULES = Object.freeze({
  minBet: 10,
  maxBet: 500,
  dealerHitsSoft17: false,
  blackjackPayout: 1.5,
});

// factory method - subclasses can replace createHitRule and createPayoutRule
export class HouseFactory {
  createDealer(hand, rules = {}) {
    return new Dealer(hand, this.createHitRule(fillRules(rules)));
  }

  createCashier(rules = {}) {
    const completeRules = fillRules(rules);
    return new Cashier(completeRules, this.createPayoutRule(completeRules));
  }

  createHitRule(rules) {
    if (rules.dealerHitsSoft17) return new HitSoft17();
    return new StandOnAll17();
  }

  // unknown payout values throw RangeError
  createPayoutRule(rules) {
    switch (rules.blackjackPayout) {
      case 1.5: return new ThreeToTwo();
      case 1.2: return new SixToFive();
      default:
        throw new RangeError(
          `blackjackPayout must be 1.5 (3:2) or 1.2 (6:5). Received: ${rules.blackjackPayout}`,
        );
    }
  }
}

function fillRules(rules) {
  return { ...DEFAULT_RULES, ...rules };
}
