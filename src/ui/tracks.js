// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's tracks as the interface draws them: each in its band (src/model/bands.js), --tone inside it.
import { bandHue, bandStyle } from '../model/bands.js';
import { TRACK_NAMES } from '../protocol/params.js';

export const trackHue = (i) => bandHue(i);
export const trackStyle = (i) => bandStyle(bandHue(i));
export const trackName = (i) => TRACK_NAMES[i] ?? `T${i + 1}`;
