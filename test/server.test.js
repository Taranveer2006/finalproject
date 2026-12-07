// Blackjack Tests - Room API over HTTP (SCRUM-29)

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp } from '../scripts/app.js';
import { Card, Deck, RoomManager, Suit } from '../src/index.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
let server;
let base;

// the next deal uses these ranks in order; an empty list means a regular shuffled deck
let nextRanks = [];
function deckFactory() {
  if (nextRanks.length === 0) return Deck.shuffled();
  const queue = nextRanks.map((r) => new Card(r, Suit.HEARTS));
  nextRanks = [];
  return { draw: () => queue.shift() ?? null, cardsRemaining: () => queue.length };
}

before(async () => {
  server = createServer(createApp({ root: ROOT, rooms: new RoomManager({ deckFactory }) }));
  await new Promise((done) => server.listen(0, done));
  base = `http://localhost:${server.address().port}`;
});

after(() => new Promise((done) => server.close(done)));

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

test('create, join and see each other through the API', async () => {
  const created = await call('POST', '/api/rooms', { name: 'Sam' });
  assert.equal(created.status, 201);
  assert.match(created.data.code, /^[A-Z0-9]{6}$/);

  const joined = await call('POST', `/api/rooms/${created.data.code}/players`, { name: 'Jay' });
  assert.equal(joined.status, 201);

  const hostView = await call('GET', `/api/rooms/${created.data.code}?playerId=${created.data.playerId}`);
  assert.equal(hostView.status, 200);
  assert.deepEqual(hostView.data.seats.map((s) => s?.name ?? null), ['Sam', 'Jay', null, null, null]);
  assert.equal(hostView.data.you.isHost, true);
});

test('errors: empty name, unknown code, full room', async () => {
  assert.deepEqual(await call('POST', '/api/rooms', { name: '' }), { status: 400, data: { error: 'Enter a name' } });
  assert.deepEqual(
    await call('POST', '/api/rooms/ZZZ999/players', { name: 'Jay' }),
    { status: 404, data: { error: 'Room not found' } },
  );

  const { data } = await call('POST', '/api/rooms', { name: 'P1' });
  for (const name of ['P2', 'P3', 'P4', 'P5']) await call('POST', `/api/rooms/${data.code}/players`, { name });
  assert.deepEqual(
    await call('POST', `/api/rooms/${data.code}/players`, { name: 'Late' }),
    { status: 409, data: { error: 'This room is full' } },
  );
});

test('only the host can deal, and others see the dealt cards', async () => {
  const host = (await call('POST', '/api/rooms', { name: 'Sam' })).data;
  const jay = (await call('POST', `/api/rooms/${host.code}/players`, { name: 'Jay' })).data;

  assert.equal((await call('POST', `/api/rooms/${host.code}/deal`, { playerId: host.playerId })).status, 403, 'no bets yet');
  await call('POST', `/api/rooms/${host.code}/bet`, { playerId: host.playerId, amount: 10 });
  await call('POST', `/api/rooms/${host.code}/bet`, { playerId: jay.playerId, amount: 10 });
  nextRanks = ['2', '3', '4', '5', '6', '7'];
  assert.equal((await call('POST', `/api/rooms/${host.code}/deal`, { playerId: jay.playerId })).status, 403);
  assert.equal((await call('POST', `/api/rooms/${host.code}/deal`, { playerId: host.playerId })).status, 200);

  const jayView = (await call('GET', `/api/rooms/${host.code}?playerId=${jay.playerId}`)).data;
  assert.equal(jayView.seats[0].cards.length, 2);
  assert.equal(jayView.seats[1].cards.length, 2);
  assert.equal(jayView.dealer.total, null);
});

