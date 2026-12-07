// Blackjack Shared - Round Results

// WIN returns 2x, BLACKJACK returns the bet plus winnings, PUSH returns the bet
// BUST loses even when the dealer also goes over 21
export const RoundResult = Object.freeze({
  WIN: 'WIN',
  LOSE: 'LOSE',
  PUSH: 'PUSH',
  BLACKJACK: 'BLACKJACK',
  BUST: 'BUST',
});
