// Blackjack Money - Payout Strategies

import { mustOverride, preventDirectNew } from '../shared/abstract.js';
import { RoundResult } from '../shared/enums.js';
import { assertChipAmount } from './chips.js';

// abstract - share payout logic, customize blackjack winnings
export class PayoutRule {
  constructor() {
    preventDirectNew(new.target, PayoutRule);
  }

  // total chips returned: WIN 2x, BLACKJACK bet plus win, PUSH bet, LOSE/BUST 0
  payoutFor(amt, result) {
    assertChipAmount(amt, 'A bet');
    switch (result) {
      case RoundResult.WIN:       return 2 * amt;
      case RoundResult.BLACKJACK: return amt + this.blackjackWinnings(amt);
      case RoundResult.PUSH:      return amt;
      case RoundResult.LOSE:
      case RoundResult.BUST:      return 0;
      default:
        throw new RangeError(`Unknown round result: ${result}`);
    }
  }

  // amount won beyond the original bet
  blackjackWinnings(amt) {
    return mustOverride(this, 'blackjackWinnings');
  }
}

// 3:2 winnings are floor(amt * 3 / 2)
export class ThreeToTwo extends PayoutRule {
  blackjackWinnings(amt) {
    return Math.floor((3 * amt) / 2);
  }
}

// 6:5 winnings are floor(amt * 6 / 5)
export class SixToFive extends PayoutRule {
  blackjackWinnings(amt) {
    return Math.floor((6 * amt) / 5);
  }
}
