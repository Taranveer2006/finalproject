// Blackjack Tests - Base Classes

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BetDecorator, DealerHitRule, Observer, Participant, PayoutRule, Referee, Subject, Wager,
} from '../src/index.js';
import { FakeHand } from './fakes.js';

test('base types reject direct construction', () => {
  for (const BaseType of [Participant, DealerHitRule, PayoutRule, Wager, Subject, Observer]) {
    assert.throws(() => new BaseType('x', new FakeHand()), TypeError, BaseType.name);
  }
  assert.throws(() => new BetDecorator(), TypeError);
});

test('missing child methods produce a helpful error', () => {
  // test child with no dealer rule implementation
  class LazyRule extends DealerHitRule {}
  assert.throws(
    () => new LazyRule().shouldHit(new FakeHand()),
    /LazyRule must provide its own shouldHit\(\)/,
  );

  // test child with no payout implementation
  class LazyPayout extends PayoutRule {}
  assert.throws(() => new LazyPayout().payoutFor(10, 'BLACKJACK'), /blackjackWinnings/);

  // test child with no turn implementation
  class LazyParticipant extends Participant {}
  assert.throws(() => new LazyParticipant('Sam', new FakeHand()).isTurnOver(), /isTurnOver/);

  // test child with no notification implementation
  class LazyObserver extends Observer {}
  assert.throws(() => new LazyObserver().handleNotification({}), /handleNotification/);
});

test('only one referee instance is available', () => {
  assert.equal(Referee.getInstance(), Referee.getInstance());
  assert.throws(() => new Referee(), /getInstance/);
  assert.ok(Object.isFrozen(Referee.getInstance()));
});
