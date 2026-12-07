// Blackjack Players - Seated Player

import { Participant } from '../dealer/Participant.js';
import { Hand } from '../cards/Hand.js';
import { Wallet } from '../money/Wallet.js';

export const STARTING_CHIPS = 1000;

// a table player has a name, seat, chip Wallet and Hand (multiple hands after a split)
// BotPlayer (SCRUM-51) can extend this class
export class Player extends Participant {
  #id;
  #wallet;
  #hands;
  #seatNumber = null;
  #waitingForNextRound = false;

  constructor({ id, name, wallet = new Wallet(STARTING_CHIPS), hand = new Hand() }) {
    super(name, hand);
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new TypeError('Give each player a non-empty id.');
    }
    if (!(wallet instanceof Wallet)) throw new TypeError('A Player needs a Wallet.');
    this.#id = id;
    this.#wallet = wallet;
    this.#hands = [hand];
  }

  // this round's hands in play order; getHand() always returns the first
  getHands() { return [...this.#hands]; }

  // insert a split hand directly after its source hand
  addHandAfter(hand, newHand) {
    const index = this.#hands.indexOf(hand);
    if (index === -1) throw new Error(`${this.getName()} does not hold that hand.`);
    if (newHand == null || this.#hands.includes(newHand)) throw new TypeError('addHandAfter() needs a new hand.');
    this.#hands.splice(index + 1, 0, newHand);
  }

  // clear the first hand and remove split hands for the next round
  resetHand() {
    super.resetHand();
    this.#hands = [this.getHand()];
  }

  getId() { return this.#id; }

  getWallet() { return this.#wallet; }

  isBot() { return false; }
  // SCRUM-66: BotPlayer (SCRUM-51) must override isBot()
  // to return true so automatic endgame detection excludes bots.

  // 0-based seat index, or null when not seated; BlackjackGame sets this
  getSeatNumber() { return this.#seatNumber; }

  sitAt(seatNumber) { this.#seatNumber = seatNumber; }

  leaveSeat() { this.#seatNumber = null; }

  // true for someone who joined during a round; they sit out until the next deal (SCRUM-29)
  isWaitingForNextRound() { return this.#waitingForNextRound; }

  setWaitingForNextRound(waiting) { this.#waitingForNextRound = waiting === true; }

  // 21 or a bust ends the first hand's turn; BlackjackGame handles Stand, Double and split hands
  isTurnOver() {
    const hand = this.getHand();
    return hand.isBust() || hand.getValue() === 21;
  }
}
