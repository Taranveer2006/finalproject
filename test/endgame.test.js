// Blackjack Tests - Endgame and Final Standings (SCRUM-53)

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BlackjackGame, Card, GameState, Player, Suit, Wallet,
} from '../src/index.js';

import { GameRoom } from '../src/rooms/GameRoom.js';

// Temporary bot for testing until SCRUM-51 is integrated.
class TestBot extends Player {
  isBot() { return true; }
}

// A deck whose draw() returns cards in the given order.
function stackedDeck(cards) {
  const queue = [...cards];
  return {
    draw: () => queue.shift() ?? null,
    cardsRemaining: () => queue.length,
  };
}

function createGame() {
  const game = new BlackjackGame({
    hostId: 'sam',
    deckFactory: () => stackedDeck(
      ['10', '9', '7', '8'].map(
        (rank) => new Card(rank, Suit.CLUBS)
      )
    ),
  });

  game.seatPlayer(new Player({
    id: 'sam',
    name: 'Sam',
    wallet: new Wallet(1400),
  }));

  game.seatPlayer(new Player({
    id: 'jay',
    name: 'Jay',
    wallet: new Wallet(900),
  }));

  game.seatPlayer(new TestBot({
    id: 'bot',
    name: 'BOT',
    wallet: new Wallet(1100),
  }));

  return game;
}

function finishRound(game) {
  const hostId = game.getHostId();
  const minBet = game.getCashier().getMinBet();

  assert.equal(game.placeBet(hostId, minBet).ok, true);
  assert.equal(game.dealInitialCards(hostId), true);

  while (game.getState() === GameState.PLAYER_TURNS) {
    const turn = game.getTurn();
    assert.ok(turn);
    assert.equal(game.stand(turn.playerId), true);
  }

  assert.equal(game.getState(), GameState.ROUND_OVER);
}

// SCRUM-67: Standings are sorted by chip balance.
test('final standings are sorted from highest to lowest balance', () => {
  const game = createGame();

  finishRound(game);
  assert.equal(game.endGame('sam'), true);

  const standings = game.getFinalStandings();

  assert.deepEqual(
    standings.map((player) => player.name),
    ['Sam', 'BOT', 'Jay']
  );

  assert.deepEqual(
    standings.map((player) => player.balance),
    [1400, 1100, 900]
  );

  assert.equal(standings[0].isWinner, true);
  assert.equal(standings[1].isWinner, false);
  assert.equal(standings[2].isWinner, false);
});

// SCRUM-68: Tied leaders are both winners.
test('players tied for the highest balance are both winners', () => {
  const game = createGame();

  game.getPlayer('bot').getWallet().add(300);

  finishRound(game);
  game.endGame('sam');

  const winners = game.getFinalStandings()
    .filter((player) => player.isWinner)
    .map((player) => player.name);

  assert.deepEqual(winners, ['Sam', 'BOT']);
});

// SCRUM-65: The host ends the game after a completed round.
test('only the host can end the game after a completed round', () => {
  const game = createGame();

  assert.equal(game.endGame('sam'), false);

  finishRound(game);

  assert.equal(game.endGame('jay'), false);
  assert.equal(game.endGame('sam'), true);

  assert.equal(game.getState(), GameState.GAME_OVER);
  assert.equal(game.getFinalStandings().length, 3);
});

// SCRUM-69: Host restarts with the same players and reset balances.
test('only the host can replay and every balance resets to 1000', () => {
  const game = createGame();
  const originalPlayers = game.getPlayers();

  finishRound(game);
  game.endGame('sam');

  assert.equal(game.canPlayAgain('jay'), false);
  assert.equal(game.playAgain('jay'), false);

  assert.equal(game.canPlayAgain('sam'), true);
  assert.equal(game.playAgain('sam'), true);

  assert.deepEqual(game.getPlayers(), originalPlayers);

  for (const player of game.getPlayers()) {
    assert.equal(player.getWallet().getBalance(), 1000);
    assert.equal(player.getHand().size(), 0);
    assert.equal(player.getHands().length, 1);
  }

  assert.equal(game.getDealer().getHand().size(), 0);
  assert.equal(game.getState(), GameState.WAITING_FOR_PLAYERS);
  assert.equal(game.getFinalStandings().length, 0);
  assert.equal(game.canEndGame('sam'), false);
});

// SCRUM-66: A solo human cannot afford another round.
test('game ends when the solo human runs out of chips', () => {
  const game = new BlackjackGame({
    hostId: 'sam',
    deckFactory: () => stackedDeck(
      ['10', '10', '7', '9'].map(
        (rank) => new Card(rank, Suit.CLUBS)
      )
    ),
  });

  const minBet = game.getCashier().getMinBet();

  const human = new Player({
    id: 'sam',
    name: 'Sam',
    wallet: new Wallet(minBet),
  });

  const bot = new TestBot({
    id: 'bot',
    name: 'BOT',
    wallet: new Wallet(1000),
  });

  game.seatPlayer(human);
  game.seatPlayer(bot);

  assert.equal(game.placeBet('sam', minBet).ok, true);
  assert.equal(game.dealInitialCards('sam'), true);
  assert.equal(game.stand('sam'), true);

  assert.equal(human.getWallet().getBalance(), 0);
  assert.equal(bot.getWallet().getBalance(), 1000);

  assert.equal(game.getState(), GameState.GAME_OVER);
  assert.equal(game.getFinalStandings()[0].name, 'BOT');
});

test('game continues when another human can afford a bet', () => {
  const game = createGame();
  const samWallet = game.getPlayer('sam').getWallet();

  samWallet.remove(samWallet.getBalance());

  const minBet = game.getCashier().getMinBet();

  assert.equal(game.placeBet('jay', minBet).ok, true);
  assert.equal(game.dealInitialCards('sam'), true);
  assert.equal(game.stand('jay'), true);

  assert.equal(samWallet.getBalance(), 0);
  assert.equal(game.getState(), GameState.ROUND_OVER);
});

test('host and non-host receive the same final standings', () => {
  const game = new BlackjackGame({
    hostId: 'sam',
    deckFactory: () => stackedDeck(
      ['10', '9', '7', '8'].map(
        (rank) => new Card(rank, Suit.CLUBS)
      )
    ),
  });

  const room = new GameRoom({
    code: 'ABC123',
    host: new Player({ id: 'sam', name: 'Sam' }),
    game,
  });

  room.join(new Player({ id: 'jay', name: 'Jay' }));

  finishRound(game);
  assert.equal(room.endGame('sam'), true);

  const hostView = room.getStateFor('sam');
  const guestView = room.getStateFor('jay');

  assert.equal(hostView.state, GameState.GAME_OVER);
  assert.equal(guestView.state, GameState.GAME_OVER);

  assert.deepEqual(
    hostView.finalStandings,
    guestView.finalStandings
  );

  assert.equal(hostView.canPlayAgain, true);
  assert.equal(guestView.canPlayAgain, false);
});

