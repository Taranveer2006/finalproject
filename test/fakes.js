// Blackjack Tests - Stand-In Classes

// lightweight substitutes for the project's Card, Hand and Deck

const VALUES = { A: 11, J: 10, Q: 10, K: 10 };

// test card with a face-up or face-down state
export class FakeCard {
  #faceUp = true;

  // ranks: A, 2 through 10, J, Q or K
  constructor(rank) {
    this.rank = rank;
  }

  getValue() { return VALUES[this.rank] ?? Number(this.rank); }
  isAce() { return this.rank === 'A'; }
  isFaceUp() { return this.#faceUp; }
  flip() { this.#faceUp = this.#faceUp === false; }
}

// test hand that scores aces using blackjack rules
export class FakeHand {
  #cards = [];

  addCard(card) { this.#cards.push(card); }
  getCards() { return [...this.#cards]; }
  clear() { this.#cards = []; }

  // count aces as 11 until the hand would go over 21
  getValue() {
    let sum = 0;
    let aceCount = 0;
    for (const card of this.#cards) {
      sum += card.getValue();
      if (card.isAce()) ++aceCount;
    }
    while (sum > 21 && aceCount > 0) {
      sum -= 10;
      --aceCount;
    }
    return sum;
  }

  isSoft() {
    const hardTotal = this.#cards.reduce(
      (sum, card) => sum + (card.isAce() ? 1 : card.getValue()),
      0,
    );
    return this.#cards.some((card) => card.isAce()) && hardTotal + 10 <= 21;
  }

  isBust() { return this.getValue() > 21; }
  isBlackjack() { return this.#cards.length === 2 && this.getValue() === 21; }
  canSplit() {
    return this.#cards.length === 2 && this.#cards[0].rank === this.#cards[1].rank;
  }
}

// test deck that deals ranks in order, first entry first
export class FakeDeck {
  #cards;

  constructor(ranks) {
    this.#cards = ranks.map((rank) => new FakeCard(rank));
  }

  draw() { return this.#cards.shift(); }
  cardsRemaining() { return this.#cards.length; }
}

// create a hand from ranks, such as hand('A', '9')
export function hand(...ranks) {
  const result = new FakeHand();
  for (const rank of ranks) result.addCard(new FakeCard(rank));
  return result;
}
