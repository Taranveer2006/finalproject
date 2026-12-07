# FinalProject

Multiplayer Blackjack website for Team Stack, Crackle, Pop! (CSC 131).

## Run it

You need [Node.js](https://nodejs.org) 18 or newer. No packages need installing.

| Command | What it does |
| --- | --- |
| `npm start` | Starts the website at http://localhost:8080 (Ctrl+C to stop) |
| `npm test` | Runs every automated test in `test/` |
| `npm run example` | Plays one sample round in the terminal |

Open the site with `npm start` rather than double-clicking `ui/index.html`: the table imports
the game classes from `src/`, and browsers block those imports for pages opened as files.

### Playing solo (SCRUM-51)

Enter your name on the home page and click **Play Solo**. You can also choose **Play**,
then enter a name and select **Play Solo** on the mode screen. A private table opens with
you as host and Chip, a player labeled **BOT**. No room code is needed or displayed;
other players cannot join the solo table.

Place your bet, then Deal. Chip bets the table minimum automatically each round and
plays its own hand against the dealer: hit on 16 or less, stand on 17 or more (including
soft 17), with no double down or split. Each bot decision takes about one second and is sent
immediately to your screen using a solo event stream, without waiting for the next poll.
Normal network and browser scheduling can add a small delay; polling remains a fallback
if the connection drops. Results and payouts follow the same rules as human hands; the
bot's result labels are WIN, LOSE, PUSH, BLACKJACK or BUST.

Play next round places a fresh bot wager; Play Again resets both balances. If Chip
has fewer chips than the minimum at the start of a round, the solo game adds only the
shortfall before placing the minimum bet, so the bot always participates. This practice
funding applies only to the solo bot; human balances and multiplayer betting rules
are unchanged. Leaving closes the solo table, event stream and pending bot moves.

`BotPlayer` extends `Player`; its default `StandOn17Strategy` is a separate, replaceable
class. `GameRoom` owns the server timers, so bot moves do not depend on browser clicks
or polling. Tests in `test/bot.test.js` use fixed decks and an injected clock to check
one-second delays, repeated hits, all five results, minimum bets and cleanup. The HTTP
suite also verifies real automatic turns and immediate event-stream delivery.

### Playing with friends (rooms)

Click **Play**, enter a name, then **Create** a room or **Join** one with its 6-character code.
The room code shows above the table; share it so others can join (up to 5 players).

- To try it alone, open a second browser tab (or a private window) and join your own code.
- To play from another device on the same Wi-Fi, open `http://<this computer's IP>:8080`.
- Rooms live in the server's memory, so stopping `npm start` closes them.

## Code layout

| Folder | Contents |
| --- | --- |
| `src/cards` | `Card`, `Deck` (52 cards, shuffle, draw) and `Hand` (ace rule, bust, blackjack) |
| `src/players` | `Player`: a seated person with a `Hand` and a chip `Wallet`; `BotPlayer` and `StandOn17Strategy` for solo play |
| `src/game` | `BlackjackGame` (seats, host, wagers, deal, turns, dealer actions, payouts, next round), plus `GameState` and `PlayerAction` |
| `src/rooms` | `RoomManager` (room codes, create, join, leave) and `GameRoom` (one table) |
| `scripts` | `npm start` server: serves the site and the room API in `scripts/app.js` |
| `src/dealer` | `Dealer` and the dealer's hit rules |
| `src/money` | `Cashier`, `Wallet` and the bet classes |
| `src/winning` | `Referee`, which decides each hand's result |
| `ui` | The web pages: title screen, rules book, lobby, game table and end screen |
| `test` | Automated tests (`node --test`) |

## Features

- **SCRUM-6 See a Dealt Hand:** the host clicks Deal; every seated player gets two face-up
  cards, the dealer gets one face-up and one face-down card, and every total is shown except the
  dealer's while a card is hidden. Empty seats get no cards and only the host can deal.
  Card art comes from `ui/assets/cards.png` (13 ranks x 4 suits, plus card backs in row 5).
- **SCRUM-29 Create or Join a Game:** enter a name (1-12 characters), then create a room and get
  a 6-character code, or join a friend's room with theirs. The creator is the host. A full room
  shows "This room is full", an unknown code shows "Room not found", and a blank name shows
  "Enter a name". Anyone who joins mid-round sits out until the next deal. If the host leaves,
  the next player becomes host; the room closes when the last player leaves.
- **Bet, Double Down and Split:** players wager 10 to 500 chips before the deal, using a quick
  chip or entering an amount, and may withdraw the wager before cards are dealt. Only bettors play,
  and the host can deal after the first wager. On your turn, Hit, Stand, Double down (double your
  wager with your first two cards, then draw one card) or Split a pair into two hands with matching
  wagers, played in sequence. Unavailable actions appear greyed out.
- **Dealer Plays, Round Results and Next Round:** when all hands finish, the dealer reveals the
  hidden card and draws to at least 17 (unless all hands bust). Each hand displays Win, Blackjack
  (pays 3:2), Push, Lose or Bust, along with the chip change; the status line totals your round.
  The host selects Play next round to clear the cards and reopen betting.
- **Keep My Chip Balance Between Rounds:** each player begins with 1,000 chips. Your balance
  appears below the table and at every seat, persists across rounds and page refreshes, and appears
  in End Game. Players below the minimum wager can watch from their seat.
