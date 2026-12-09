# Motion

How a lofisounds part moves, after Emil Kowalski's design-engineering rules
(github.com/emilkowalski/skills, `emil-design-eng`). The sheets already do
all of this. An app's own CSS follows the same rules.

- **Should it move at all?** Something done hundreds of times a day, or
  opened by a key, does not move: the command palette, a pad, a step, a key
  of the keyboard, a knob's value. Motion is for what is seen rarely: a
  menu, a dialog, a toast, a face arriving.
- **The curve is an ease-out.** `--ease` is `cubic-bezier(0.23, 1, 0.32, 1)`:
  it answers at once and settles. `--ease-in-out` is for something already
  on screen that moves. `--ease-drawer` is for a sheet. Never use ease-in.
- **Short.** A key's ground changes in 120ms, a switch's slider travels in
  140ms, a tooltip takes 140ms, a menu 180ms and a dialog 220ms. A popup
  leaves faster than it came (120–150ms).
- **A key answers the hand.** In 2.0 a pressed key fills with ink, and the
  primary key travels its lift (`translate`); it does not scale. (1.x:
  `:active` was `scale: 0.97`.)
- **Nothing grows from nothing.** A popup enters from `scale: 0.96` and
  opacity 0, never from `scale(0)`. It grows from the key that opened it
  (`transform-origin: var(--transform-origin)`, which the UI SDK sets). A
  dialog grows from its centre.
- **The UI SDK's hooks.** A popup's first frame is `[data-starting-style]`
  and its last is `[data-ending-style]`. The SDK waits for the transition
  before it takes the popup away, so use transitions, not keyframes. A
  tooltip after the first carries `[data-instant]` and comes at once.
- **Hover only where there is a hover.** A `:hover` that paints goes inside
  `@media (hover: hover) and (pointer: fine)`, so a tap on a phone leaves
  nothing lit behind.
- **Less motion asked** (`prefers-reduced-motion: reduce`): nothing travels
  or scales. Opacity and colour may still fade.
- **Numbers that change hold their width** (`tabular-nums`).
- **What the hand sets follows it 1:1.** A knob, a fader, a step's level, a
  handle, the playhead: no transition on a value while it is dragged or
  played (a pad or a key may light at once and let go over a moment; the
  light never eases in).
- **Move by transform, not by layout.** A bar that grows is `scale`d from its
  start (the progress' travel is the groove scaled by `--value`), a block
  that travels is `translate`d. The fold's height is the one exception: what
  is under it has to follow.
- **A state never changes an edge's width.** A chosen or open thing keeps its
  outline and fills with ink (or, the palette's row in use, draws a rule of
  ink inside it with `box-shadow: inset`), so nothing in it moves.
- **Open is shown, not hovered.** A key whose menu, list or popover is open
  (`[aria-expanded="true"]`) keeps the wash; a menu's row is washed by
  `[data-highlighted]`, and a bare `:hover` only behind the
  `(hover: hover) and (pointer: fine)` gate.
- Square stays square: motion is opacity, `scale` and `translate` only,
  never a radius. The one shadow that moves is the primary key's lift,
  closing as the key travels it.

## Under a finger

After Emil Kowalski's `mobile-native` and `gestures` rules. The sheets do it
for their parts; an app's own parts do the same.

- **No grey flash.** `-webkit-tap-highlight-color: transparent` (set on
  `:root` by `ui.css`): each part answers under the hand itself.
- **No wait for a second tap.** Keys, switches, tabs, a loop's cell:
  `touch-action: manipulation`. What is dragged (a knob, a fader, the
  keyboard, the pads, a note): `touch-action: none`. What scrolls and holds
  something dragged (the piano roll): `pan-x pan-y`.
- **A control is not text.** `user-select: none` (and `-webkit-` with it) on
  keys and on what is dragged, never on words that are read.
- **A scroll stops at its end.** A list, a dialog, a row of tabs that scroll:
  `overscroll-behavior: contain`, so the page behind never moves.
- **Typed words are 16 px under a finger** (`@media (pointer: coarse)`):
  under that, iOS zooms in on focus. Never `user-scalable=no` or
  `maximum-scale=1` in the app's viewport to hide it.
- **A drag holds its pointer.** The primitives capture it, take one pointer at
  a time, end on `pointercancel` and go back on Escape; an app's own drag does
  the same.
