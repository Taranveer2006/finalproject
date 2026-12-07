import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SoloUpdates } from '../ui/solo-updates.js';

function screen() {
  const sources = [];
  const views = [];
  let closed = 0;
  let session = { code: 'SOLO22', playerId: 'human' };
  class EventSource {
    readyState = 0;
    listeners = {};
    constructor(url) { this.url = url; sources.push(this); }
    addEventListener(name, handler) { this.listeners[name] = handler; }
    close() { this.readyState = 2; }
    receive(view) { this.onmessage({ data: JSON.stringify(view) }); }
  }
  const updates = new SoloUpdates({
    getSession: () => session,
    onView: view => views.push(view),
    onClosed: () => { closed++; },
    EventSource,
  });
  return { updates, sources, views, session,
    setSession: value => { session = value; }, closed: () => closed };
}

test('live solo moves render on arrival without waiting for the polling clock', () => {
  const { updates, sources, views, session } = screen();
  updates.connect(session);
  const [source] = sources;
  assert.equal(source.url, '/api/rooms/SOLO22/events?playerId=human');
  assert.equal(updates.isLive(), false, 'polling works until the stream connects');
  source.readyState = 1;
  assert.equal(updates.isLive(), true);
  const move = { you: { playerId: 'human' }, seats: [{ total: 18 }, { total: 17 }] };
  source.receive(move);
  assert.deepEqual(views, [move], 'no clock tick or fetch is needed to show a move');
  updates.connect({ ...session });
  assert.equal(sources.length, 1, 'rendering a move does not open duplicate streams');
  source.readyState = 0;
  assert.equal(updates.isLive(), false, 'polling resumes during a stream interruption');
});

test('leaving a room closes the stream and ignores queued events', () => {
  const { updates, sources, views, session, closed } = screen();
  updates.connect(session);
  const [source] = sources;
  updates.close();
  source.receive({ you: { playerId: 'human' } });
  source.listeners['room-closed']();
  assert.equal(source.readyState, 2);
  assert.equal(updates.isLive(), false);
  assert.deepEqual(views, []);
  assert.equal(closed(), 0);
});

test('events for a previous player or room cannot replace the current table', () => {
  const { updates, sources, views, session, setSession, closed } = screen();
  updates.connect(session);
  const [old] = sources;
  setSession({ code: 'NEW222', playerId: 'new-human' });
  old.receive({ you: { playerId: 'human' } });
  old.listeners['room-closed']();
  assert.deepEqual(views, []);
  assert.equal(closed(), 0);
  updates.connect({ code: 'NEW222', playerId: 'new-human' });
  assert.equal(old.readyState, 2);
  sources[1].listeners['room-closed']();
  assert.equal(closed(), 1);
});

test('an absent EventSource keeps polling available', () => {
  const updates = new SoloUpdates({ EventSource: null, getSession: () => null, onView() {}, onClosed() {} });
  updates.connect({ code: 'SOLO22', playerId: 'human' });
  assert.equal(updates.isLive(), false);
});
