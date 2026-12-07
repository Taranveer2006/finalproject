// Blackjack Money - Table Cashier

import { Referee } from '../winning/Referee.js';
import { isChipAmount } from './chips.js';
import { PayoutRule } from './payoutRules.js';
import { TableBets } from './TableBets.js';
import { Bet, DoubleDownBet, SplitHandBet } from './wagers.js';
import { Wallet } from './Wallet.js';

// handles the chips at one table; callers supply wallets, hands and amounts
// invalid game choices return false without changes; bad inputs throw
// payEveryone rows contain: hand, wallet, bet, result, paid
export class Cashier {
  #minBet;
  #maxBet;
  #payoutRule;
  #referee;
  #bets = new TableBets();

  // create through HouseFactory.createCashier
  constructor({ minBet, maxBet }, payoutRule, referee = Referee.getInstance()) {
    if (!isChipAmount(minBet) || !isChipAmount(maxBet) || minBet > maxBet) {
      throw new RangeError(
        'minBet and maxBet must be positive whole chips, and minBet cannot exceed maxBet.',
      );
    }
    if (!(payoutRule instanceof PayoutRule)) {
      throw new TypeError('A Cashier requires a PayoutRule, such as new ThreeToTwo().');
    }
    this.#minBet     = minBet;
    this.#maxBet     = maxBet;
    this.#payoutRule = payoutRule;
    this.#referee    = referee;
  }

  getMinBet() { return this.#minBet; }

  getMaxBet() { return this.#maxBet; }

  // return a player message, or null when the amount is allowed
  checkBet(wallet, amt) {
    requireWallet(wallet);
    if (!isChipAmount(amt)) return 'A bet must use a positive whole number of chips.';
    if (amt < this.#minBet) return `The minimum bet is ${this.#minBet} chips.`;
    if (amt > this.#maxBet) return `The maximum bet is ${this.#maxBet} chips.`;
    if (!wallet.canAfford(amt)) return `Your balance is ${wallet.getBalance()} chips.`;
    return null;
  }

  // debit the wallet now; fail if the bet, hand or cards make betting invalid
  placeBet(wallet, hand, amt) {
    requireHand(hand);
    if (
      this.checkBet(wallet, amt) !== null
      || this.hasBet(hand)
      || hand.getCards().length > 0
    ) {
      return false;
    }
    // construct before moving chips so invalid wagers cannot debit the wallet
    const bet = new Bet(wallet, hand, amt);
    wallet.remove(amt, 'bet');
    this.#bets.add(bet);
    return true;
  }

  // withdraw a wager before cards are dealt; return refunded chips, or 0 if absent
  cancelBet(hand) {
    const bet = this.#bets.findByHand(hand);
    if (bet === undefined || hand.getCards().length > 0) return 0;
    this.#bets.remove(bet);
    bet.getWallet().add(bet.getAmount(), 'refund');
    return bet.getAmount();
  }

  hasBet(hand) {
    return this.#bets.findByHand(hand) !== undefined;
  }

  // report zero when no wager is attached to the hand
  getBet(hand) {
    return this.#bets.findByHand(hand)?.getAmount() ?? 0;
  }

  // requires two cards, an undoubled bet, and enough chips for another amount
  canDoubleDown(hand) {
    const bet = this.#bets.findByHand(hand);
    return bet !== undefined
      && !bet.isDoubled()
      && hand.getCards().length === 2
      && bet.getWallet().canAfford(bet.getAmount());
  }

  doubleDown(hand) {
    if (!this.canDoubleDown(hand)) return false;
    const bet = this.#bets.findByHand(hand);
    bet.getWallet().remove(bet.getAmount(), 'double down');
    this.#bets.replace(bet, new DoubleDownBet(bet));
    return true;
  }

  // requires a pair that is neither split nor doubled, plus enough chips
  canSplit(hand) {
    const bet = this.#bets.findByHand(hand);
    return bet !== undefined
      && !bet.isDoubled()
      && !bet.wasSplit()
      && hand.canSplit()
      && bet.getWallet().canAfford(bet.getAmount());
  }

  // call before moving the second card to newHand; this checks the pair is intact
  split(hand, newHand) {
    requireHand(newHand);
    if (
      newHand === hand
      || this.hasBet(newHand)
      || newHand.getCards().length > 0
      || !this.canSplit(hand)
    ) {
      return false;
    }
    const bet       = this.#bets.findByHand(hand);
    const wallet    = bet.getWallet();
    const firstBet  = new SplitHandBet(bet);
    const secondBet = new SplitHandBet(new Bet(wallet, newHand, bet.getAmount()));

    wallet.remove(bet.getAmount(), 'split');
    this.#bets.replace(bet, firstBet);
    this.#bets.add(secondBet, firstBet);
    return true;
  }

  // decide each hand, pay out, and empty the table after dealer.playTurn
  payEveryone(dealerHand) {
    requireHand(dealerHand);

    // calculate all outcomes first so errors leave the table untouched
    const results = [];
    for (const bet of this.#bets) {
      const outcome = this.#referee.decide(
        bet.getHand(),
        dealerHand,
        { wasSplit: bet.wasSplit() },
      );
      const payment = this.#payoutRule.payoutFor(bet.getAmount(), outcome);
      results.push({
        hand: bet.getHand(),
        wallet: bet.getWallet(),
        bet: bet.getAmount(),
        result: outcome,
        paid: payment,
      });
    }

    // remove the bets before paying, preventing a second payout
    this.#bets.clear();

    for (const entry of results) {
      if (entry.paid > 0) entry.wallet.add(entry.paid, entry.result);
    }
    return results;
  }

  // return each wager and report the combined amount
  refundAll() {
    let chipsReturned = 0;
    for (const bet of this.#bets) {
      bet.getWallet().add(bet.getAmount(), 'refund');
      chipsReturned += bet.getAmount();
    }
    this.#bets.clear();
    return chipsReturned;
  }
}

function requireWallet(wallet) {
  if (!(wallet instanceof Wallet)) throw new TypeError('A Wallet is required.');
}

const REQUIRED_HAND_METHODS = [
  'addCard', 'getCards', 'getValue', 'isBust', 'isBlackjack', 'canSplit',
];

function requireHand(hand) {
  const valid = hand != null
    && REQUIRED_HAND_METHODS.every((method) => typeof hand[method] === 'function');
  if (!valid) {
    throw new TypeError(`A Hand must provide ${REQUIRED_HAND_METHODS.join(', ')}.`);
  }
}
