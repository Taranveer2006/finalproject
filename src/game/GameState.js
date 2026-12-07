// Blackjack Game - Round Phases

export const GameState = Object.freeze({
  WAITING_FOR_PLAYERS: 'WAITING_FOR_PLAYERS', // wagering is open; the host deals after the first bet
  PLAYER_TURNS: 'PLAYER_TURNS',               // cards are out; players hit, stand, double or split
  DEALER_TURN: 'DEALER_TURN',                 // dealer reveals, draws, and settles wagers
  ROUND_OVER: 'ROUND_OVER',                   // results are visible; the host opens another round
  GAME_OVER: 'GAME_OVER',                     // the game is over; no more rounds
});

// actions allowed for the hand currently playing
export const PlayerAction = Object.freeze({
  HIT: 'hit',
  STAND: 'stand',
  DOUBLE: 'double',
  SPLIT: 'split',
});
