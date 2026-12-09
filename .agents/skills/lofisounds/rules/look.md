# The look (priority 3)

The look is **ultramar print** (2.0). Its rules are `docs/08-design-system.md`;
its specification is the approved boards in `lofisounds/showcase/reference/`
(02 for the interface's parts, 03 for the audio parts, one per app's window).
Where a part differs from its board, the board is right. Every measure below
is read from `lofisounds.css` and `ui.css`; the same anatomy is beside each
part in the showcase.

- **Tokens only.** Every colour is a theme token (`--ink`, `--soft`,
  `--faint`, `--line`, `--edge`, `--ground`, `--shade`, `--peach`, `--go`,
  `--warn`, `--stop`) or a thing's own (`--tone`, `--tone-fill`). Never a
  hex, `rgb()`, `oklch()` or a palette class. Tokens come from
  `templates/shared/tokens.json`. On the boards `--mut` is `--faint` (the
  muted foreground).
- **Two weights of line.** A thing's edge is `var(--edge-w) solid var(--edge)`
  (2 px of ink). A division inside a thing is 1 px (`--hair-w`, in `--line`
  or `--edge`). What is as small as a legend is outlined in 1.5 px, as the
  boards draw it: a tag, a kbd, an LED, a step, a lane's M and S, a mention,
  a measure's bar. A screen (the scope, the wavetable, the waveform, the
  timeline) is framed by a hairline of ink.
