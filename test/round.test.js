// Blackjack Tests - Wagers, Turns and Round Results

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BlackjackGame, Card, GameState, PlayerAction, Player, RoundResult, RoomManager, Suit, Wallet,
} from '../src/index.js';

// a deck that draws these ranks in order; count how many decks are created
function stacked(ranks) {
  const factory = () => {
    ++factory.calls;
    const queue = ranks.map((r) => new Card(r, Suit.SPADES));
    return { draw: () => queue.shift() ?? null, cardsRemaining: () => queue.length };
  };
  factory.calls = 0;
  return factory;
}

// a game with p0, p1, ... seated in order; p0 hosts
function table(ranks, count = 1) {
  const game = new BlackjackGame({ hostId: 'p0', deckFactory: stacked(ranks) });
  const players = [];
  for (let i = 0; i < count; ++i) {
    const player = new Player({ id: `p${i}`, name: `P${i}` });
    game.seatPlayer(player);
    players.push(player);
  }
  return { game, players };
}

const balance = (player) => player.getWallet().getBalance();

// ---- Wagers ----

test('placing a wager deducts chips and must stay within table limits', () => {
  const { game, players: [ana] } = table([]);
  assert.equal(game.placeBet('p0', 5).error, 'The minimum bet is 10 chips.');
  assert.equal(game.placeBet('p0', 600).error, 'The maximum bet is 500 chips.');
  assert.equal(game.placeBet('p0', 12.5).error, 'A bet must use a positive whole number of chips.');
  assert.equal(game.placeBet('p0', '50').ok, false, 'text is not a bet');
  assert.equal(balance(ana), 1000, 'rejected bets cost nothing');

  assert.deepEqual(game.placeBet('p0', 50), { ok: true });
  assert.equal(balance(ana), 950);
  assert.equal(game.getBet('p0'), 50);
  assert.equal(game.placeBet('p0', 50).error, 'You already placed a bet.');
  assert.equal(game.canBet('p0'), false);
});

test('a player cannot wager more chips than their balance', () => {
  const game = new BlackjackGame({ hostId: 'p0' });
  game.seatPlayer(new Player({ id: 'p0', name: 'Ana', wallet: new Wallet(40) }));
  assert.equal(game.placeBet('p0', 50).error, 'Your balance is 40 chips.');
  game.seatPlayer(new Player({ id: 'p1', name: 'Bo', wallet: new Wallet(5) }));
  assert.equal(game.canBet('p1'), false, 'under the 10-chip minimum');
});

test('a player can withdraw a wager before dealing, and the host needs a wager to deal', () => {
  const { game, players: [ana] } = table([], 2);
  assert.equal(game.canDeal('p0'), false);
  game.placeBet('p0', 100);
  assert.equal(game.canDeal('p0'), true);
  assert.equal(game.cancelBet('p0'), true);
  assert.equal(balance(ana), 1000);
  assert.equal(game.cancelBet('p0'), false, 'nothing left to take back');
  assert.equal(game.canDeal('p0'), false);
});

test('only bettors receive cards; wagering closes after the deal', () => {
  const { game, players: [ana, bo] } = table(['2', '3', '4', '5'], 2);
  game.placeBet('p1', 10);
  assert.equal(game.dealInitialCards('p0'), true);
  assert.equal(ana.getHand().size(), 0, 'Ana did not bet and sits out');
  assert.equal(bo.getHand().size(), 2);
  assert.equal(game.isInRound('p0'), false);
  assert.equal(game.placeBet('p0', 10).error, 'Bets are closed until the next round.');
  assert.deepEqual(game.getTurn(), { playerId: 'p1', handIndex: 0 });
});

// ---- Double down ----

test('double down doubles the wager, deals one card and ends the hand', () => {
  // deal: Ana 5, dealer 10, Ana 6, dealer hole 7; Ana doubles and receives 10
  const { game, players: [ana] } = table(['5', '10', '6', '7', '10', '9']);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  assert.equal(game.getActions('p0').double, true);

  assert.equal(game.act('p0', PlayerAction.DOUBLE), true);
  assert.equal(ana.getHand().size(), 3, 'one card only');
  assert.equal(ana.getHand().getValue(), 21);
  assert.equal(game.getState(), GameState.ROUND_OVER, 'the hand is over, so the dealer played');
  assert.deepEqual(game.getResults(), [{ playerId: 'p0', handIndex: 0, result: RoundResult.WIN, bet: 20, paid: 40 }]);
  assert.equal(balance(ana), 1020);
});

