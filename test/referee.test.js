// Blackjack Tests - Round Judge

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Referee, RoundResult } from '../src/index.js';
import { hand } from './fakes.js';

const referee = Referee.getInstance();

const scenarios = [
  // title, player cards, dealer cards, result, options
  ['player total is higher', ['10', '9'], ['10', '8'], RoundResult.WIN],
  ['player total is lower', ['10', '7'], ['10', '8'], RoundResult.LOSE],
  ['equal totals return a push', ['10', '8'], ['9', '9'], RoundResult.PUSH],
  ['A + 9 beats 19', ['A', '9'], ['10', '9'], RoundResult.WIN],
  ['a player bust loses', ['10', '6', '9'], ['10', '7'], RoundResult.BUST],
  ['a player bust loses when both bust', ['10', '6', '9'], ['10', '6', 'K'], RoundResult.BUST],
  ['a dealer bust awards a standing player', ['10', '2'], ['10', '6', 'K'], RoundResult.WIN],
  ['player blackjack wins', ['A', 'K'], ['10', '9'], RoundResult.BLACKJACK],
  ['two blackjacks tie', ['A', 'K'], ['A', 'Q'], RoundResult.PUSH],
  ['dealer blackjack beats a regular 21', ['7', '7', '7'], ['A', 'K'], RoundResult.LOSE],
  ['two three-card 21s tie', ['7', '7', '7'], ['5', '6', 'K'], RoundResult.PUSH],
  ['split A + K is a regular 21', ['A', 'K'], ['10', '9'], RoundResult.WIN, { wasSplit: true }],
  ['split A + K loses to dealer blackjack', ['A', 'K'], ['A', 'Q'], RoundResult.LOSE, { wasSplit: true }],
];

for (const [title, playerCards, dealerCards, expected, options] of scenarios) {
  test('referee: ' + title, () => {
    assert.equal(referee.decide(hand(...playerCards), hand(...dealerCards), options), expected);
  });
}
