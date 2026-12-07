// Local web server: the website files plus a small room API (SCRUM-29)
// Every browser tab or device that opens the site talks to this one server,
// so players on different screens share the same rooms.
//
//   POST /api/rooms                    { name, solo? } create a room      -> { code, playerId }
//   POST /api/rooms/CODE/players       { name }      join a room        -> { code, playerId }
//   GET  /api/rooms/CODE?playerId=ID                 what that player sees
//   POST /api/rooms/CODE/bet           { playerId, amount }  place a wager before dealing
//   POST /api/rooms/CODE/unbet         { playerId }  withdraw the wager before dealing
//   POST /api/rooms/CODE/deal          { playerId }  host deals after a wager is placed (SCRUM-6)
//   POST /api/rooms/CODE/action        { playerId, action }  choose hit | stand | double | split on your turn
//   POST /api/rooms/CODE/next          { playerId }  host opens the next round after results
//   GET  /api/rooms/CODE/events       ?playerId=ID  live solo bot moves (SSE)
//   POST /api/rooms/CODE/leave         { playerId }  leave the table
// bet, unbet, deal, action and next return the same view as GET

import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

import { RoomError, RoomManager } from '../src/rooms/RoomManager.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const ERROR_STATUS = {
  [RoomError.NAME_REQUIRED]: 400,
  [RoomError.NAME_TOO_LONG]: 400,
  [RoomError.ROOM_NOT_FOUND]: 404,
  [RoomError.ROOM_FULL]: 409,
};

const MAX_BODY_BYTES = 10_000;

// returns a (request, response) handler for node:http createServer
export function createApp({ root, rooms = new RoomManager() }) {
  return async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url, rooms);
      } else {
        await serveFile(res, root, decodeURIComponent(url.pathname));
      }
    } catch (error) {
      if (error instanceof BadRequest) return sendJson(res, 400, { error: error.message });
      console.error(error);
      sendJson(res, 500, { error: 'Something went wrong on the server.' });
    }
  };
}

async function handleApi(req, res, url, rooms) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', 'rooms', CODE?, action?]
  if (parts[1] !== 'rooms' || parts.length > 4) return sendJson(res, 404, { error: 'Not found' });
  const [, , code, action] = parts;

  if (req.method === 'POST' && !code) {
    const { name, solo = false } = await readJson(req);
    if (typeof solo !== 'boolean') throw new BadRequest('solo must be a boolean.');
    return sendResult(res, rooms.createRoom(name, { solo }));
  }
  if (req.method === 'POST' && action === 'players') {
    const { name } = await readJson(req);
    return sendResult(res, rooms.joinRoom(code, name));
  }

  const room = rooms.getRoom(code);
  if (!room) return sendJson(res, 404, { error: RoomError.ROOM_NOT_FOUND });

  if (req.method === 'GET' && action === 'events') {
    const playerId = url.searchParams.get('playerId');
    if (!room.isSolo() || !room.getPlayers().some(player => player.getId() === playerId && !player.isBot())) {
      return sendJson(res, 403, { error: 'Only a solo player can subscribe to this table.' });
    }
    return streamSoloMoves(req, res, room, playerId);
  }
  if (req.method === 'GET' && !action) {
    return sendJson(res, 200, room.getStateFor(url.searchParams.get('playerId')));
  }
  if (req.method === 'POST' && action === 'bet') {
    const { playerId, amount } = await readJson(req);
    const result = room.placeBet(playerId, amount);
    if (!result.ok) return sendJson(res, 400, { error: result.error });
    return sendJson(res, 200, room.getStateFor(playerId));
  }
  if (req.method === 'POST' && action === 'unbet') {
    const { playerId } = await readJson(req);
    if (!room.cancelBet(playerId)) return sendJson(res, 409, { error: 'There is no bet to take back.' });
    return sendJson(res, 200, room.getStateFor(playerId));
  }
  if (req.method === 'POST' && action === 'deal') {
    const { playerId } = await readJson(req);
    if (!room.startGame(playerId)) return sendJson(res, 403, { error: 'Only the host can deal, once someone has bet.' });
    return sendJson(res, 200, room.getStateFor(playerId));
  }
  if (req.method === 'POST' && action === 'action') {
    const { playerId, action: move } = await readJson(req);
    if (!room.act(playerId, move)) return sendJson(res, 409, { error: 'You cannot do that right now.' });
    return sendJson(res, 200, room.getStateFor(playerId));
  }
  if (req.method === 'POST' && action === 'next') {
    const { playerId } = await readJson(req);
    if (!room.nextRound(playerId)) return sendJson(res, 403, { error: 'Only the host can start the next round, after the results.' });
    return sendJson(res, 200, room.getStateFor(playerId));
  }
  if (req.method === 'POST' && action === 'endgame') {
  const { playerId } = await readJson(req);
  if (!room.endGame(playerId)) {
    return sendJson(res, 403, {
      error: 'Only the host can end a game after a completed round.',
    });
  }
  return sendJson(res, 200, room.getStateFor(playerId));
}
  if (req.method === 'POST' && action === 'replay') {
  const { playerId } = await readJson(req);
  if (!room.playAgain(playerId)) {
    return sendJson(res, 403, {
      error: 'Only the host can restart a completed game.',
    });
  }
  return sendJson(res, 200, room.getStateFor(playerId));
}
  if (req.method === 'POST' && action === 'leave') {
    const { playerId } = await readJson(req);
    rooms.leaveRoom(code, playerId);
    res.writeHead(204);
    return res.end();
  }
  return sendJson(res, 405, { error: 'Method not allowed' });
}

// Regular multiplayer requests continue using their existing polling API.
function streamSoloMoves(req, res, room, playerId) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const sendView = () => {
    if (!res.destroyed) res.write(`data: ${JSON.stringify(room.getStateFor(playerId))}\n\n`);
  };
  const unsubscribe = room.subscribeBotMoves({
    onMove: sendView,
    onClose: () => {
      res.end('event: room-closed\ndata: {}\n\n');
    },
  });
  // Keep idle connections alive while the human chooses a wager or action.
  const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 15000);
  heartbeat.unref();
  const cleanup = () => { clearInterval(heartbeat); unsubscribe(); };
  req.on('close', cleanup);
  res.on('close', cleanup);
  sendView(); // includes a move made just before the browser connected or reconnected
}

function sendResult(res, result) {
  if (!result.ok) return sendJson(res, ERROR_STATUS[result.error] ?? 400, { error: result.error });
  return sendJson(res, 201, { code: result.room.getRoomCode(), playerId: result.player.getId() });
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

class BadRequest extends Error {}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new BadRequest('Request is too large.');
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch {
    throw new BadRequest('Send the request body as JSON.');
  }
}

async function serveFile(res, root, path) {
  if (path === '/') {
    res.writeHead(302, { Location: '/ui/' });
    return res.end();
  }
  const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
  if (file !== root && !file.startsWith(root + sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  try {
    const body = await readFile(file);
    // no-cache: the browser checks for changes, so edits show up on a normal refresh
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}
