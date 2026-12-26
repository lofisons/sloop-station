// Written by tools/silk.mjs from lofisons/lofisounds (MIT, see LICENSE.txt here). Do not edit.
// One clock for everything that moves. A thing asks for frames only while it
// is not at rest, and with reduced motion it is in its place at once.



const asked = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
export const motion = { on: true, get still() { return !this.on || asked.matches; } };

/** What a click feels like, if the app gives it one: `feel.tick(force)`. Silent by default. */
export const feel                                             = { tick: null };
export const click = (force = 1) => feel.tick?.(force);

const live = new Map             ();
let raf = 0, last = 0;
function tick(now        ) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const [m, draw] of live) {
    m.step(dt);
    if (m.resting) live.delete(m);
    draw();
  }
  raf = live.size ? requestAnimationFrame(tick) : 0;
}
/** Draws `m` until it rests. */
export function wake(m       , draw      ) {
  if (motion.still) {
    m.settle();
    live.delete(m);
    return draw();
  }
  live.set(m, draw);
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
}
/** Stops drawing it where it is: it left the page, or something else draws it. */
export const sleep = (m       ) => void live.delete(m);