- **Printed.** No gradient, blur, glow, soft shadow or radius. The only
  shadow is the hollow hard one: `var(--float)` (5 px, on what floats over
  the page: a menu, a list, a popover, a toast, a dialog, the palette) and
  `var(--lift)` (4 px, on a view's one primary key). A knob's cap has its own
  hard shadow (2 px; 3 px from 96 px up).
- **Pressed and chosen fill with ink.** A key under the hand, a toggle that
  is on, the chosen row of a list, the palette's current row, an open
  select's key, a pad struck, a chosen clip: ink, with its word in the
  paper's colour. The primary key travels its lift. The pad in hand is
  shaded (`--selected`), not in negative.
- **Colour means "this thing".** A track's band, as `--tone`, flat, on what
  is that track's: a knob's travel, its notes and clips, its steps, its tag,
  its plate's top edge (`data-band`, 4 px). Never on a key, a field or a
  panel. Signal colours only on what signals (an LED, a clip, a peak); the
  playhead, an automated knob's travel and the focus ring are vermilion
  (`--stop`, `--focus`). Peach is what prints off register (the scope's
  second line, the display's misprint, a tuner in tune) and a held piano key.
- **One handle.** Whatever is dragged on a drawing (an envelope's stage, a
  plot's band, the xy pad's point) is a 10 px square outlined in 2 px of ink
  on the ground, solid ink in the hand, with a 44 px target. A position's
  handle is an upright plate of 8 × 16; a velocity's stem has a 6 px square
  head of ink.
- **Square.** Corners are square. Round is only for what is round in the
  world: a knob, an LED, a radio, a needle's pivot, a disc. The switch and
  the checkbox are square. Never shadcn's `components/ui/` or a `rounded-*`
  class.
- **Type.** Geist Mono for the interface (keys, legends and tabs in
  capitals; a thing's own name keeps its case, `data-keep-case`); Geist for
  a paragraph that is read; Dela Gothic One (`Display`) for a view's one
  loud word and a dialog's question, its katakana (`Kana`) as an ornament;
  Geist Pixel (`--pixel`, `templates/shared/fonts/GeistPixel.woff2`) for a
  screen's numerals. A legend is capitals at 600, 0.1em apart: 10.5 px in
  the interface's parts, 10 px (`--t-legend`) on the audio parts. Small text
  (a key's word at 32 high, a tab, a tooltip, a shortcut) is 11 px; what is
  typed or listed (a field, a list's row, a toast) is 12.5 px at 500; a key
  40 high is 12 px; the palette's field 14 px. Nothing under 10.
- **Paper.** The app's ground carries the grain (`--paper`) and, in the
  light only, a vignette toward its edges (`--paper-edge`), both set by
  `[data-app]`; plates and controls are flat on it.
- **Focus.** The keyboard's ring is 2 px of vermilion (`--focus`), 2 px off
  the part (3 px off a knob; inside a line tab).
- **Off.** A part that cannot be used is the same part printed at 40 %.

## Anatomy: the audio parts

| Part | Drawn as |
|---|---|
| knob | from its edge inward: the travel, a 3 px arc in ink (`--tone` inside a thing; an app may print it in peach, as a pan); eleven ticks of ink, each 4 px long and a degree and a half wide, so a big knob's are heavier (only the ends and the middle under 36 px); the cap, 24 px smaller than the knob from 56 px up (smaller knobs keep a cap that can be read), a flat disc of `--ground` outlined in 2 px of ink, its lower right shaded (`--shade`), with one hard shadow (2 px; 3 px from 96 px); a 2.5 px needle from its middle (3 px from 96 px). Its word under it in bold capitals; with `showValue` the value under that at 10.5 px in `--soft`; from 96 px up (`data-size="big"`) the value is 20 px in the pixel face. In the hand the cap is ink and its shadow peach; the keyboard's ring is round the whole knob, 3 px off; off, 40 %; `automated`, the travel is vermilion with an 8 px vermilion lamp ringed in 1.5 px of ink at its upper right |
| fader | a 1 px thread with a tick at unity (0 dB on a `dbTaper`), the travel a 2 px line, the cap a plate of 10 × 20 (20 × 10 upright) outlined in 2 px of ink on the ground with a 2 px line across its middle, solid ink while held; the value at its end; across, the level under it in `--tone` with a held peak and a clip that stays lit until touched |
| fader, upright | the same fader stood up for a drawbar or a wheel (`orientation="vertical"`, `anchor`, `length`): the travel from its anchor, the cap 20 × 10, the word under it, the value over it while it moves |
| fader, a mixer's strip | `orientation="vertical" length="fill" showValue level`: the thread alone, the strip's height, no travel and no tick on it; the level beside it, 6 px off; the value under both, centred, 11 px at 500 in ink; with `marks`, the dB written to the left of the thread, each at its short tick. The strip itself (band along the top, name, M and S keys) is the app's: a plate with `data-band` and two toggles |
| level, upright | a column 5 px across outlined in 1 px of ink that fills with ink from the bottom; the peak held a 1.5 px vermilion tick across it; no mark at full scale |
| wheel | the upright fader with `className="lofi-wheel"` (pitch, mod): a slot 26 px across outlined in 2 px of ink with a hairline scale every 6 px, no thread and no travel; the cap a plate 10 high across the whole slot, ink while held; its name under it in capitals. `length` is its travel; the slot is 10 px taller |
| position | the played time and the length in the pixel face (20 px) at either end (`clocks`); a hairline groove of ink, what has played a 2 px line (`--tone` inside a thing), sections as short ticks over the groove, and the one handle, an upright plate of 8 × 16 outlined in ink, ink while held, with a 44 px target |
| keys (the piano) | a thing, the same in both themes: one outline of 2 px round all the keys, white keys cream (`--piano-key-white`) parted by 1 px hairlines, black keys solid ink (`--piano-key-black`), 0.7 of a white key wide and 60 % of its height; each C named at its foot in small capitals (and the root, with a `scale`, whose notes carry a dot); a held key is `--peach`, a black one too; `names` and `marks` for a kit |
| disc | one flat CD as its outline: edge and hole 2 px, a CD's rings hairlines, nothing filled, no shadow; its picture inside the band (`--lofi-disc-at` says which part shows), or its title bent over the hub and its artist in katakana under it; under 120 px (`data-size="small"`) no fine rings and no words, and the hole is 1.5 px; it may turn (`spinning`; still under reduced motion) |
| pads | plates outlined in 2 px of ink, 6 px apart: the number small and soft in the top left, the name bold in the bottom left, the pad's band only as an 8 px square LED ringed in 1.5 px in the top right; a pad under a finger is solid ink with its name in the ground's colour; lit by the app (`lit`) it is ink as strong as the hit; the pad in hand (`selected`) is shaded |
| step lane | the lane's name in capitals (outlined when `active`), sixteen steps 28 high (40 under a finger) outlined in 1.5 px of ink (fainter where the step is off), 4 px apart with a breath before each beat, then its M and S keys (`muted`, `solo`, `onMute`, `onSolo`: 22 px wide, 1.5 px of ink, ink while on); a step that is on is its lane's band, flat, as high as its level; the step that sounds is printed in negative, ink where it is on and shaded where it is not |
| piano roll | the side a piano (black keys solid ink, every natural named, each C with its octave); an exact 1 px grid (a hairline under each row and on each beat, a line of ink on each bar, rows outside the key shaded); notes straight rectangles in `--tone` as strong as their velocity, outlined in 1 px of ink; the one picked and the one that sounds solid ink; the playhead vermilion with its mark at the top. Each optional: a ruler of bars (`ruler`), a dashed marquee with a wash (`marquee`), a lane of velocities, a stem a note with a 6 px square head (`velocities`) |
| timeline | one hairline frame of ink; a ruler of bar numbers over a line of ink with the sections named on it; a hairline down each bar through every lane, lanes parted by hairlines; a clip a straight rectangle flat in its track's band with a 1 px edge of ink, its name in small capitals in its corner and its notes as short ticks of ink along its foot; the chosen clip in negative; the playhead a vermilion line. With `heads` each track's name stands to the left beside a chip of its colour; with `heads={false}` a clip says its track after its own name |
| tuner | the note in the pixel face (72 px in the app) with its octave, cents and Hz a legend under it; a ±50 ruler, a 1 px thread of ink with the middle tick long, the ±5 it must fall in between two hairlines, and a 2 px needle of ink with a 6 px square head. In tune, that span is printed in peach and the note goes off register in it; no signal colour. The reference pitch is said and can be set |
| scope | a hairline frame of ink on the page over a faint grid of dots (6 px apart); the signal as one 2 px line of ink, and behind it the same line printed off register, 2.5 px down and to the right, in peach (`--tone` inside a track); flat, no trail; held still on a rising zero crossing; readings in capitals in its corners, 8 px in and 6 from the edge; a reading may be a key |
| wavetable | the scope's hairline frame, 120 high; the frame that plays a 2 px line of ink over a flat fill down to its foot (peach; `--tone` inside a thing), the table's other frames behind it as hairlines of ink; the table's `name` top left and "n / N" top right, in capitals |
| envelope | a frame outlined in 2 px of ink with hairlines at its quarters; the shape a 2 px line of ink with sharp corners over a flat fill the grid shows through (peach; `--tone` inside a thing); a handle a stage (the attack's peak, the hold's end, the decay's end, the plateau's end for the sustain, the release's end), each moving only its own stage; under the frame, every stage's letter and value at 11 px |
| plot | a frame outlined in 2 px of ink; a 20 Hz to 20 kHz log ruler (hairlines at 100, 1k, 10k) and a dB grid of hairlines; the response a 2 px line (ink; `--tone` inside a thing) over a flat shade of it; with `bands`, a handle a band and the decades said under the frame (`ruler`; `ruler={false}` where a header says them) |
| xy pad | a ground outlined in ink; two hairlines of ink through the point from edge to edge; the quarter below and left of the point printed with dots (ink, 6 px apart); the one handle; under the pad each axis names its setting and its value |
| waveform | one hairline frame of ink; the recording's shape a hairline of ink, what plays filled flat in its band (peach without one); the zero line a hairline; each hit a short tick of ink on the top edge; start and end lines of ink with the square handle at their foot; the loop a bracket of ink; legends in capitals in the corners, their numerals in the pixel face |
| gain reduction | the level's slot laid down: a slot 8 high outlined in 1 px of ink that fills with ink from the right; its scale under it, its word a legend, the number in the pixel face |
| readout | numbers on a screen: `size="screen"` 13 px beside its word; `size="lcd"` the word a legend above and the value at 24 px in the pixel face, what goes with it fainter under it; a value that can be set dotted under; several side by side in a `ReadoutGroup` |
| transport | its keys side by side sharing their 2 px outlines (to the start, play as a toggle with its LED, stop, the app's own), the readout in pixel numerals at 16 px (bar.beat, the time with tenths, the length in `--soft`), then the position; on a phone the bar and the aside go under the keys |
| transport keys | an app's foot: the keys touch and share one 2 px outline; the LED 8 px, ringed in 1.5 px of the key's own ink, filled when lit; a blink is a step, never a fade |
| loops grid | a song's sections down, its tracks across over a rule of each track's colour; a cell is its loop, washed in its track's colour with its name and length; the cell in hand outlined in ink; an empty cell dotted with a +; the row playing lit in ink, its loops edged in their colours |

## Anatomy: the interface's parts

| Part | Drawn as |
|---|---|
| key | square, 2 px of ink, its word in capitals at 600, 0.06em apart: 32 high at 11 px and 10 px in (the usual), 40 high at 12 px and 14 px in (`size="lg"`, and every key under a finger), 24 dense at 10 px; icons 16, 8 px from the word. Under the pointer a wash (`--line`); pressed, and on, ink with the word in the paper's colour. `primary` is ink with `--lift` (its outline again 4 px down and right), one to a view: under the pointer the soft ink, pressed it travels its lift. `ghost` has no outline and its word underlined; `destructive` is vermilion in word and outline and fills with vermilion when pressed; `add` is dashed; one that cannot be pressed is printed at 40 % |
| keys side by side | keys that belong together (a transport, a `ButtonGroup`) share their outlines. Keys of one choice (`ToggleGroup`, `TabsList variant="keys"`) are one thing: one 2 px outline round them all with 1 px dividers of ink between, 32 high outside, the one on in ink |
| LED | 8 px, round, ringed in 1.5 px of ink, the paper when unlit, filled with its signal when lit (`go`, `warn`, `stop`, `ink`, `peach`); on a key that is on, ringed in the paper's colour |
| switch | square: a box of 38 × 20 (30 × 16 small, 46 × 24 under a finger) outlined in 2 px of ink with a 12 px square slider 2 px in; off, the slider ink at the left; on, the box ink and the slider, in the paper's colour, at the right, in 140 ms. Never a pill |
| checkbox · radio | both 18, outlined in 2 px of ink, with a larger target. A checkbox is square: checked, ink with its tick (14 px) in the paper's colour. A radio is round: chosen, an 8 px dot of ink. Each one's word is a legend in capitals beside it, part of its target |
| field | 2 px of ink, what is typed at 12.5 px 500: 32 high and 10 px in, or 40 high and 12 px in (`data-size="lg"`, and under a finger, where typed words are 16 px). Its word a legend above it in `--faint`, 4 px over. What it holds beside its words (a search's icon, a unit, a kbd) shares its one outline (`InputGroup`, 8 px between). A field that is wrong is outlined in vermilion and hatched, its word and what is wrong on one line above it in vermilion capitals |
| number box | a small screen under its word: the word a legend above, the box outlined in 2 px of ink, the numerals in the pixel face (18 px at 32 high; 22 px at 40, `size="lg"` and under a finger); a number with a `unit` is said in bold mono at 12.5 px instead; with `steps`, the keys that step it stand at its end past a line of ink, one over the other. `size="sm"`: 24 high, its word a legend inside the box, its number 14 px in the pixel face. `variant="plain"`: no box, the number dotted under |
| select | its key is the field, with its word a legend inside it (`SelectTrigger label`), what is chosen after it and an arrow at its end; open, it is printed in negative |
| menu · select's list | the page's paper outlined in 2 px of ink with `--float` (its outline again, 5 px down and right): rows of 34 (40 under a finger) at 12.5 px with no lines between, 4 px of air above and under the list; the row under the pointer or the arrows a wash; the chosen row in negative with its tick faint at its end; a shortcut a legend, a note (`MenuNote`) faint there too; a group's word a legend in `--faint` over a hairline |
| command (the palette) | the same float: what is typed at 14 px after the search icon on a row of 48 over a 2 px line of ink, with a legend at its end (`CommandInput hint`); rows of 40 with their 16 px icon, no lines between; the row the arrows are on in negative, its shortcut a legend at its end; the one in use (`on`) on a 4 px rule of ink at its left; a group's word a legend, groups parted by a hairline; a foot over a 2 px line of ink for what is said to it (`CommandFooter`: a mention box, its key) |
| popover | the page's paper outlined in 2 px of ink at its key, with `--float`, no arrow; its title a legend in ink, its words read; a command inside it reaches its edges |
| mention box | what is said at 12.5 px; a mention is a tag in it: a legend outlined in 1.5 px of ink, flat in its thing's band when it has one |
| tabs | capitals at 11 px 600 on a hairline: the open one in ink over a 3 px line of ink, the others in the soft ink; or keys (`variant="keys"`) |
| tag · kbd | a tag is a legend (10.5 px) outlined in 1.5 px of ink, 4 × 7 in: with its LED for a state, in negative for the news (`primary`), dashed for what is not there yet (`soon`), flat in its band with the word in `--ultramarine` for a thing (`tone`). A kbd is a 10 px legend outlined in 1.5 px, 2 × 5 in |
| tooltip | a label of ink, 11 px at 500, 4 × 8 in, its shortcut fainter after it, no arrow |
| progress | a bar outlined in ink under its word (a legend) and its figure. Work under way (`data-working`): 18 high in 2 px of ink, what is done in peach hatched up to a line of ink, its figure 18 px in the pixel face. A measure: 11 high in 1.5 px, filled with ink (or `--tone`). Unknown: a block that steps along the bar |
| panel | a plate (`Card`): the page's paper outlined in 2 px of ink, no shadow; its word a legend in a head parted by a hairline, keys at its foot; its thing's band along its top, 4 px, with `data-band`. A separator is a hairline |
| dialog | the page's paper outlined in 2 px of ink with `--float`; its question in the display face at 26 px, what it explains in Geist at 14, its keys at its foot with no line over them, the safe one first and the answer the primary key. A sheet is the page's own edge and has no shadow |
| toast · alert | one line at 12.5 px: its LED (8 px, ringed in 1.5 px), what it says, its key, and a quiet key that closes it. A toast floats (`--float`); an alert stays on the page and has no shadow; its title is bold when words follow it; one that says stop is outlined in vermilion |
| fold | a panel's section: its head a key the panel's width (icon, word in Geist, what it holds faint or as a tag, a chevron that turns), a hairline under it, the body opening to its own height in `--dur-base`; `quiet` folds finer choices inside one |
| swatch | a key showing a colour of one's own; its popover holds the area, the hue strip and the hex typed; their thumbs the one handle |
| display · kana | the loud word in Dela Gothic One capitals (`--t-display`; `size="title"` for a panel's head), optionally off register in peach (`misprint`); its katakana beside it, hidden from a screen reader |
| scrollbar | thin, square, the thumb in `--edge` on no track, the same in every container that scrolls (`ui.css`) |
