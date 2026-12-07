// Blackjack Shared - Observer Pattern

import { mustOverride, preventDirectNew } from './abstract.js';

// abstract - receives news about a change
export class Observer {
  constructor() {
    preventDirectNew(new.target, Observer);
  }

  handleNotification(event) {
    mustOverride(this, 'handleNotification');
  }
}

// abstract - stores observers; Wallet extends this class
export class Subject {
  #observers = new Set();

  constructor() {
    preventDirectNew(new.target, Subject);
  }

  // throws TypeError when the value is not an Observer
  addObserver(observer) {
    if (!(observer instanceof Observer)) throw new TypeError('Pass an Observer to addObserver().');
    return this.#observers.add(observer);
  }

  removeObserver(observer) {
    this.#observers.delete(observer);
  }

  // invoke after a change; each observer receives a frozen copy
  // log and skip observers that throw
  notifyObservers(event) {
    const eventCopy = Object.freeze({ ...event });
    // a snapshot lets observers remove themselves during delivery
    for (const observer of [...this.#observers]) {
      try {
        observer.handleNotification(eventCopy);
      } catch (error) {
        console.error(observer.constructor.name + '.handleNotification() threw:', error);
      }
    }
  }
}
