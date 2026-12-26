// Written by tools/silk.mjs from lofisons/lofisounds (MIT, see LICENSE.txt here). Do not edit.
// The two physical laws of Silk, without a DOM: how high a part stands
// (Body) and how far its second ink has slipped (Register). Both are drawing
// only. Neither is ever read back as a value: what the hand sets is in the
// host at once, and these say how it looks on the way.
import { Spring } from "./spring.js";

/** The springs, in one place. Omega is how fast, zeta how soon it stops ringing. */
export const FEEL = {
  /** Going down under a finger: about 65 ms, no ringing. */
  press: { omega: 62, zeta: 1 },
  /** Coming back up: Kinu's own, quicker and with a hair of ringing. */
  release: { omega: 30, zeta: 0.62 },
  /** A needle or a cap going to a value nobody is dragging (a reset, a preset). */
  travel: { omega: 30, zeta: 0.72 },
  /** The second ink finding its place again. */
  register: { omega: 17, zeta: 0.78 },
}         ;


/** Kinu's springs rest at 0.005, made for thousandths: small things are drawn at this scale. */
const FINE = 1000;

function tune(s        , feel      ) {
  s.omega = feel.omega;
  s.zeta = feel.zeta;
}

/**
 * How high a part stands over its plate, in px. It rests at `rest`, a press
 * takes it to `down`, and a thing that is on may rest lower (`stand`).
 */
export class Body {
          s        ;
          held = false;
          at        ;
           down        ;
  constructor(rest        , down = 0) {
    this.at = rest;
    this.down = down;
    this.s = new Spring(rest * FINE, FEEL.release);
  }
  /** Never under the plate: a spring may ring past the bottom, a thing does not. */
  get z() {
    return Math.max(0, this.s.value / FINE);
  }
  get resting() {
    return this.s.resting;
  }
  /** `force` 0..1: a soft touch does not take it all the way down. */
  press(force = 1) {
    this.held = true;
    tune(this.s, FEEL.press);
    const f = Math.min(1, Math.max(0, force));
    this.s.set((this.at + (this.down - this.at) * f) * FINE);
  }
  release() {
    this.held = false;
    tune(this.s, FEEL.release);
    this.s.set(this.at * FINE);
  }
  /** Where it rests from now on (a key that is on stays lower). */
  stand(rest        ) {
    this.at = rest;
    if (!this.held) this.release();
  }
  /** Struck by the music, not by a hand: a push down, in px, that it recovers from. */
  strike(px        ) {
    if (this.held) return;
    tune(this.s, FEEL.release);
    this.s.set(this.at * FINE, { velocity: -px * FEEL.release.omega * 2.2 * FINE });
  }
  settle() {
    this.s.snap(this.held ? this.s.target : this.at * FINE);
  }
  step(dt        ) {
    this.s.step(dt);
    return this.z;
  }
}

/**
 * The second ink. It follows a value through a spring, so it is behind while
 * the value runs and exactly under it when the value is still: `slip` is the
 * distance, and at rest it is 0, not nearly 0.
 */
export class Register {
          s        ;
          v        ;
  /** With FEEL.travel it is a needle going to a value nobody drags. */
  constructor(value        , feel       = FEEL.register) {
    this.v = value;
    this.s = new Spring(value * FINE, feel);
  }
  get at() {
    return this.s.resting ? this.v : this.s.value / FINE;
  }
  get slip() {
    return this.s.resting ? 0 : this.s.value / FINE - this.v;
  }
  get resting() {
    return this.s.resting;
  }
  follow(value        ) {
    this.v = value;
    this.s.set(value * FINE);
  }
  /** At a value, with no way there: what a hand drags. */
  snap(value        ) {
    this.v = value;
    this.s.snap(value * FINE);
  }
  /** Knocked out of place, `speed` a second, and back by itself. */
  kick(speed        ) {
    this.s.set(this.v * FINE, { velocity: speed * FINE });
  }
  settle() {
    this.s.snap(this.v * FINE);
  }
  step(dt        ) {
    this.s.step(dt);
    return this.at;
  }
}

/** A detent: values this near `centre` are the centre. All in shares of the travel. */
export const detent = (share        , centre        , width = 0.02) => (Math.abs(share - centre) <= width ? centre : share);