test('double down is available only with two cards and enough chips', () => {
  const { game } = table(['5', '10', '2', '7', '2', '9']);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  game.hit('p0');
  assert.equal(game.getActions('p0').double, false);
  assert.equal(game.doubleDown('p0'), false);

  const poor = new BlackjackGame({ hostId: 'p0', deckFactory: stacked(['5', '10', '6', '7']) });
  poor.seatPlayer(new Player({ id: 'p0', name: 'Ana', wallet: new Wallet(15) }));
  poor.placeBet('p0', 10);
  poor.dealInitialCards('p0');
  assert.equal(poor.getActions('p0').double, false, '5 chips left cannot match a 10-chip bet');
});

// ---- Splitting ----

test('splitting makes two hands with matching wagers, played in order', () => {
  // deal: Ana 8, dealer 10, Ana 8, hole 7; split cards 3 and 10; Ana draws 10 on hand one
  const { game, players: [ana] } = table(['8', '10', '8', '7', '3', '10', '10']);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  assert.equal(game.getActions('p0').split, true);

  assert.equal(game.act('p0', PlayerAction.SPLIT), true);
  const [first, second] = ana.getHands();
  assert.equal(first.toString(), '8♠ 3♠');
  assert.equal(second.toString(), '8♠ 10♠');
  assert.equal(balance(ana), 980, 'a second 10-chip bet for the second hand');
  assert.equal(game.getBet('p0'), 20);
  assert.equal(game.getActions('p0').split, false, 'no second split');
  assert.deepEqual(game.getTurn(), { playerId: 'p0', handIndex: 0 });

  game.hit('p0'); // 8 3 10 makes 21 and finishes hand one
  assert.deepEqual(game.getTurn(), { playerId: 'p0', handIndex: 1 });
  game.stand('p0');

  assert.equal(game.getState(), GameState.ROUND_OVER);
  assert.deepEqual(game.getResults().map((r) => [r.handIndex, r.result, r.paid]), [
    [0, RoundResult.WIN, 20], // a split-hand 21 wins without blackjack payout
    [1, RoundResult.WIN, 20], // 18 is higher than 17
  ]);
  assert.equal(balance(ana), 1020);
});

test('splitting is unavailable when the cards are not a pair', () => {
  const { game } = table(['8', '10', '9', '7']);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  assert.equal(game.getActions('p0').split, false);
  assert.equal(game.split('p0'), false);
});

// ---- Dealer turn and results ----

test('players act by seat, then the dealer draws to 17 and all wagers are settled', () => {
  // deal: Ana 10, Bo 10, dealer 10, Ana K, Bo 6, hole 6; Bo gets 10 and busts; dealer draws 10 from 16 and busts
  const { game, players: [ana, bo] } = table(['10', '10', '10', 'K', '6', '6', '10', '10'], 2);
  game.placeBet('p0', 10);
  game.placeBet('p1', 10);
  game.dealInitialCards('p0');

  assert.equal(game.hit('p1'), false, 'not Bo\'s turn yet');
  game.stand('p0');
  assert.deepEqual(game.getTurn(), { playerId: 'p1', handIndex: 0 });
  game.hit('p1');

  assert.equal(game.getState(), GameState.ROUND_OVER);
  assert.equal(game.getDealer().getHand().getValue(), 26);
  assert.deepEqual(game.getResults().map((r) => [r.playerId, r.result, r.paid]), [
    ['p0', RoundResult.WIN, 20],
    ['p1', RoundResult.BUST, 0], // a player's bust loses even if the dealer also busts
  ]);
  assert.equal(balance(ana), 1010);
  assert.equal(balance(bo), 990);
  assert.deepEqual(game.getActions('p0'), { hit: false, stand: false, double: false, split: false });
});

