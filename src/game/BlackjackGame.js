// Blackjack Game - Table Controller

import { Deck } from '../cards/Deck.js';
import { Hand } from '../cards/Hand.js';
import { HouseFactory } from '../HouseFactory.js';
import { Player, STARTING_CHIPS } from '../players/Player.js';
import { GameState, PlayerAction } from './GameState.js';

export const MAX_SEATS = 5;

const NO_ACTIONS = Object.freeze({ hit: false, stand: false, double: false, split: false });

// one table: five seats, a dealer, a host, wagers and the current deck
// round order: wagers -> deal -> hands by seat -> dealer -> payouts -> next round
// invalid game choices return false and change nothing; bad inputs throw
export class BlackjackGame {
  #hostId;
  #seats;
  #dealer;
  #cashier;
  #deckFactory;
  #deck = null;
  #state = GameState.WAITING_FOR_PLAYERS;
  #round = []; // one record for each hand, ordered by play: { player, hand, done, doubled, result, bet, paid }
  #turn = -1;  // #round position of the active hand

  //end game fields
  #roundsCompleted = 0;
  #finalStandings = [];

  // deckFactory builds a fresh shuffled deck for every deal; tests pass a stacked deck
  constructor({
    hostId,
    dealer = new HouseFactory().createDealer(new Hand()),
    cashier = new HouseFactory().createCashier(),
    deckFactory = () => Deck.shuffled(),
    maxSeats = MAX_SEATS,
  }) {
    if (typeof hostId !== 'string' || hostId.trim().length === 0) {
      throw new TypeError('A game needs the id of its host player.');
    }
    if (!Number.isInteger(maxSeats) || maxSeats < 1) {
      throw new RangeError('maxSeats must be a whole number of at least 1.');
    }
    this.#hostId = hostId;
    this.#dealer = dealer;
    this.#cashier = cashier;
    this.#deckFactory = deckFactory;
    this.#seats = Array(maxSeats).fill(null);
  }

