# The look (priority 3)

- **Tokens only.** Every colour is a theme token (`--ink`, `--soft`,
  `--faint`, `--line`, `--edge`, `--ground`, `--screen`, `--go`, `--warn`,
  `--stop`) or a thing's own (`--tone`, `--tone-fill`). Never a hex, `rgb()`
  or a palette class.
- **Hairlines and ink.** Edges are 1 px of `--edge` or `--line`; what is set
  (a travel, a needle, a cap) is ink; heavier only where it is the value.
- **Colour means "this thing".** A track's band, as `--tone`, on what is that
  track's: a knob's travel, its level line, its notes and clips. Signal
  colours only on what signals (an LED, clipping, in tune).
- **One handle.** Whatever is dragged on a drawing (a point, a band, a velocity, a breakpoint) is an 8 × 8 square of ink on the ground, filled while dragged, with a 44 px target. A position across a whole drawing (a sample's start and end, a playhead) is a line with that square at its foot.
- **Square.** Corners are square; a knob, an LED and a needle's pivot are round. The switch is square too. Never shadcn's `components/ui/` or a `rounded-*` class: the interface's parts are lofisounds' (`react/ui`, `ui.css`).
- **Type.** Geist Mono for everything, Geist for headings; legends 10 px,
  controls 12, body 13, titles 16, numerals 24; the tuner's note is the one
  thing larger (72).

## Anatomy

| Part | Drawn as |
|---|---|
| knob | eleven ticks (ends and middle long, in `--edge`; the short ones between `--line` and `--edge`), a hairline ring, the travel as a 1.5 px arc in `--tone` (ink without one), a 2 px needle in ink; the word under it; the value on a small ink label while turning |
| fader | a 1 px groove with a tick at unity (0 dB on a `dbTaper`), a 2 px travel, a 3 × 20 cap in ink; the value in dB at its end; the level under it on the meter's curve in `--tone`, a held peak tick, a clip latch in `--stop` until touched |
| position | the moment and the length as clocks (12 px, tabular) at either end; a 1 px groove in `--edge`, what has played as a 2 px line in `--tone` (ink without one), the one handle (8 × 8, ink on the ground, filled while dragged, 44 px target) |
| keys | Mjolnir's, as they are: every key outlined in `--edge`, white keys on `--ground`, black keys on `--screen` (outlined, never solid), 0.64 of a white key wide and 58 % of its height; the key's notes carry a dot, its root two; each C and the root named with its octave; a pressed key turns ink |
| fader, upright | the fader turned 90°: the groove stands, unity a short level line across it, the cap 20 × 3, the marks engraved to its left, the value above, the level standing beside it |
| readout | numbers on `--screen`: small, Mjolnir's reading, the word engraved at 10 px and the value beside it on one baseline; large, the LCD, the word above, the value at 24 in tabular figures, what goes with it fainter under it; a value that can be set underlined with dots; one that does something a plain key |
| piano roll | a names column (each C in bold ink), rows outside the key shaded, hairline rows, a heavier line each bar, notes as `--tone` blocks as strong as their velocity with a darker end, the playhead in ink |
| timeline | a ruler with every fourth bar long and the sections on it, lanes with a 3 px `--tone` edge, clips in `--tone` with their notes drawn small, the playhead in ink |
| tuner | the note at 72 px with its octave, cents and Hz under it, a ±50 ruler with a long middle tick and a 3 px needle smoothed ~100 ms; `--go` within ±5; the reference pitch (A4) said and settable |
| scope | Mjolnir's screen, as it is: one-pixel grains of uneven weight (alpha 0.35–1, about one in six left out) on `--ground` with a long exposure (0.22 a frame), held on a rising zero crossing, the zero line dotted every 8 px in `--faint`; ink, or `--tone` inside a track; four readings in its corners, the bottom two centred on one line |
| key | square, 1 px `--edge`, 12 px words, 32 high (24 dense, 40 big and under a finger), icons 16 (12 dense); `primary` and pressed are inverted (ink ground, ground ink), one primary to a view; `ghost` shows only a wash under the pointer; `destructive` says it in its word and edge, never a red fill; an LED beside its word |
| keys side by side | a segmented choice or a transport: the keys share their edges, the chosen one inverted |
| switch | square: a 1 px `--edge` box 32 × 18 (24 × 14 small, 40 × 22 under a finger) with a square slider 3 px in; off, the slider left in `--edge` on the ground; on, the box ink and the slider, in the ground's colour, right, in 140 ms. Never a pill |
| checkbox · radio | both square, 16 with a 40 px target, the word part of it; a checkbox checked is inverted with a tick; a radio shows an 8 × 8 square of ink |
| field | a 1 px `--edge`, 32 high, 8 px in; its word engraved above at 10 px, help under it fainter; typing turns the edge ink (no glow); an error in words beside the red LED, the edge in `--stop`; a unit engraved inside |
| command (the palette) | the menu's hand over a dialog a third of the way down: the field after the search icon on a line of `--edge`, 40 high; each group's word engraved over a line; rows of 32 (40 under a finger) parted by lines; the one the arrows are on on the hover ground with a 2 px rule of ink |
| menu · select's list | Mjolnir's: a hairline box on the popover, the title engraved above a line, rows of 32 (40 under a finger) parted by lines, a wash under the pointer, the chosen one on a 2 px rule of ink in bold, the shortcut engraved at its end, the red LED on what cannot be put back |
| command | the menu's hand: the search on a hairline with its icon, rows of 32 (40 under a finger) parted by lines, groups under an engraved word, a wash on the highlighted row, the chosen one on a 2 px rule of ink, the shortcut engraved at its end, the red LED on what cannot be put back; nothing found said in words |
| popover | a dialog's hairline box at the trigger, no shadow, no arrow; its title in ink at 12 bold, its words fainter; a command inside it reaches its edges |
| tabs | words on a hairline, the open one ink, bold, on a 2 px rule; or keys (`variant="keys"`) |
| tag · kbd · tooltip | a tag 18 high, 10 px, outlined (inverted when it is the news, its LED for a state, its band for a track); a kbd a small outlined cap; a tooltip an ink label like the knob's readout, no arrow |
| panel · dialog · message | a hairline box, no shadow, no radius; a panel's word engraved in its head; a dialog's title in Geist at 16, keys at its foot, the safe one first; a message's LED its only colour |
| transport | its keys side by side (to the start, play as a toggle with its LED, stop, the app's own), the readout in 13 px tabular numerals (bar.beat in weight 500, then the time with tenths, the length faint), the position bar filling the rest; on a phone the bar and then the aside go under the keys |
| position | a 1 px `--edge` groove, what has played as a 2 px travel in ink, sections as 5 px ticks over it, the playhead a 1 px line of ink 20 high with the one handle (8 × 8, filled while dragged) at its foot, a 44 px target |
| scrollbar | thin, square, the thumb in `--edge` on no track, the same in every container that scrolls (`ui.css`) |
| fold | a panel's head the panel's width: its icon, its word in Geist 13, what it holds faint (a tag for a count), a chevron that turns; a hairline under it; the body opens to its own height in `--dur-base`; `quiet` inside a panel: the word alone in the body's type |
| swatch | a key showing the colour, square, 4 px in; its popover a hairline box with the area, the hue strip and the hex typed; their thumbs the one handle |
| progress | the fader's groove without a cap, the travel 2 px in ink (or `--tone`); unknown, a block that steps |
| fader, up | the same fader stood up for a drawbar or a wheel: a 1 px groove, the travel as a 2 px line from its anchor, a 20 × 3 cap across, the word under it, the value over it while it moves |
| envelope | a baseline in `--edge`, the shape as a 1.5 px `--tone` line over `--tone-fill`, one handle per stage (the attack's peak, the hold's end, the decay's end with the sustain, the release's end), each moving only its own stage; a handle's value on a small ink label while dragged |
| plot | a 20 Hz–20 kHz log ruler (lines at 100, 1k, 10k) and a dB grid in `--line` with its 0 line in `--edge`, on `--screen`; the curve 1.5 px in `--tone` over a wash of `--tone-fill` |
| wavetable | on `--screen`: the frames one behind the other in perspective, hairlines of ink fading with distance (a dozen at most); the frame that plays in front, 1.5 px `--tone` over `--tone-fill` down to its middle line, dotted every 8 px in `--faint`; "n / N" in the top right |
| readout | the word engraved above (10 px, uppercase, `--faint`), the value in tabular figures (24 px on a screen, 13 px in a row) in ink, what goes under it at 10 px; a settable value dotted under in `--edge` |