test('if all hands bust, the dealer only reveals the hidden card', () => {
  const { game } = table(['10', '10', '6', '6', '10', '5']);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  game.hit('p0');
  const dealer = game.getDealer().getHand();
  assert.equal(dealer.hasHiddenCard(), false);
  assert.equal(dealer.size(), 2, 'no extra cards drawn');
  assert.equal(game.getResults()[0].result, RoundResult.BUST);
});

test('a dealt blackjack pays 3:2 without taking a turn', () => {
  const { game, players: [ana] } = table(['A', '10', 'K', '7']);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  assert.equal(game.getState(), GameState.ROUND_OVER);
  assert.deepEqual(game.getResults()[0], { playerId: 'p0', handIndex: 0, result: RoundResult.BLACKJACK, bet: 10, paid: 25 });
  assert.equal(balance(ana), 1015);
});

test('dealer blackjack beats 20 and ties another blackjack', () => {
  const { game } = table(['10', 'A', 'A', 'K', '10', 'K'], 2);
  game.placeBet('p0', 10);
  game.placeBet('p1', 10);
  game.dealInitialCards('p0'); // Ana has 20, Bo has blackjack, dealer has blackjack
  game.stand('p0');
  assert.deepEqual(game.getResults().map((r) => r.result), [RoundResult.LOSE, RoundResult.PUSH]);
});

test('when the deck empties, a replacement lets the round finish', () => {
  const factory = stacked(['2', '3', '2', '3']); // only the four opening cards
  const game = new BlackjackGame({ hostId: 'p0', deckFactory: factory });
  game.seatPlayer(new Player({ id: 'p0', name: 'Ana' }));
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  game.hit('p0');
  assert.equal(factory.calls, 2, 'a fresh deck was opened');
  game.stand('p0');
  assert.equal(game.getState(), GameState.ROUND_OVER);
});

// ---- Next round and retained chips ----

test('the host opens the next round with cleared cards, open wagers and saved chips', () => {
  const { game, players: [ana, bo] } = table(['8', '10', '8', '7', '3', '10', '10', '9'], 2);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  game.split('p0');
  game.stand('p0');
  game.stand('p0');
  assert.equal(game.getState(), GameState.ROUND_OVER);
  const after = balance(ana);

  assert.equal(game.canDeal('p0'), false, 'Next Round comes first');
  assert.equal(game.startNextRound('p1'), false, 'only the host');
  assert.equal(game.startNextRound('p0'), true);

  assert.equal(game.getState(), GameState.WAITING_FOR_PLAYERS);
  assert.equal(ana.getHands().length, 1, 'split hands are gone');
  assert.equal(ana.getHand().size(), 0);
  assert.equal(game.getDealer().getHand().size(), 0);
  assert.deepEqual(game.getResults(), []);
  assert.equal(balance(ana), after, 'Ana keeps her chips');
  assert.equal(balance(bo), 1000);
  assert.equal(game.canBet('p0'), true);
  assert.equal(game.startNextRound('p0'), false, 'not twice');
});

test('the chip balance persists over multiple rounds', () => {
  const rounds = [
    ['10', '10', 'K', '7'], // 20 beats 17; gain 10
    ['10', '10', '7', 'K'], // 17 loses to 20; lose 20
    ['A', '10', 'K', '7'],  // blackjack pays 15
  ];
  const queue = rounds.flat().map((r) => new Card(r, Suit.SPADES)); // share one shoe between rounds
  const shoe = { draw: () => queue.shift() ?? null, cardsRemaining: () => queue.length };
  const game = new BlackjackGame({ hostId: 'p0', deckFactory: () => shoe });
  const ana = new Player({ id: 'p0', name: 'Ana' });
  game.seatPlayer(ana);
  const bets = [10, 20, 10];
  for (const bet of bets) {
    game.placeBet('p0', bet);
    game.dealInitialCards('p0');
    if (game.getState() === GameState.PLAYER_TURNS) game.stand('p0');
    game.startNextRound('p0');
  }
  assert.equal(balance(ana), 1000 + 10 - 20 + 15);
});