  getHostId() { return this.#hostId; }

  isHost(playerId) { return playerId === this.#hostId; }

  // hand the host role to another seated player, for example when the host leaves
  transferHost(playerId) {
    if (!this.getPlayer(playerId)) return false;
    this.#hostId = playerId;
    return true;
  }

  // a round is under way: new arrivals wait and the host cannot deal again yet
  isRoundInProgress() {
    return this.#state === GameState.PLAYER_TURNS || this.#state === GameState.DEALER_TURN;
  }

  getDealer() { return this.#dealer; }

  getCashier() { return this.#cashier; }

  getState() { return this.#state; }

  // a copy of the seats: a Player or null for each one
  getSeats() { return [...this.#seats]; }

  // seated players in seat order, which is also the dealing order
  getPlayers() { return this.#seats.filter((player) => player !== null); }

  getStandings() {
  const standings = this.getPlayers()
    .map((player) => ({
      name: player.getName(),
      balance: player.getWallet().getBalance(),
    }))
    .sort((a, b) => b.balance - a.balance);

  return standings.map((player, index) => ({
    ...player,
    rank: index + 1,
    isWinner: player.balance > 0 && player.balance === standings[0].balance,
  }));
}

  getPlayer(playerId) {
    return this.getPlayers().find((player) => player.getId() === playerId) ?? null;
  }

  // seat a player in the given seat, or the first empty one; returns the seat or -1 if full
  seatPlayer(player, seatNumber = this.#seats.indexOf(null)) {
    if (!(player instanceof Player)) throw new TypeError('Only a Player can take a seat.');
    if (this.getPlayer(player.getId())) throw new Error(`${player.getName()} is already seated.`);
    if (seatNumber === -1) return -1;
    if (!Number.isInteger(seatNumber) || seatNumber < 0 || seatNumber >= this.#seats.length) {
      throw new RangeError(`seatNumber must be from 0 through ${this.#seats.length - 1}.`);
    }
    if (this.#seats[seatNumber] !== null) return -1;
    this.#seats[seatNumber] = player;
    player.sitAt(seatNumber);
    return seatNumber;
  }

  // refund a pre-deal wager; a hand already playing stays as it is
  // and receives its payout with the others
  removePlayer(playerId) {
    const player = this.getPlayer(playerId);
    if (!player) return false;
    if (this.#state === GameState.WAITING_FOR_PLAYERS) this.#cashier.cancelBet(player.getHand());
    for (const entry of this.#round) {
      if (entry.player === player) entry.done = true;
    }
    this.#seats[player.getSeatNumber()] = null;
    player.leaveSeat();
    if (this.#state === GameState.PLAYER_TURNS) this.#advance();
    return true;
  }

  // ---- pre-deal wagers ----

  // seated, not queued for next round, no wager yet, and enough chips for the minimum
  canBet(playerId) {
    const player = this.getPlayer(playerId);
    return player !== null
      && this.#state === GameState.WAITING_FOR_PLAYERS
      && !player.isWaitingForNextRound()
      && !this.#cashier.hasBet(player.getHand())
      && player.getWallet().canAfford(this.#cashier.getMinBet());
  }

  // returns { ok: true } or { ok: false, error } with a player-facing message
  placeBet(playerId, amount) {
    const player = this.getPlayer(playerId);
    if (!player) return { ok: false, error: 'Take a seat before betting.' };
    if (this.#state !== GameState.WAITING_FOR_PLAYERS || player.isWaitingForNextRound()) {
      return { ok: false, error: 'Bets are closed until the next round.' };
    }
    if (this.#cashier.hasBet(player.getHand())) return { ok: false, error: 'You already placed a bet.' };
    const error = this.#cashier.checkBet(player.getWallet(), amount);
    if (error !== null) return { ok: false, error };
    this.#cashier.placeBet(player.getWallet(), player.getHand(), amount);
    return { ok: true };
  }

  // withdraw a pre-deal wager; returns false when there is none
  cancelBet(playerId) {
    const player = this.getPlayer(playerId);
    if (!player || this.#state !== GameState.WAITING_FOR_PLAYERS) return false;
    return this.#cashier.cancelBet(player.getHand()) > 0;
  }

  // wager total across a player's hands; after payout, report each hand's original wager
  getBet(playerId) {
    const player = this.getPlayer(playerId);
    if (!player) return 0;
    return player.getHands().reduce((sum, hand) => sum + this.getHandInfo(hand).bet, 0);
  }

  // ---- dealing ----

  // only the host may deal before a round, after a seated player wagers
  canDeal(playerId) {
    return this.isHost(playerId)
      && this.#state === GameState.WAITING_FOR_PLAYERS
      && this.getPlayers().some((player) => this.#cashier.hasBet(player.getHand()));
  }

  // deal to bettors; other players skip this round
  // two passes around the table in seat order, then the dealer:
  // pass 1 - one face-up card each, dealer face up; pass 2 - one more each, dealer face down
  dealInitialCards(playerId) {
    if (!this.canDeal(playerId)) return false;

    const players = this.getPlayers().filter((player) => this.#cashier.hasBet(player.getHand()));
    this.#dealer.resetHand();
    this.#deck = this.#deckFactory();
    this.#round = players.map((player) => newEntry(player, player.getHand()));

    for (let pass = 0; pass < 2; ++pass) {
      for (const player of players) player.receiveCard(this.#drawFaceUp());
      if (pass === 0) this.#dealer.receiveCard(this.#drawFaceUp());
      else this.#dealer.receiveHoleCard(this.#draw());
    }
    this.#state = GameState.PLAYER_TURNS;
    this.#advance(); // blackjack skips player action; if all hands have one, dealer plays immediately
    return true;
  }

  // this round's deck (null until the first deal)
  getDeck() { return this.#deck; }

  // ---- player actions ----

  // current turn as { playerId, handIndex }, or null when no player is acting
  getTurn() {
    const entry = this.#currentEntry();
    if (!entry) return null;
    return { playerId: entry.player.getId(), handIndex: entry.player.getHands().indexOf(entry.hand) };
  }

  isInRound(playerId) {
    return this.#round.some((entry) => entry.player.getId() === playerId);
  }

  // actions currently available to this player
  getActions(playerId) {
    const entry = this.#currentEntry(playerId);
    if (!entry) return NO_ACTIONS;
    return {
      hit: true,
      stand: true,
      double: this.#cashier.canDoubleDown(entry.hand),
      split: this.#cashier.canSplit(entry.hand),
    };
  }

  // a PlayerAction for the active hand; returns false when it is not allowed
  act(playerId, action) {
    switch (action) {
      case PlayerAction.HIT: return this.hit(playerId);
      case PlayerAction.STAND: return this.stand(playerId);
      case PlayerAction.DOUBLE: return this.doubleDown(playerId);
      case PlayerAction.SPLIT: return this.split(playerId);
      default: return false;
    }
  }

  // draw one card; reaching 21 or busting finishes the hand
  hit(playerId) {
    const entry = this.#currentEntry(playerId);
    if (!entry) return false;
    entry.hand.addCard(this.#drawFaceUp());
    this.#advance();
    return true;
  }

  stand(playerId) {
    const entry = this.#currentEntry(playerId);
    if (!entry) return false;
    entry.done = true;
    this.#advance();
    return true;
  }

  // double the wager on the first two cards, draw one card, then finish the hand
  doubleDown(playerId) {
    const entry = this.#currentEntry(playerId);
    if (!entry || !this.#cashier.doubleDown(entry.hand)) return false;
    entry.doubled = true;
    entry.hand.addCard(this.#drawFaceUp());
    entry.done = true;
    this.#advance();
    return true;
  }

  // split a pair into two equally wagered hands; deal one card to each, then play them in order
  split(playerId) {
    const entry = this.#currentEntry(playerId);
    if (!entry) return false;
    const { player, hand } = entry;
    const newHand = new Hand();
    if (!this.#cashier.split(hand, newHand)) return false; // verify the pair before moving either card

    const [first, second] = hand.getCards();
    hand.clear();
    hand.addCard(first);
    newHand.addCard(second);
    player.addHandAfter(hand, newHand);
    this.#round.splice(this.#turn + 1, 0, newEntry(player, newHand));

    hand.addCard(this.#drawFaceUp());
    newHand.addCard(this.#drawFaceUp());
    this.#advance();
    return true;
  }

  // ---- round results ----

  // table details for one hand: wager, double status, active turn, and result
  getHandInfo(hand) {
    const entry = this.#round.find((e) => e.hand === hand);
    return {
      bet: entry?.result ? entry.bet : this.#cashier.getBet(hand),
      doubled: entry?.doubled ?? false,
      active: entry !== undefined && entry === this.#currentEntry(),
      result: entry?.result ?? null,
      paid: entry?.paid ?? 0,
    };
  }

  // after payout, return a row for each hand still seated
  getResults() {
    return this.#round
      .filter((entry) => entry.result !== null && entry.player.getSeatNumber() !== null)
      .map((entry) => ({
        playerId: entry.player.getId(),
        handIndex: entry.player.getHands().indexOf(entry.hand),
        result: entry.result,
        bet: entry.bet,
        paid: entry.paid,
      }));
  }

  canStartNextRound(playerId) {
    return this.isHost(playerId) && this.#state === GameState.ROUND_OVER;
  }

  // clear the cards and reopen wagering; wallets retain their chips
  startNextRound(playerId) {
    if (!this.canStartNextRound(playerId)) return false;
    for (const player of this.getPlayers()) {
      player.resetHand();
      player.setWaitingForNextRound(false);
    }
    this.#dealer.resetHand();
    this.#round = [];
    this.#turn = -1;
    this.#state = GameState.WAITING_FOR_PLAYERS;
    return true;
  }

  // ---- endgame ----

canEndGame(playerId) {
  return this.isHost(playerId)
    && this.getPlayer(playerId) !== null
    && this.#roundsCompleted > 0
    && this.#state === GameState.ROUND_OVER;
}

endGame(playerId) {
  if (!this.canEndGame(playerId)) return false;

  this.#finishGame();
  return true;
}

#finishGame() {
  this.#finalStandings = this.getStandings();
  this.#state = GameState.GAME_OVER;
}

getFinalStandings() {
  return this.#finalStandings.map((player) => ({ ...player }));
}

canPlayAgain(playerId) {
  return this.isHost(playerId)
    && this.getPlayer(playerId) !== null
    && this.#state === GameState.GAME_OVER;
}

playAgain(playerId) {
  if (!this.canPlayAgain(playerId)) return false;

  for (const player of this.getPlayers()) {
    const wallet = player.getWallet();
    const balance = wallet.getBalance();

    if (balance < STARTING_CHIPS) {
      wallet.add(STARTING_CHIPS - balance, 'restart');
    } else if (balance > STARTING_CHIPS) {
      wallet.remove(balance - STARTING_CHIPS, 'restart');
    }

    player.resetHand();
    player.setWaitingForNextRound(false);
  }

  this.#dealer.resetHand();

  this.#deck = null;
  this.#round = [];
  this.#turn = -1;

  this.#roundsCompleted = 0;
  this.#finalStandings = [];

  this.#state = GameState.WAITING_FOR_PLAYERS;

  return true;
}

  // ---- internal helpers ----

  // active hand, optionally only when it belongs to playerId
  #currentEntry(playerId) {
    if (this.#state !== GameState.PLAYER_TURNS) return null;
    const entry = this.#round[this.#turn];
    if (!entry || (playerId !== undefined && entry.player.getId() !== playerId)) return null;
    return entry;
  }

  #isDone(entry) {
    return entry.done || entry.hand.isBust() || entry.hand.getValue() >= 21;
  }

  // find the next unfinished hand; once all are done, let the dealer play
  #advance() {
    this.#turn = this.#round.findIndex((entry) => !this.#isDone(entry));
    if (this.#turn === -1) this.#playDealer();
  }

  // dealer draws only while a hand remains; then settle every wager
  #playDealer() {
    this.#state = GameState.DEALER_TURN;
    if (this.#round.every((entry) => entry.hand.isBust())) this.#dealer.revealHoleCard();
    else this.#dealer.playTurn({ draw: () => this.#draw() });

    for (const row of this.#cashier.payEveryone(this.#dealer.getHand())) {
      const entry = this.#round.find((e) => e.hand === row.hand);
      if (entry) Object.assign(entry, { result: row.result, bet: row.bet, paid: row.paid });
    }
    this.#roundsCompleted++;
    this.#state = GameState.ROUND_OVER;

    // SCRUM-66: End the game if no human can afford another round.
    const humanPlayers = this.getPlayers().filter((player) => !player.isBot());

    if (humanPlayers.length > 0 &&
      humanPlayers.every((player) => !player.getWallet().canAfford(this.#cashier.getMinBet()))) {
    this.#finishGame();
    }
  }

 // SCRUM-51: BotPlayer must override isBot() to return true.
// SCRUM-66: Only human balances determine automatic game over.

  // replace an empty deck with a shuffled one so a round can finish
  #draw() {
    let card = this.#deck.draw();
    if (card == null) {
      this.#deck = this.#deckFactory();
      card = this.#deck.draw();
    }
    if (card == null) throw new Error('The deck ran out of cards while dealing.');
    return card;
  }

  #drawFaceUp() {
    const card = this.#draw();
    if (!card.isFaceUp()) card.flip();
    return card;
  }
}

function newEntry(player, hand) {
  return { player, hand, done: false, doubled: false, result: null, bet: 0, paid: 0 };
}
