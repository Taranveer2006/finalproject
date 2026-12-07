// Blackjack Cards - Hand of Cards

export const BLACKJACK = 21;

// the cards one participant holds
// Participant, Dealer, Cashier and Referee use these methods
export class Hand {
  #cards = [];

  addCard(card) {
    if (card == null) throw new TypeError('addCard() needs a card.');
    this.#cards.push(card);
  }

  // a copy, so callers cannot change the hand by editing the array
  getCards() {
    return [...this.#cards];
  }

  size() {
    return this.#cards.length;
  }

  clear() {
    this.#cards = [];
  }

  // aces count as 11 until that would go over 21, then each drops to 1
  // includes face-down cards; use getVisibleValue() for what players may see
  getValue() {
    return scoreCards(this.#cards);
  }

  // total of the face-up cards only
  getVisibleValue() {
    return scoreCards(this.#cards.filter((card) => card.isFaceUp()));
  }

  hasHiddenCard() {
    return this.#cards.some((card) => !card.isFaceUp());
  }

  // an ace is still being counted as 11, as in A + 6 = soft 17
  isSoft() {
    let hardTotal = 0;
    let hasAce = false;
    for (const card of this.#cards) {
      hardTotal += card.isAce() ? 1 : card.getValue();
      if (card.isAce()) hasAce = true;
    }
    return hasAce && hardTotal + 10 <= BLACKJACK;
  }

  isBust() {
    return this.getValue() > BLACKJACK;
  }

  // 21 with the first two cards
  isBlackjack() {
    return this.#cards.length === 2 && this.getValue() === BLACKJACK;
  }

  // two cards of the same rank, such as 8 and 8 (a 10 and a King do not count)
  canSplit() {
    return this.#cards.length === 2 && this.#cards[0].rank === this.#cards[1].rank;
  }

  // text such as "K♠ 7♦"; face-down cards show as "??"
  toString() {
    return this.#cards.map((card) => (card.isFaceUp() ? card.toString() : '??')).join(' ');
  }
}

function scoreCards(cards) {
  let total = 0;
  let acesAsEleven = 0;
  for (const card of cards) {
    total += card.getValue();
    if (card.isAce()) acesAsEleven++;
  }
  while (total > BLACKJACK && acesAsEleven > 0) {
    total -= 10;
    acesAsEleven--;
  }
  return total;
}
