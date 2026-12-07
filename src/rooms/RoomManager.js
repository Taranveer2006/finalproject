// Blackjack Rooms - Room Codes, Creating and Joining (SCRUM-29)

import { BlackjackGame } from '../game/BlackjackGame.js';
import { BotPlayer } from '../players/BotPlayer.js';
import { Player } from '../players/Player.js';
import { GameRoom } from './GameRoom.js';

export const ROOM_CODE_LENGTH = 6;
export const NAME_MAX_LENGTH = 12;

// letters and numbers, leaving out O/0 and I/1 so codes are easy to read aloud
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// messages players see; the Confirmation scenarios check these exact words
export const RoomError = Object.freeze({
  NAME_REQUIRED: 'Enter a name',
  NAME_TOO_LONG: `Names can be up to ${NAME_MAX_LENGTH} characters`,
  ROOM_NOT_FOUND: 'Room not found',
  ROOM_FULL: 'This room is full',
});

// keeps every open room by code; one instance runs on the server
// results are { ok: true, room, player } or { ok: false, error }
export class RoomManager {
  #rooms = new Map();
  #random;
  #newId;
  #deckFactory;

  // pass deckFactory to each room game; tests use it to arrange the draw order
  constructor({ random = Math.random, newId = defaultId, deckFactory } = {}) {
    this.#random = random;
    this.#newId = newId;
    this.#deckFactory = deckFactory;
  }

  // trims spaces; returns { name } or { error }
  static checkName(name) {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (trimmed.length === 0) return { error: RoomError.NAME_REQUIRED };
    if (trimmed.length > NAME_MAX_LENGTH) return { error: RoomError.NAME_TOO_LONG };
    return { name: trimmed };
  }

  // upper-case and strip spaces so "ab12cd " finds room AB12CD
  static normalizeCode(code) {
    return typeof code === 'string' ? code.replace(/\s+/g, '').toUpperCase() : '';
  }

  createRoom(name, { solo = false } = {}) {
    const checked = RoomManager.checkName(name);
    if (checked.error) return { ok: false, error: checked.error };
    const player = new Player({ id: this.#newId(), name: checked.name });
    const game = new BlackjackGame({
      hostId: player.getId(), deckFactory: this.#deckFactory,
      ...(solo ? { maxSeats: 2 } : {}),
    });
    const room = new GameRoom({ code: this.#uniqueCode(), host: player, game, solo });
    if (solo) {
      game.seatPlayer(new BotPlayer({ id: this.#newId() }));
      room.prepareBots();
    }
    this.#rooms.set(room.getRoomCode(), room);
    return { ok: true, room, player };
  }

  joinRoom(code, name) {
    const checked = RoomManager.checkName(name);
    if (checked.error) return { ok: false, error: checked.error };
    const room = this.getRoom(code);
    if (!room || room.isSolo()) return { ok: false, error: RoomError.ROOM_NOT_FOUND };
    if (room.isFull()) return { ok: false, error: RoomError.ROOM_FULL };
    const player = new Player({ id: this.#newId(), name: checked.name });
    if (!room.join(player)) return { ok: false, error: RoomError.ROOM_FULL };
    return { ok: true, room, player };
  }

  getRoom(code) {
    return this.#rooms.get(RoomManager.normalizeCode(code)) ?? null;
  }

  // closes the room when the last player leaves
  leaveRoom(code, playerId) {
    const room = this.getRoom(code);
    if (!room || !room.leave(playerId)) return false;
    if (room.getPlayers().every(player => player.isBot())) {
      room.dispose();
      this.#rooms.delete(room.getRoomCode());
    }
    return true;
  }

  roomCount() { return this.#rooms.size; }

  #uniqueCode() {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(this.#random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.#rooms.has(code)) return code;
    }
    throw new Error('Could not find an unused room code.');
  }
}

let fallbackCounter = 0;
function defaultId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  fallbackCounter += 1;
  return `p${Date.now().toString(36)}${fallbackCounter}${Math.random().toString(36).slice(2, 8)}`;
}