test('complete an API round: wager, double down, dealer turn, results and replay', async () => {
  const host = (await call('POST', '/api/rooms', { name: 'Sam' })).data;
  const jay = (await call('POST', `/api/rooms/${host.code}/players`, { name: 'Jay' })).data;
  const room = `/api/rooms/${host.code}`;

  assert.deepEqual(
    await call('POST', `${room}/bet`, { playerId: host.playerId, amount: 5 }),
    { status: 400, data: { error: 'The minimum bet is 10 chips.' } },
  );
  const bet = await call('POST', `${room}/bet`, { playerId: host.playerId, amount: 100 });
  assert.equal(bet.status, 200);
  assert.equal(bet.data.you.balance, 900);
  assert.equal((await call('POST', `${room}/unbet`, { playerId: host.playerId })).data.you.balance, 1000);
  assert.equal((await call('POST', `${room}/unbet`, { playerId: host.playerId })).status, 409);
  await call('POST', `${room}/bet`, { playerId: host.playerId, amount: 100 });

  // Sam has 5 and 6, dealer shows 10 with 7 hidden; Jay skips; Sam doubles and receives 10
  nextRanks = ['5', '10', '6', '7', '10'];
  assert.equal((await call('POST', `${room}/deal`, { playerId: host.playerId })).status, 200);
  assert.deepEqual(
    await call('POST', `${room}/action`, { playerId: jay.playerId, action: 'hit' }),
    { status: 409, data: { error: 'You cannot do that right now.' } },
  );
  const done = await call('POST', `${room}/action`, { playerId: host.playerId, action: 'double' });
  assert.equal(done.status, 200);
  assert.equal(done.data.state, 'ROUND_OVER');
  assert.deepEqual(done.data.seats[0].hands[0].result, 'WIN');
  assert.equal(done.data.you.balance, 1200);

  assert.equal((await call('POST', `${room}/next`, { playerId: jay.playerId })).status, 403);
  const next = await call('POST', `${room}/next`, { playerId: host.playerId });
  assert.equal(next.status, 200);
  assert.equal(next.data.state, 'WAITING_FOR_PLAYERS');
  assert.equal(next.data.you.balance, 1200, 'balance kept between rounds');
  assert.equal(next.data.you.canBet, true);
});

test('leaving closes an empty room', async () => {
  const host = (await call('POST', '/api/rooms', { name: 'Sam' })).data;
  assert.equal((await call('POST', `/api/rooms/${host.code}/leave`, { playerId: host.playerId })).status, 204);
  assert.equal((await call('GET', `/api/rooms/${host.code}`)).status, 404);
});

