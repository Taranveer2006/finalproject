// Blackjack Cards - Playing Card

// suits in the same order as the rows of the card sprite sheet
export const Suit = Object.freeze({
  SPADES: 'SPADES',
  HEARTS: 'HEARTS',
  DIAMONDS: 'DIAMONDS',
  CLUBS: 'CLUBS',
});

// ranks in the same order as the columns of the card sprite sheet
export const Rank = Object.freeze({
  ACE: 'A',
  TWO: '2',
  THREE: '3',
  FOUR: '4',
  FIVE: '5',
  SIX: '6',
  SEVEN: '7',
  EIGHT: '8',
  NINE: '9',
  TEN: '10',
  JACK: 'J',
  QUEEN: 'Q',
  KING: 'K',
});

export const SUITS = Object.freeze(Object.values(Suit));
export const RANKS = Object.freeze(Object.values(Rank));

const SUIT_SYMBOLS = Object.freeze({
  SPADES: '♠',
  HEARTS: '♥',
  DIAMONDS: '♦',
  CLUBS: '♣',
});

const SUIT_NAMES = Object.freeze({
  SPADES: 'Spades',
  HEARTS: 'Hearts',
  DIAMONDS: 'Diamonds',
  CLUBS: 'Clubs',
});

const RANK_NAMES = Object.freeze({
  A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King',
});

// one card; an ace is worth 11 here and Hand lowers it to 1 when needed
// Dealer relies on isFaceUp() and flip()
export class Card {
  #rank;
  #suit;
  #faceUp;

  constructor(rank, suit, faceUp = true) {
    if (!RANKS.includes(rank)) {
      throw new RangeError(`Unknown rank: ${rank}. Use one of ${RANKS.join(', ')}.`);
    }
    if (!SUITS.includes(suit)) {
      throw new RangeError(`Unknown suit: ${suit}. Use one of ${SUITS.join(', ')}.`);
    }
    this.#rank = rank;
    this.#suit = suit;
    this.#faceUp = faceUp === true;
  }

  getRank() { return this.#rank; }

  getSuit() { return this.#suit; }

  // the same rank field the test fakes expose, so code written against them keeps working
  get rank() { return this.#rank; }

  getValue() {
    if (this.#rank === Rank.ACE) return 11;
    if (this.#rank === Rank.JACK || this.#rank === Rank.QUEEN || this.#rank === Rank.KING) return 10;
    return Number(this.#rank);
  }

  isAce() { return this.#rank === Rank.ACE; }

  isFaceUp() { return this.#faceUp; }

  flip() { this.#faceUp = !this.#faceUp; }

  // short text such as "K♠" or "10♥"
  toString() {
    return this.#rank + SUIT_SYMBOLS[this.#suit];
  }

  // spoken name such as "King of Spades", for screen readers
  getName() {
    return `${RANK_NAMES[this.#rank] ?? this.#rank} of ${SUIT_NAMES[this.#suit]}`;
  }

  // column and row of this card in ui/assets/cards.png
  getSpritePosition() {
    return { column: RANKS.indexOf(this.#rank), row: SUITS.indexOf(this.#suit) };
  }
}
