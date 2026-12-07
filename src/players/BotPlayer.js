// SCRUM-51: a seated player with an independently replaceable decision rule.
import { Player } from './Player.js';
import { PlayerAction } from '../game/GameState.js';

export class StandOn17Strategy {
  decide(hand) {
    return hand.getValue() <= 16 ? PlayerAction.HIT : PlayerAction.STAND;
  }
}

export class BotPlayer extends Player {
  #strategy;

  constructor({ strategy = new StandOn17Strategy(), name = 'Chip', ...options }) {
    super({ ...options, name });
    this.#strategy = strategy;
  }

  isBot() { return true; }

  decide(hand = this.getHand()) { return this.#strategy.decide(hand); }
}