test('bad JSON is rejected and site files are still served', async () => {
  const res = await fetch(`${base}/api/rooms`, { method: 'POST', body: '{not json' });
  assert.equal(res.status, 400);
  const page = await fetch(`${base}/ui/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<title>Blackjack<\/title>/);
});

test('paths outside the project folder are refused', async () => {
  // a raw request, because fetch() would tidy the ../ away before sending
  const { request } = await import('node:http');
  const status = await new Promise((done, fail) => {
    const req = request({ host: 'localhost', port: server.address().port, path: '/../../../etc/hosts' }, (res) => {
      res.resume();
      done(res.statusCode);
    });
    req.on('error', fail);
    req.end();
  });
  assert.ok(status === 403 || status === 404, `expected 403 or 404, got ${status}`);
});


test('solo API creates a private table, runs a bot without browser actions, and cleans up', async () => {
  assert.equal((await call('POST', '/api/rooms', { name: 'Sam', solo: 'yes' })).status, 400);
  const { data: host, status } = await call('POST', '/api/rooms', { name: 'Sam', solo: true });
  assert.equal(status, 201);
  const route = `/api/rooms/${host.code}`;
  assert.equal((await call('POST', `${route}/players`, { name: 'Guest' })).status, 404);
  const view = (await call('GET', `${route}?playerId=${host.playerId}`)).data;
  assert.equal(view.you.isHost, true);
  assert.equal(view.solo, true);
  assert.deepEqual(view.seats.map(seat => seat.isBot), [false, true]);
  assert.equal(view.seats[1].bet, view.minBet);
  await call('POST', `${route}/bet`, { playerId: host.playerId, amount: 10 });
  nextRanks = ['10', '10', '10', '8', '7', '7'];
  await call('POST', `${route}/deal`, { playerId: host.playerId });
  const acting = await call('POST', `${route}/action`, { playerId: host.playerId, action: 'stand' });
  assert.equal(acting.data.state, 'PLAYER_TURNS');
  assert.equal(acting.data.turn.seat, 1);
  // No GET/poll or action request is needed to trigger this timer.
  await new Promise(resolve => setTimeout(resolve, 1100));
  const done = (await call('GET', `${route}?playerId=${host.playerId}`)).data;
  assert.equal(done.state, 'ROUND_OVER');
  assert.equal(done.seats[1].hands[0].result, 'PUSH');
  await call('POST', `${route}/leave`, { playerId: host.playerId });
  assert.equal((await call('GET', route)).status, 404);
});

// Read actual SSE frames so delivery is checked independently of GET polling.
async function openEvents(path, t) {
  const controller = new AbortController();
  const response = await fetch(base + path, { signal: controller.signal });
  t.after(() => controller.abort());
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return async () => {
    while (true) {
      const end = buffer.indexOf('\n\n');
      if (end >= 0) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = frame.split('\n').find(line => line.startsWith('data: '));
        if (!data) continue;
        const type = frame.split('\n').find(line => line.startsWith('event: '))?.slice(7) ?? 'message';
        return { type, data: JSON.parse(data.slice(6)) };
      }
      const { value, done } = await reader.read();
      if (done) return null;
      buffer += decoder.decode(value, { stream: true });
    }
  };
}

test('solo stream delivers each one-second bot move and result without polling', { timeout: 6000 }, async t => {
  const { data: host } = await call('POST', '/api/rooms', { name: 'Sam', solo: true });
  const route = `/api/rooms/${host.code}`;
  t.after(() => call('POST', `${route}/leave`, { playerId: host.playerId }));
  const next = await openEvents(`${route}/events?playerId=${host.playerId}`, t);
  const initial = await next();
  assert.equal(initial.data.solo, true);
  await call('POST', `${route}/bet`, { playerId: host.playerId, amount: 10 });
  // Human 18, bot 14 then hits to 17, dealer 17.
  nextRanks = ['10', '7', '10', '8', '7', '7', '3'];
  await call('POST', `${route}/deal`, { playerId: host.playerId });
  const started = Date.now();
  await call('POST', `${route}/action`, { playerId: host.playerId, action: 'stand' });
  const hit = await next();
  assert.ok(Date.now() - started >= 850, 'the bot does not play immediately');
  assert.equal(hit.data.state, 'PLAYER_TURNS');
  assert.equal(hit.data.seats[1].total, 17);
  assert.equal(hit.data.seats[1].cards.length, 3);
  const stood = await next();
  assert.equal(stood.data.state, 'ROUND_OVER');
  assert.equal(stood.data.seats[1].hands[0].result, 'PUSH');
  await call('POST', `${route}/leave`, { playerId: host.playerId });
  assert.equal((await next()).type, 'room-closed');
  assert.equal(await next(), null, 'room disposal ends the stream');
});

test('event subscriptions are restricted to the solo human and do not change multiplayer', async () => {
  for (const solo of [true, false]) {
    const { data: host } = await call('POST', '/api/rooms', { name: 'Sam', solo });
    const route = `/api/rooms/${host.code}`;
    assert.equal((await call('GET', `${route}/events?playerId=unknown`)).status, 403);
    if (!solo) {
      assert.equal((await call('GET', `${route}/events?playerId=${host.playerId}`)).status, 403);
      assert.equal((await call('POST', `${route}/players`, { name: 'Jay' })).status, 201);
    }
    await call('POST', `${route}/leave`, { playerId: host.playerId });
  }
});
