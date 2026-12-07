// Blackjack Money - Chip Checks

// valid chips are whole safe integers greater than zero
export function isChipAmount(amt) {
  return Number.isSafeInteger(amt) && 0 < amt;
}

// what supplies the label used in the error, for example A bet
export function assertChipAmount(amt, what, { allowZero = false } = {}) {
  const valid = isChipAmount(amt) || (allowZero && amt === 0);
  if (valid) return;
  const range = allowZero ? ' (zero or more)' : ' above zero';
  throw new RangeError(
    `${what} must be a whole number of chips${range}. Received: ${amt}`,
  );
}
