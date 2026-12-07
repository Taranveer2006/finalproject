// Local web server for the game: npm start, then open http://localhost:8080
// The pages import the game classes from src/ (browsers only allow that over http://),
// and the room API in scripts/app.js lets several tabs or devices share a room.
// To play from another device on the same Wi-Fi, open http://<this computer's IP>:8080

import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp } from './app.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT) || 8080;

createServer(createApp({ root: ROOT })).listen(PORT, () => {
  console.log(`Blackjack is running at http://localhost:${PORT}  (Ctrl+C to stop)`);
});
