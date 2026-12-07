// Blackjack Examples - Single Round

import { HouseFactory, Observer, Wallet } from '../src/index.js';
import { FakeCard, FakeDeck, FakeHand } from '../test/fakes.js';

// ana's counter follows her wallet
class ChipCounter extends Observer {
  handleNotification({ change: delta, balance: total, reason: note }) {
    console.log('  [Ana chips] ' + (delta > 0 ? '+' : '') + delta + ' (' + note + ') -> ' + total);
  }
}

// fake cards and hands stand in for the other project classes
function solve() {
  // set up the house objects
  const factory = new HouseFactory();
  const gameDealer = factory.createDealer(new FakeHand());
  const cashier = factory.createCashier({ minBet: 10, maxBet: 500 });

  // each player begins with 1,000 chips
  const ana = { name: 'Ana', wallet: new Wallet(1000), hand: new FakeHand() };
  const ben = { name: 'Ben', wallet: new Wallet(1000), hand: new FakeHand() };
  ana.wallet.addObserver(new ChipCounter());

  // place wagers before dealing
  console.log('Bets');
  cashier.placeBet(ana.wallet, ana.hand, 100);
  console.log('  Ben tries 2,000: ' + cashier.checkBet(ben.wallet, 2000));
  cashier.placeBet(ben.wallet, ben.hand, 50);

  // deal the opening cards
  ana.hand.addCard(new FakeCard('5'));
  ana.hand.addCard(new FakeCard('6'));
  ben.hand.addCard(new FakeCard('10'));
  ben.hand.addCard(new FakeCard('7'));
  gameDealer.receiveCard(new FakeCard('9'));
  gameDealer.receiveHoleCard(new FakeCard('7'));
  console.log('Dealer up card is 9; visible total: ' + gameDealer.getShownTotal());

  // ana doubles on 11 and gets one more card
  console.log('Ana doubles');
  cashier.doubleDown(ana.hand);
  ana.hand.addCard(new FakeCard('K'));
  console.log(
    '  Ana: ' + ana.hand.getValue() + ', wager ' + cashier.getBet(ana.hand) + '. '
    + 'Ben stays at 17.',
  );

  // turn over the hole card and draw to 17 or higher
  gameDealer.playTurn(new FakeDeck(['2', '10']));
  console.log('Dealer total: ' + gameDealer.getShownTotal());

  // settle all wagers
  console.log('Payouts');
  for (const payout of cashier.payEveryone(gameDealer.getHand())) {
    const player = payout.wallet === ana.wallet ? ana : ben;
    console.log(
      '  ' + player.name + ': ' + payout.result
      + ', bet ' + payout.bet + ', paid ' + payout.paid
      + ', balance ' + payout.wallet.getBalance(),
    );
  }

  // clear hands before another round
  gameDealer.resetHand();
  ana.hand.clear();
  ben.hand.clear();
}

solve();
