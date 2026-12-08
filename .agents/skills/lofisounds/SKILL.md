---
name: lofisounds
description: Picks, installs, wires and draws lofisons' audio parts and interface parts (lofisounds): keys, toggles, the square switch, checkbox, radio, fields, select, menus, tabs, tags, tooltips, panels, dialogs, toasts, progress, number boxes, knobs with a ring of ticks, hairline faders with their level, the keyboard, the piano roll, the timeline, the tuner, the scope, the envelope, the filter curve, the wavetable, readouts, a song's position, a command palette, icons, an EQ's bands, the waveform with handles, gain reduction, a mention box, and the parts proposed next (xy pad, spectrum, stereo meter, effect panels). Use for any request to add, change or style an audio control or display in a lofisons app (Mjolnir, Bifrost and their siblings), to make a sound, a mixer, a sampler or a player with them, to add or restyle any button, switch, field, menu, tab or dialog in a lofisons app (never with shadcn's components/ui), or when a project has `components/lofisounds/` or `lofisounds.css`, even if the user does not name lofisounds.
---

# lofisounds

lofisons' audio parts. The look is lofisons' own: hairlines and ink, square
corners, Geist Mono, light and dark from the system, and colour only where a
thing has a colour of its own (a track's band, as `--tone`). The behaviour is
the headless primitives' (pointer, wheel, keys, typed values, ARIA, change and
commit), on the UI SDK, kept in `lofisounds/primitives/`.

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
| `react/` (React on `@ui-sdk/react`) | `<Knob value onValueChange onValueCommitted label …>`, `<Fader … taper level orientation length marks>`, `<Level source>`, `<Icon name>`, `<Readout label value unit onPress>`, `<ReadoutGroup>`, `<TransportKeys playing onPlay …>`, `<Transport playing time duration …>`, `<Position time duration marks clocks>`, `<Envelope value onValueChange>`, `<Plot response>`, `<Wavetable frames position>` | the joining of the two: a component is small to use and deep inside |
| `react/` surfaces (1.2) | `<Keys low octaves|high scale held onNoteOn onNoteOff computerKeyboard>`, `<Pads pads lit onStrike>`, `<StepLane steps playing onToggle onLevel>`, `<PianoRoll notes onNotesChange onNotesCommit scale playhead ghosts>`, `<Timeline tracks sections playhead onMoveClip onMoveClipCommit onSeek>`, `<Tuner source reference onReferenceChange>`, `<Scope source topLeft … bottomRight>`, 1.4: `<ScopeRing source shape on>`; pure maths in `core/keys.ts`, `core/grid.ts`, `core/pitch.ts`, `core/scope.ts` | Mjolnir's surfaces without its store: controlled, a gesture is one commit, live data (playhead, pitch, wave) painted from a `{getSnapshot, subscribe}` source without re-rendering |
| `react/ui/` + `ui.css` (1.1) | `<Button variant size>`, `<Toggle>`, `<ToggleGroup>`, `<ButtonGroup>`, `<Led signal>`, `<Switch size>`, `<Checkbox>`, `<RadioGroup>`/`<Radio>`, `<Field orientation>` and its parts, `<Input>`, `<InputGroup>`/`<InputAddon>`, `<Textarea>`, `<Select>`/`<SelectTrigger>`/`<SelectItem>`, `<Menu>`/`<MenuItem danger on>`, `<Tabs>`/`<TabsList variant>`/`<TabsTab>`, `<Badge variant>`, `<Kbd>`, `<Tooltip>`, `<Card>` and its parts, `<Separator>`, `<Dialog>`/`<DialogHeader>`/`<DialogFooter>`, `<AlertDialog>`/`confirm`, `<Alert variant>`, `<ToastRegion>`/`toast`, `<Progress>`, `<NumberBox label unit>`; 1.2: `<Fold>`/`<FoldTrigger icon aside>`/`<FoldPanel>`, `<Swatch label value onValueCommit>`, `<CommandDialog>`/`<Command>`/`<CommandInput>`/`<CommandGroup heading>`/`<CommandItem on danger>`; 1.4: `<Popover>` and its parts, `variant` on `DialogClose`/`AlertDialogClose`/`ToastAction`, `NumberBox size variant` | the UI SDK's behaviour (focus, keys, ARIA, popups) drawn in Mjolnir's hand with lyra's sizes; `ui.css` selects on `data-slot`, the names shadcn uses too |

