# Drawing a part lofisounds does not have (priority 4)

1. **Find its behaviour.** If a headless primitive does the job (a slider, a
   2-D pad, a list), use it from `primitives/` or bring it there from its
   source with its licence. Do not write pointer and keyboard handling by
   hand when a primitive has it.
2. **Draw it in numbers first.** Add its geometry to `core/geometry.ts` with
   a test: where every line goes, as a pure function of its value and size.
3. **Draw it with the rules of the look** and to its board when it has one
   (`lofisounds/showcase/reference/`): 2 px of ink for its edge, hairlines
   inside it, ink for the value, `--tone` for the thing's own colour, square,
   tokens only. Lay it beside the
   existing parts in the showcase; if it looks like another library's, it is
   not done.
4. **Join them in an adapter** (`react/`, on `@ui-sdk/react`), with the values
   rules: controlled, change vs commit, units, `data-slot` on its parts.
5. **Add it to the showcase and to this skill's table**, and move its row
   from "proposed" to "in the library".

The proposals already drawn (showcase, "The parts to draw next") are the
specification for: spectrum, stereo meter, automation lanes, device panel,
effect chain. Drawn since, the same way: the envelope, the plot's curve and
the readout (0.8.0, for Valkyria); the transport, with `Position` (1.2, for
lowkey); the plot's bands, the waveform with handles, the number box, gain
reduction, pads and step lanes, and the xy pad on the envelope's behaviour
(1.4); the roll's velocities and its marquee (2.0). A needle meter was drawn
and dropped: a bar on the meter's curve reads faster and the apps already
draw one.
