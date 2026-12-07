// Blackjack Rooms - One Table Players Join with a Code (SCRUM-29)

import { BlackjackGame } from '../game/BlackjackGame.js';
import { Player, STARTING_CHIPS } from '../players/Player.js';
import { GameState } from '../game/GameState.js';

// a room wraps one BlackjackGame; whoever creates it is the host
export class GameRoom {
  #code;
  #game;
  #solo;
  #botTimer = null;
  #schedule;
  #cancel;
  #botObservers = new Set();
  #disposed = false;

  constructor({
    code, host, game = new BlackjackGame({ hostId: host?.getId?.() }),
    solo = false, schedule = setTimeout, cancel = clearTimeout,
  }) {
    if (typeof code !== 'string' || code.length === 0) throw new TypeError('A room needs a code.');
    if (!(host instanceof Player)) throw new TypeError('A room needs a host Player.');
    this.#solo = solo;
    this.#schedule = schedule;
    this.#cancel = cancel;
    this.#code = code;
    this.#game = game;
    this.#game.seatPlayer(host);
  }

  isSolo() { return this.#solo; }

  // Stop pending work when the last human leaves the table.
  dispose() {
    if (this.#botTimer !== null) this.#cancel(this.#botTimer);
    this.#botTimer = null;
    this.#disposed = true;
    for (const observer of this.#botObservers) observer.onClose();
    this.#botObservers.clear();
  }

  // The solo event stream receives bot moves immediately, without a polling delay.
  subscribeBotMoves(observer) {
    this.#botObservers.add(observer);
    return () => this.#botObservers.delete(observer);
  }

  #betBots() {
    if (this.#disposed || this.#game.getState() !== GameState.WAITING_FOR_PLAYERS) return;
    const cashier = this.#game.getCashier();
    const minimum = cashier.getMinBet();
    for (const bot of this.getPlayers().filter(player => player.isBot())) {
      if (bot.isWaitingForNextRound() || cashier.hasBet(bot.getHand())) continue;
      // Practice opponents must be able to play every round, even after losing all chips.
      // Only solo bots receive this shortfall; human wallets keep the usual rules.
      const shortfall = minimum - bot.getWallet().getBalance();
      if (this.#solo && shortfall > 0) bot.getWallet().add(shortfall, 'solo bot minimum bet');
      if (this.#game.canBet(bot.getId())) this.#game.placeBet(bot.getId(), minimum);
    }
  }

  #scheduleBot() {
    if (this.#disposed || this.#botTimer !== null) return;
    const turn = this.#game.getTurn();
    const bot = turn && this.#game.getPlayer(turn.playerId);
    if (!bot?.isBot()) return;
    this.#botTimer = this.#schedule(() => {
      this.#botTimer = null;
      const current = this.#game.getTurn();
      if (this.#disposed || current?.playerId !== turn.playerId || current.handIndex !== turn.handIndex) return;
      this.#game.act(bot.getId(), bot.decide(bot.getHands()[turn.handIndex]));
      for (const observer of this.#botObservers) observer.onMove();
      this.#scheduleBot(); // another hit waits a full second too
    }, 1000);
    this.#botTimer?.unref?.();
  }

  prepareBots() {
    this.#betBots();
    this.#scheduleBot();
  }

  getRoomCode() { return this.#code; }

  getGame() { return this.#game; }

  getHostId() { return this.#game.getHostId(); }

  getMaxPlayers() { return this.#game.getSeats().length; }

  getPlayers() { return this.#game.getPlayers(); }

  isFull() { return this.getPlayers().length >= this.getMaxPlayers(); }

  isEmpty() { return this.getPlayers().length === 0; }

  // seat a player in the next empty seat; returns false when the room is full
  // someone who arrives during a round waits for the next deal
  join(player) {
    if (this.#solo || this.#game.getState() === GameState.GAME_OVER) return false;
    if (this.isFull()) return false;
    if (this.#game.seatPlayer(player) === -1) return false;
    player.setWaitingForNextRound(this.#game.isRoundInProgress());
    return true;
  }

  // free the seat; if the host leaves, the next seated player becomes host
  leave(playerId) {
    const wasHost = this.#game.isHost(playerId);
    if (this.#game.getPlayer(playerId)?.isBot()) return false;
    if (!this.#game.removePlayer(playerId)) return false;
    const [next] = this.getPlayers();
    if (wasHost && next) this.#game.transferHost(next.getId());
    this.#scheduleBot();
    return true;
  }

  // the host deals to begin a round (SCRUM-6) after a wager is placed
  startGame(playerId) {
    const dealt = this.#game.dealInitialCards(playerId);
    if (dealt) this.#scheduleBot();
    return dealt;
  }

  // place a pre-deal wager; returns { ok } or { ok: false, error }
  placeBet(playerId, amount) {
    if (this.#game.getPlayer(playerId)?.isBot()) return { ok: false, error: 'Bots bet automatically.' };
    return this.#game.placeBet(playerId, amount);
  }

  cancelBet(playerId) {
    if (this.#game.getPlayer(playerId)?.isBot()) return false;
    return this.#game.cancelBet(playerId);
  }

  // hit, stand, double or split the active hand
  act(playerId, action) {
    if (this.#game.getPlayer(playerId)?.isBot()) return false;
    const acted = this.#game.act(playerId, action);
    if (acted) this.#scheduleBot();
    return acted;
  }

  // after results, the host clears the table and players retain their chips
  nextRound(playerId) {
    const started = this.#game.startNextRound(playerId);
    if (started) this.prepareBots();
    return started;
  }
  endGame(playerId) {
    return this.#game.endGame(playerId);
  }

  playAgain(playerId) {
    const restarted = this.#game.playAgain(playerId);
    if (restarted) this.prepareBots();
    return restarted;
  }

  // everything one player's screen needs, as plain data; hidden cards are never sent
  getStateFor(viewerId) {
    const game = this.#game;
    const cashier = game.getCashier();
    const dealerHand = game.getDealer().getHand();
    const viewer = game.getPlayer(viewerId);
    const turn = game.getTurn();
    return {
      code: this.#code,
      solo: this.#solo,
      state: game.getState(),
      maxPlayers: this.getMaxPlayers(),
      minBet: cashier.getMinBet(),
      maxBet: cashier.getMaxBet(),
      hostName: game.getPlayer(game.getHostId())?.getName() ?? null,
      you: viewer ? {
        playerId: viewer.getId(),
        seat: viewer.getSeatNumber(),
        isHost: game.isHost(viewerId),
        balance: viewer.getWallet().getBalance(),
        bet: game.getBet(viewerId),
        canBet: game.canBet(viewerId),
        inRound: game.isInRound(viewerId),
        actions: game.getActions(viewerId),
        canNextRound: game.canStartNextRound(viewerId),
      } : null,
      canDeal: game.canDeal(viewerId),
      canEndGame: game.canEndGame(viewerId),
      canPlayAgain: game.canPlayAgain(viewerId),
      finalStandings: game.getFinalStandings(),
      turn: turn ? { seat: game.getPlayer(turn.playerId).getSeatNumber(), hand: turn.handIndex } : null,
      dealer: {
        cards: dealerHand.getCards().map(cardView),
        total: dealerHand.size() === 0 || dealerHand.hasHiddenCard() ? null : dealerHand.getValue(),
      },
      startingChips: STARTING_CHIPS,
      seats: game.getSeats().map((player) => (player === null ? null : {
        name: player.getName(),
        isBot: player.isBot(),
        isHost: game.isHost(player.getId()),
        isYou: player.getId() === viewerId,
        waiting: player.isWaitingForNextRound(),
        inRound: game.isInRound(player.getId()),
        balance: player.getWallet().getBalance(),
        bet: game.getBet(player.getId()),
        ...chipSummary(game, player, cashier.getMinBet()),
        cards: player.getHand().getCards().map(cardView),
        total: handTotal(player.getHand()),
        hands: player.getHands().map((hand) => ({
          cards: hand.getCards().map(cardView),
          total: handTotal(hand),
          ...game.getHandInfo(hand),
        })),
      })),
    };
  }
}

// SCRUM-52: net win or loss for the game, and whether the player can still afford a bet.
// A bet that is still in play counts as the player's chips until the round is settled.
function chipSummary(game, player, minBet) {
  const state = game.getState();
  const settled = state === GameState.ROUND_OVER || state === GameState.GAME_OVER;
  const inPlay = settled ? 0 : game.getBet(player.getId());
  const balance = player.getWallet().getBalance();
  return {
    net: balance + inPlay - STARTING_CHIPS,
    outOfChips: inPlay === 0 && balance < minBet,
  };
}

function handTotal(hand) {
  return hand.size() === 0 ? null : hand.getValue();
}

function cardView(card) {
  if (!card.isFaceUp()) return { faceUp: false };
  const { column, row } = card.getSpritePosition();
  return { faceUp: true, text: card.toString(), name: card.getName(), column, row };
}