An app copies lofisounds in (`node tools/lofisounds.mjs <checkout>`) and owns
the copy. It wraps each part once in its own `kit/` (Mjolnir's
`components/kit/Knob.tsx`): the wrapper says the app's units, its
`data-<app>` name, and how a gesture becomes one step of undo. The surfaces
(keys, roll, timeline, pads, step lanes, tuner, scope) take that name through
`rootProps` (`rootProps={{ "data-mjolnir": "song-timeline" }}`); a drag on
any of them, or on a knob or a fader, goes back where it started on Escape.

## Rules by priority

| Priority | Rules |
|---|---|
| 1 · values | [values](rules/values.md): controlled, change vs commit, one gesture one undo, units and scales |
| 1 · sound | [sound](rules/sound.md): ramps, dB, headroom, the audio clock, live data outside the framework |
| 2 · access | [access](rules/access.md): names, keyboard, focus, targets for a finger, silent displays |
| 3 · look | [look](rules/look.md): tokens only, hairlines, `--tone`, square, the anatomy of each part |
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
| an action | `Button` (`default` outlined, `primary` one to a view, `ghost`, `destructive`, `link`; sizes `sm` 24, 32, `lg` 40, `icon`) | in the library (1.1) |
| a mode that stays on (click, count-in, snap) | `Toggle` with a `Led` beside its word | in the library (1.1) |
| one choice of a few (grid 1/8 · 1/16) | `ToggleGroup`, or `TabsList variant="keys"` for faces | in the library (1.1) |
| a setting that acts at once | `Switch` (square) | in the library (1.1) |
| a setting that waits for a save; one of a list | `Checkbox`; `RadioGroup` (both square) | in the library (1.1) |
| a name, a number typed, notes | `Field` + `Input` / `InputGroup` + `InputAddon` / `Textarea` | in the library (1.1) |
| one of many | `Select` | in the library (1.1) |
| what can be done with a thing | `Menu` (`MenuItem danger`, `on`) | in the library (1.1) |
| faces of one place | `Tabs` | in the library (1.1) |
| a state or a name in small | `Badge`, `Kbd` | in the library (1.1) |
| a word for an icon | `Tooltip` | in the library (1.1) |
| a group with a name | `Card` (a plate) | in the library (1.1) |
| a group with a name that folds (a panel's section) | `Fold` (`variant="quiet"` inside one) | in the library (1.2) |
| a colour of one's own (an accent) | `Swatch` (the colour picker on a popover) | in the library (1.2) |
| a question, a form over the page | `Dialog`, `AlertDialog` / `confirm` | in the library (1.1) |
| every action, place and thing by name (ctrl k) | `CommandDialog` with `Command` and its parts | in the library (1.1) |
| the one in use among many, a destructive action in the palette | `CommandItem on` / `CommandItem danger` | in the library (1.4) |
| a few settings by a key, not a form (a tool's options) | `Popover` with `PopoverTrigger`, `PopoverContent`, `PopoverTitle` | in the library (1.4) |
| the key that ends a dialog or a toast doing its thing | `DialogClose` / `AlertDialogClose` / `ToastAction` with `variant` | in the library (1.4) |
| a message | `Alert`, `toast` | in the library (1.1) |
| how far a long job is | `Progress` | in the library (1.1) |
| a number typed or dragged (tempo, swing, bars) | `NumberBox` | in the library (1.1) |
| a number in a dense row, a knob's value at rest | `NumberBox size="sm"`, `variant="plain"` (no box, dotted under) | in the library (1.4) |
| a continuous setting (gain, cutoff, mix) | `Knob` | in the library |
| pan, detune | `Knob` with `anchor` at the middle | in the library |
| a level set and watched | `Fader` with `taper={dbTaper(k)}` (in dB, unity marked) and `level` | in the library |
| a mixer's strip: a level set and watched, upright, its column's height | `Fader orientation="vertical" length="fill"` with `taper`, `marks`, `level` (`Level orientation="vertical"`) | in the library (1.4) |
| a live level alone | `Level` | in the library |
| a drawbar, a pitch or mod wheel | `Fader` with `orientation="vertical"` (and `anchor` at the middle for a pitch wheel) | in the library (0.8.0) |
| where a song or a recording is, and going to a moment | `Position` (a live `source` in seconds, the `length`; seek on commit) | in the library (1.1) |
| an icon | `Icon name=…` (named by what it does) | in the library |
| notes from a keyboard | `Keys` (two octaves from a C, or any span with `high`) | in the library (1.2) |
| what each key plays (a drum kit's names), which keys are used | `Keys names marks` | in the library (1.4) |
| notes over time | piano roll | in the library (1.2) |
| an arrangement | timeline | in the library (1.2) |
| tuning | tuner | in the library (1.2) |
| the sound as it plays | scope | in the library (1.2) |
| the sound round a thing (an icon on its squircle, a disc): the one in front, playing | `ScopeRing source shape on` (squircle, circle or any closed `Rim`) | in the library (1.4) |
| a wavetable's frames | `Wavetable` | in the library (0.8.0) |
| two settings at once | xy pad | proposed |
| a shape over time | `Envelope` (attack, hold, decay, sustain, release by their handles) | in the library (0.8.0) |
| a filter's or an EQ's curve | `Plot` (the curve); `Plot bands onBandChange onBandReset washTo="zero"` (an EQ: a square handle a band, dragged, wheeled for Q, from the keys) | the curve in the library (0.8.0); bands in the library (1.4) |
| a recording to cut (a sampler) | `Waveform peaks seconds from to loop hits handles onHandleMove onHandleChange readings` | in the library (1.4) |
| how the song's bands sit | spectrum | proposed |
| numbers on a screen | `Readout` (`size="screen"` 13 px, `"lcd"` 24 px; `onPress`: settable, dotted under) | in the library |
| several readings on one screen (tempo, metre, key) | `ReadoutGroup` of `Readout`s (a `label` may be a key) | in the library (1.4) |
| a number typed or dragged (tempo, swing, bars) | `NumberBox label unit` | in the library (1.1) |
| a compressor's or a limiter's reduction | `Reduction read range legend` (painted each frame, never re-rendered) | in the library (1.4) |
| a master's left and right | stereo meter | proposed |
| a message that names things (`@track`), a menu at the caret | `TokenInput`/`TokenInputEditor`/`TokenInputToken` with `TriggerMenu` and its parts (`react/ui/mention`) | in the library (1.4) |
| each note's velocity, a setting drawn over time | velocity and automation lanes | proposed |
| drums by hand and by step | pads · step lanes | in the library (1.2) |
| an effect | device panel; a track's effects as a chain | proposed |
| play, stop, the song's position (record and loop as its children) | `Transport` (keys, readout, `Position`) | in the library (1.2) |
| where a song is, across its length | `Position` (a playhead with the one handle, sections marked) | in the library (1.2) |
| play, stop, record, loop: an app's foot | `TransportKeys` (its LEDs; `before` and children for the app's own keys) | in the library (from Mjolnir) |

## Not here (yet)

An MCP server that lists the parts and reads their pages is on the roadmap
(`lofisounds/ROADMAP.md`); until then this skill and the showcase are the
reference.
