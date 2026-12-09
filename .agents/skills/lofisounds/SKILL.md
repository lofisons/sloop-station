---
name: lofisounds
description: Picks, installs, wires and draws lofisons' audio parts and interface parts (lofisounds): keys, toggles, the square switch, checkbox, radio, fields, select, menus, tabs, tags, tooltips, panels, dialogs, toasts, progress, number boxes, knobs with a ring of ticks, hairline faders with their level, the keyboard, the piano roll, the timeline, the tuner, the scope, the envelope, the filter curve, the wavetable, readouts, a song's position, a command palette, icons, an EQ's bands, the waveform with handles, gain reduction, a mention box, an xy pad, a disc, a view's loud word, and the parts proposed next (spectrum, stereo meter, effect panels). Use for any request to add, change or style an audio control or display in a lofisons app (Bifrost Pocket, Bifrost and their siblings), to make a sound, a mixer, a sampler or a player with them, to add or restyle any button, switch, field, menu, tab or dialog in a lofisons app (never with shadcn's components/ui), or when a project has `components/lofisounds/` or `lofisounds.css`, even if the user does not name lofisounds.
---

# lofisounds

lofisons' audio parts and interface parts, and since 2.0 lofisons' design
system. The look is *ultramar print*: ultramarine ink on printing paper
(cream on ultramarine in the dark), outlines of 2 px and hairlines of 1,
square corners, the hollow hard shadow only on what floats (`--float`, 5 px)
and on a view's one primary key (`--lift`, 4 px), one loud word a view in
Dela Gothic One, Geist Mono for the rest, Geist Pixel for a screen's
numerals, and colour only where a thing has a colour of its own (a track's
band, as `--tone`). Its rules are `docs/08-design-system.md`; its specification is
the approved boards in `lofisounds/showcase/reference/` (parts on 02 and 03,
each app's window on its own): **an app's screen is composed to its board,
not repainted**. The behaviour is
the headless primitives' (pointer, wheel, keys, typed values, ARIA, change and
commit), on the UI SDK, kept in `lofisounds/primitives/`.

lofisounds is native to React on Vercel's UI SDK and usable from any stack:
tokens (`templates/shared/tokens.json`), sheets that select on `data-slot`,
framework-free geometry (`core/`), headless behaviour (`primitives/`), then
the React parts; `docs/09-any-stack.md` says which layers a stack takes.

2.0's new parts: `<Disc size title artist picture spinning onPress>`,
`<Display misprint size>`, `<Kana upright>` (`react/ui`), `Button
variant="add"`, `data-keep-case` on a key that names a thing, `Card
data-band`, `Progress data-working`. And what 2.0 added to the parts there
were: `Knob automated`; the keyboard's wheels (`Fader orientation="vertical"
className="lofi-wheel"`); `StepLane muted solo onMute onSolo`; `PianoRoll
ruler velocities marquee`; `Timeline heads`; `Plot ruler`; `Wavetable name`;
`NumberBox steps` and `size="lg"`; `SelectTrigger label`; `CommandInput
hint` and `CommandFooter`; `Badge variant="soon"`; `Led signal="peach"`.

The reference with every part drawn and playable is
`lofisounds/showcase/index.html`. The rules of the theme, the scale and the
bands are in `docs/03-theme.md`.

## Adopting it in an app

Adopting lofisounds is a convention (`docs/00-adopt.md`): follow this skill
and `docs/01-install.md`, take `lofisounds/showcase/index.html` as the visual
reference, replace every audio control of the app's own or of audio/ui with
lofisounds' parts, and draw a part the app lacks in lofisounds first, never in
the app. Then write the `AGENTS.md` block of `docs/02-agents.md` into the app.

## How it is built: three modules, one seam each

| Module | Interface | What it hides |
|---|---|---|
| `core/geometry.ts` | `knob(size, fraction, anchor)`, `knobSize`, `levelShare(db)`, `levelMarks`, `dbTaper(k)`, `dbText`, `keys(low, high)`, `keyboard(low, octaves)`, `tuning(cents)`, `clock`, `blackKey`, `computerKey`, `pitchName`, `isRoot`, `rollStep`, `rollNote`, `rulerMarks`, `barBeatSteps`, `padPlace`, `hertz`, `ease`, `transportLeds`, `position`, `clockText(s)`, `barBeat(s, bpm)`, `positionMarks(times, length)`, `positionShare`, `envelopePoints`/`envelopeStages`, `plot`, `wavetable`, `trigger` | every number the look is drawn from: tested once, shared by every adapter |
| `primitives/` | the headless `Knob`, `Fader`, `Envelope` (breakpoints) parts (`Root`, `Control`, `Thumb`, `Value`…) | pointer and touch, wheel, keys, scales, reset, typed values, ARIA, change vs commit, Escape to let a drag go back |
| `react/` (React on `@ui-sdk/react`) | `<Knob value onValueChange onValueCommitted label showValue automated …>`, `<Fader … taper level orientation length marks>`, `<Level source>`, `<Icon name>`, `<Readout label value unit onPress>`, `<ReadoutGroup>`, `<TransportKeys playing onPlay …>`, `<Transport playing time duration …>`, `<Position time duration marks clocks>`, `<Envelope value onValueChange>`, `<Plot response bands ruler>`, `<Wavetable frames position name>`, `<Disc size title artist picture>` | the joining of the two: a component is small to use and deep inside |
| `react/` surfaces (1.2) | `<Keys low octaves|high scale held onNoteOn onNoteOff computerKeyboard>`, `<Pads pads lit selected onStrike>`, `<StepLane label steps playing onToggle onLevel muted solo onMute onSolo>`, `<PianoRoll notes onNotesChange onNotesCommit scale playhead ghosts ruler velocities marquee>`, `<Timeline tracks bars sections playhead heads onMoveClip onMoveClipCommit onSeek>`, `<Tuner source reference onReferenceChange>`, `<Scope source topLeft … bottomRight>`; pure maths in `core/keys.ts`, `core/grid.ts`, `core/pitch.ts`, `core/scope.ts` | Bifrost Pocket's surfaces without its store: controlled, a gesture is one commit, live data (playhead, pitch, wave) painted from a `{getSnapshot, subscribe}` source without re-rendering |
| `react/ui/` + `ui.css` (1.1) | `<Button variant size>`, `<Toggle>`, `<ToggleGroup>`, `<ButtonGroup>`, `<Led signal>`, `<Switch size>`, `<Checkbox>`, `<RadioGroup>`/`<Radio>`, `<Field orientation>` and its parts, `<Input>`, `<InputGroup>`/`<InputAddon>`, `<Textarea>`, `<Select>`/`<SelectTrigger label>`/`<SelectItem>`, `<Menu>`/`<MenuItem danger on>`, `<Tabs>`/`<TabsList variant>`/`<TabsTab>`, `<Badge variant>`, `<Kbd>`, `<Tooltip>`, `<Card>` and its parts, `<Separator>`, `<Dialog>`/`<DialogHeader>`/`<DialogFooter>`, `<AlertDialog>`/`confirm`, `<Alert variant>`, `<ToastRegion>`/`toast`, `<Progress>`, `<NumberBox label unit steps>`; 1.2: `<Fold>`/`<FoldTrigger icon aside>`/`<FoldPanel>`, `<Swatch label value onValueCommit>`, `<CommandDialog>`/`<Command>`/`<CommandInput hint>`/`<CommandGroup heading>`/`<CommandItem on danger>`/`<CommandFooter>`; 1.4: `<Popover>` and its parts, `variant` on `DialogClose`/`AlertDialogClose`/`ToastAction`, `NumberBox size variant` | the UI SDK's behaviour (focus, keys, ARIA, popups) drawn as board 02 prints it; `ui.css` selects on `data-slot`, the names shadcn uses too |

An app copies lofisounds in (`node tools/lofisounds.mjs <checkout>`) and owns
the copy. It wraps each part once in its own `kit/` (Bifrost Pocket's
`components/kit/Knob.tsx`): the wrapper says the app's units, its
`data-<app>` name, and how a gesture becomes one step of undo. The surfaces
(keys, roll, timeline, pads, step lanes, tuner, scope) take that name through
`rootProps` (`rootProps={{ "data-pocket": "song-timeline" }}`); a drag on
any of them, or on a knob or a fader, goes back where it started on Escape.

## Rules by priority

| Priority | Rules |
|---|---|
| 1 · values | [values](rules/values.md): controlled, change vs commit, one gesture one undo, units and scales |
| 1 · sound | [sound](rules/sound.md): ramps, dB, headroom, the audio clock, live data outside the framework |
| 2 · access | [access](rules/access.md): names, keyboard, focus, targets for a finger, silent displays |
| 3 · look | [look](rules/look.md): tokens only, two weights of line, `--tone`, square, the one hollow shadow, the anatomy of each part |
| 3 · motion | [motion](rules/motion.md): what moves and what does not, the ease-out, a press that fills with ink, popups from their key, hover only where there is one, less motion |
| 4 · new parts | [new parts](rules/new-parts.md): how to draw a part lofisounds does not have yet |

## Workflow

1. Read the app: its framework, its `kit/`, its `data-<app>` names.
2. Pick the part from the table below. If it is a proposal, follow
   [new parts](rules/new-parts.md) and add it to lofisounds, not to the app.
3. Use it through the app's `kit/` wrapper; give it a `data-<app>` name.
4. Check: the app's types, its unit tests (geometry's run with Node's runner),
   its browser tests at 360, 412 and 1280 wide, and look at it in light and dark.

| Job | Part | Status |
|---|---|---|
| an action | `Button` (`default` outlined, `primary` lifted, one to a view, `ghost` underlined, `destructive` vermilion, `link`, `add` dashed; sizes `sm` 24, 32, `lg` 40, `icon`) | in the library (1.1) |
| a mode that stays on (click, count-in, snap) | `Toggle` with a `Led` beside its word | in the library (1.1) |
| one choice of a few (grid 1/8 · 1/16) | `ToggleGroup`, or `TabsList variant="keys"` for faces (one outline, 1 px dividers) | in the library (1.1) |
| a setting that acts at once | `Switch` (square) | in the library (1.1) |
| a setting that waits for a save; one of a list | `Checkbox` (square); `RadioGroup` (round, an 8 px dot) | in the library (1.1) |
| a name, a number typed, notes | `Field` + `Input` / `InputGroup` + `InputAddon` / `Textarea` (32 high; 40 with `data-size="lg"`) | in the library (1.1) |
| one of many | `Select` (`SelectTrigger label`: its word a legend inside its key) | in the library (1.1) |
| what can be done with a thing | `Menu` (`MenuItem danger`, `on`) | in the library (1.1) |
| faces of one place | `Tabs` | in the library (1.1) |
| a state or a name in small | `Badge` (`primary` the news, `tone` a thing's, `soon` dashed), `Kbd` | in the library (1.1) |
| a word for an icon | `Tooltip` | in the library (1.1) |
| a group with a name | `Card` (a plate) | in the library (1.1) |
| a group with a name that folds (a panel's section) | `Fold` (`variant="quiet"` inside one) | in the library (1.2) |
| a colour of one's own (an accent) | `Swatch` (the colour picker on a popover) | in the library (1.2) |
| a question, a form over the page | `Dialog`, `AlertDialog` / `confirm` | in the library (1.1) |
| every action, place and thing by name (ctrl k) | `CommandDialog` with `Command` and its parts (`CommandInput hint`; `CommandFooter` for what is said to it) | in the library (1.1) |
| the one in use among many, a destructive action in the palette | `CommandItem on` / `CommandItem danger` | in the library (1.4) |
| a few settings by a key, not a form (a tool's options) | `Popover` with `PopoverTrigger`, `PopoverContent`, `PopoverTitle` | in the library (1.4) |
| the key that ends a dialog or a toast doing its thing | `DialogClose` / `AlertDialogClose` / `ToastAction` with `variant` | in the library (1.4) |
| a message | `Alert`, `toast` | in the library (1.1) |
| how far a long job is | `Progress` | in the library (1.1) |
| a number typed or dragged (tempo, swing, bars) | `NumberBox label unit` (`steps`: its keys; `size="lg"`: 40 high) | in the library (1.1; `steps`, `lg` 2.0) |
| a number in a dense row, a knob's value at rest | `NumberBox size="sm"`, `variant="plain"` (no box, dotted under) | in the library (1.4) |
| a continuous setting (gain, cutoff, mix) | `Knob` (`showValue`; `automated` when something else turns it) | in the library (`automated` 2.0) |
| pan, detune | `Knob` with `anchor` at the middle | in the library |
| a level set and watched | `Fader` with `taper={dbTaper(k)}` (in dB, unity marked) and `level` | in the library |
| a mixer's strip: a level set and watched, upright, its column's height | `Fader orientation="vertical" length="fill"` with `taper`, `marks`, `level` (`Level orientation="vertical"`) | in the library (1.4) |
| a live level alone | `Level` | in the library |
| a drawbar | `Fader` with `orientation="vertical"` | in the library (0.8.0) |
| a keyboard's pitch or mod wheel | `Fader orientation="vertical" className="lofi-wheel"` (`anchor={0.5}` for pitch; `length` is its travel) | in the library (2.0) |
| where a song or a recording is, and going to a moment | `Position` (a live `source` in seconds, the `length`; seek on commit) | in the library (1.1) |
| an icon | `Icon name=…` (named by what it does) | in the library |
| notes from a keyboard | `Keys` (two octaves from a C, or any span with `high`) | in the library (1.2) |
| what each key plays (a drum kit's names), which keys are used | `Keys names marks` | in the library (1.4) |
| notes over time | `PianoRoll` (`ruler`, `velocities`, `marquee`: each optional) | in the library (1.2; the three 2.0) |
| an arrangement | `Timeline` (`heads={false}`: no column of track names, a clip says its track) | in the library (1.2; `heads` 2.0) |
| tuning | `Tuner` | in the library (1.2) |
| the sound as it plays | `Scope source topLeft … bottomRight` (one line of ink over its off-register copy) | in the library (1.2) |
| a wavetable's frames | `Wavetable frames position name` | in the library (0.8.0) |
| two settings at once (a sound's first two knobs) | `XYPad value xLabel yLabel format onGestureStart onValueChange onValueCommitted` (a press brings the point; arrows on both axes) | in the library (1.4) |
| a shape over time | `Envelope` (attack, hold, decay, sustain, release by their handles) | in the library (0.8.0) |
| a filter's or an EQ's curve | `Plot` (the curve); `Plot bands onBandChange onBandReset washTo="zero"` (an EQ: a square handle a band, dragged, wheeled for Q, from the keys; `ruler={false}` where a header says the decades) | the curve in the library (0.8.0); bands in the library (1.4) |
| a recording to cut (a sampler) | `Waveform peaks seconds from to loop hits handles onHandleMove onHandleChange readings` | in the library (1.4) |
| how the song's bands sit | spectrum | proposed |
| numbers on a screen | `Readout` (`size="screen"` 13 px, `"lcd"` 24 px in the pixel face; `onPress`: settable, dotted under) | in the library |
| several readings on one screen (tempo, metre, key) | `ReadoutGroup` of `Readout`s (a `label` may be a key) | in the library (1.4) |
| a compressor's or a limiter's reduction | `Reduction read range legend` (painted each frame, never re-rendered) | in the library (1.4) |
| a song's loops as a grid (sections down, tracks across) | `LoopGrid tracks rows cells selected playing onChoose onStart onPlayRow onDragCell toneStyle` (arrows, Home, End, pages; Enter chooses; P plays the row) | in the library (1.4) |
| a master's left and right | stereo meter | proposed |
| a message that names things (`@track`), a menu at the caret | `TokenInput`/`TokenInputEditor`/`TokenInputToken` with `TriggerMenu` and its parts (`react/ui/mention`) | in the library (1.4) |
| each note's velocity | `PianoRoll velocities` | in the library (2.0) |
| a setting drawn over time | automation lanes | proposed |
| drums by hand and by step | `Pads pads lit selected onStrike` · `StepLane label steps playing onToggle` (`muted`, `solo`, `onMute`, `onSolo`: its M and S keys) | in the library (1.2; M and S 2.0) |
| a disc (a record, an album, what plays) | `Disc size title artist picture spinning onPress` | in the library (2.0) |
| a view's one loud word, its katakana | `Display misprint size`, `Kana upright` | in the library (2.0) |
| an effect | device panel; a track's effects as a chain | proposed |
| play, stop, the song's position (record and loop as its children) | `Transport` (keys, readout, `Position`) | in the library (1.2) |
| where a song is, across its length | `Position` (a playhead with the one handle, sections marked) | in the library (1.2) |
| play, stop, record, loop: an app's foot | `TransportKeys` (its LEDs; `before` and children for the app's own keys) | in the library (from Bifrost Pocket) |

## Not here (yet)

An MCP server that lists the parts and reads their pages is on the roadmap
(`lofisounds/ROADMAP.md`); until then this skill and the showcase are the
reference.
