const screens = {
  title: document.querySelector('#title-screen'),
  table: document.querySelector('#table-screen'),
  rules: document.querySelector('#rules-screen'),
  endgame: document.querySelector('#endgame-screen'),
  lobby: document.querySelector('#lobby-screen'),
  mode: document.querySelector('#mode-screen')
};

// TODO: Edit these sections if the team changes any of the rules.
const rules = {
  basics: {
    title: 'Basics',
    content: `<p><strong>Goal:</strong> Build a hand worth exactly 21, or get as close to 21 as possible without busting.</p>
      <p><strong>Busting:</strong> Going over 21 means you lose.</p>
      <p><strong>Card values:</strong> Face cards (King, Queen, and Jack) are worth 10. Aces are worth 1 or 11. Number cards are worth their number.</p>
      <p><strong>Set up:</strong> Each player receives two cards. The dealer receives one face-up card and one face-down card.</p>`
  },
  turn: {
    title: 'Your turn',
    content: `<p>Evaluate your hand and choose an action:</p>
      <ul><li><strong>Hit:</strong> Take another card and add it to your total.</li>
      <li><strong>Stand:</strong> Keep your current total and end your turn.</li>
      <li><strong>Double down:</strong> Double your bet, take one final card, and automatically stand.</li>
      <li><strong>Split:</strong> If you have a pair, split it into two hands by placing a second bet equal to your first.</li></ul>
      <p><strong>Betting:</strong> Place your initial wager within the table's posted minimum and maximum before cards are dealt. Extra bets may be placed for doubling down or splitting pairs.</p>`
  },
  dealer: {
    title: "Dealer's turn",
    content: `<p>After all players finish their turns, the dealer plays.</p>
      <p>The dealer must hit until reaching 17 or higher.</p>
      <p>If the dealer busts by going over 21, all players who did not bust win.</p>`
  },
  winning: {
    title: 'Winning and payouts',
    content: `<p><strong>Standard win:</strong> Pays 1:1 when your hand beats the dealer without busting, or when the dealer busts.</p>
      <p><strong>Push/tie:</strong> Your original bet is returned. Nobody wins or loses.</p>
      <p><strong>Lost/bust:</strong> Going over 21, or ending with a lower total than the dealer, forfeits your bet.</p>`
  }
};

function showScreen(name) {
  const current = Object.values(screens).find((screen) => !screen.classList.contains('is-hidden'));
  const next = screens[name];

  if (current === next) return;

  if (current) {
    current.classList.add('fade-out');
    window.setTimeout(() => {
      current.classList.add('is-hidden');
      current.classList.remove('fade-out');
      next.classList.remove('is-hidden');
      next.classList.add('fade-in');
      window.setTimeout(() => next.classList.remove('fade-in'), 450);
    }, 260);
  } else {
    next.classList.remove('is-hidden');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderRule(name) {
  const rule = rules[name];
  document.querySelector('#rule-content').innerHTML = `<h3>${rule.title}</h3>${rule.content}`;
  document.querySelectorAll('[data-rule]').forEach((button) => {
    button.classList.toggle('is-selected', button.dataset.rule === name);
  });
}

// Play opens the mode screen: Single Player or Multiplayer.
// Multiplayer opens the create/join lobby (SCRUM-29).
document.querySelectorAll('[data-action="play"]').forEach((button) => button.addEventListener('click', () => showScreen('mode')));
document.querySelectorAll('[data-action="multiplayer"]').forEach((button) => button.addEventListener('click', () => showScreen('lobby')));
document.querySelectorAll('[data-action="rules"]').forEach((button) => button.addEventListener('click', () => { renderRule('basics'); showScreen('rules'); }));
document.querySelectorAll('[data-action="home"]').forEach((button) => button.addEventListener('click', () => showScreen('title')));
document.querySelectorAll('[data-rule]').forEach((button) => button.addEventListener('click', () => renderRule(button.dataset.rule)));
// End Game reads the latest table result and chip total (table.js); sample values are the fallback
renderRule('basics');
