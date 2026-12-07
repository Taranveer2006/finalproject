// Live solo bot moves; multiplayer keeps the existing polling behavior.
export class SoloUpdates {
  #source = null;
  #session = null;
  #getSession;
  #onView;
  #onClosed;
  #EventSource;

  constructor({ getSession, onView, onClosed, EventSource = globalThis.EventSource }) {
    this.#getSession = getSession;
    this.#onView = onView;
    this.#onClosed = onClosed;
    this.#EventSource = EventSource;
  }

  connect(session) {
    if (!session || !this.#EventSource) return; // normal polling is the fallback
    if (this.#source && this.#sameSession(session, this.#session)) return;
    this.close();
    const source = new this.#EventSource(`/api/rooms/${encodeURIComponent(session.code)}/events?playerId=${encodeURIComponent(session.playerId)}`);
    this.#source = source;
    this.#session = { ...session };
    const isCurrent = () => this.#source === source && this.#sameSession(session, this.#getSession());
    source.onmessage = event => {
      if (!isCurrent()) return;
      let view;
      try { view = JSON.parse(event.data); } catch { return; }
      if (view.you) this.#onView(view);
      else this.#onClosed();
    };
    source.addEventListener('room-closed', () => {
      if (isCurrent()) this.#onClosed();
    });
    // EventSource reconnects automatically; polling resumes while it is disconnected.
  }

  isLive() { return this.#source?.readyState === 1; }

  close() {
    this.#source?.close();
    this.#source = null;
    this.#session = null;
  }

  #sameSession(a, b) { return a?.code === b?.code && a?.playerId === b?.playerId; }
}