test('a mid-round arrival can wager once the next round begins', () => {
  const { game } = table(['10', '10', 'K', '7']);
  game.placeBet('p0', 10);
  game.dealInitialCards('p0');
  const late = new Player({ id: 'late', name: 'Late' });
  game.seatPlayer(late);
  late.setWaitingForNextRound(true);
  assert.equal(game.placeBet('late', 10).ok, false);

  game.stand('p0');
  game.startNextRound('p0');
  assert.equal(late.isWaitingForNextRound(), false);
  assert.equal(game.placeBet('late', 10).ok, true);
});

// ---- Departures ----

test('leaving before the deal returns the wager; leaving on turn advances play', () => {
  const { game, players: [, bo] } = table(['10', '10', '10', '9', '8', '7'], 3);
  game.placeBet('p2', 10);
  game.removePlayer('p2');
  assert.equal(game.canDeal('p0'), false, 'the only bet went with the player');

  game.placeBet('p0', 10);
  game.placeBet('p1', 10);
  game.dealInitialCards('p0');
  game.removePlayer('p0');
  assert.deepEqual(game.getTurn(), { playerId: 'p1', handIndex: 0 });
  game.stand('p1');
  assert.equal(game.getState(), GameState.ROUND_OVER);
  assert.deepEqual(game.getResults().map((r) => r.playerId), ['p1'], 'only players still seated');
  assert.equal(balance(bo), 1010, '18 beats 17');
});

// ---- screen data ----

test('the room view includes balances, wagers, the active turn and each hand\'s outcome', () => {
  const rooms = new RoomManager({ deckFactory: stacked(['8', '9', '10', '8', '9', '7', '3', '10', '10']) });
  const { room, player: host } = rooms.createRoom('Sam');
  const { player: jay } = rooms.joinRoom(room.getRoomCode(), 'Jay');
  const [hostId, jayId] = [host.getId(), jay.getId()];

  room.placeBet(hostId, 50);
  let view = room.getStateFor(hostId);
  assert.equal(view.minBet, 10);
  assert.equal(view.maxBet, 500);
  assert.equal(view.you.balance, 950);
  assert.equal(view.you.bet, 50);
  assert.equal(view.you.canBet, false);
  assert.equal(room.getStateFor(jayId).you.canBet, true);

  room.placeBet(jayId, 10);
  room.startGame(hostId); // Sam has 8 8, Jay 9 9, dealer has 10 and a hidden card
  view = room.getStateFor(jayId);
  assert.deepEqual(view.turn, { seat: 0, hand: 0 });
  assert.deepEqual(view.you.actions, { hit: false, stand: false, double: false, split: false });
  assert.deepEqual(room.getStateFor(hostId).you.actions, { hit: true, stand: true, double: true, split: true });
  assert.equal(view.seats[0].hands[0].active, true);

  assert.equal(room.act(hostId, 'split'), true);
  assert.equal(room.getStateFor(jayId).seats[0].hands.length, 2);
  assert.equal(room.act(hostId, 'dance'), false, 'unknown actions are refused');
  room.act(hostId, 'stand');
  room.act(hostId, 'stand');
  room.act(jayId, 'stand');

  view = room.getStateFor(hostId);
  assert.equal(view.state, GameState.ROUND_OVER);
  assert.equal(view.turn, null);
  assert.equal(view.dealer.total, 17);
  assert.deepEqual(view.seats[0].hands.map((h) => [h.total, h.result, h.paid]), [[11, 'LOSE', 0], [18, 'WIN', 100]]);
  assert.equal(view.seats[1].hands[0].result, 'WIN');
  assert.equal(view.you.balance, 1000);
  assert.equal(view.seats[1].balance, 1010);
  assert.equal(view.you.canNextRound, true);
  assert.equal(room.getStateFor(jayId).you.canNextRound, false);

  assert.equal(room.nextRound(hostId), true);
  view = room.getStateFor(jayId);
  assert.equal(view.you.balance, 1010, 'chips kept for the next round');
  assert.equal(view.you.canBet, true);
  assert.deepEqual(view.seats[0].hands, [{ cards: [], total: null, bet: 0, doubled: false, active: false, result: null, paid: 0 }]);
});
