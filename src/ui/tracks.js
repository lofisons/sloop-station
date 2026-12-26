// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's tracks as the interface draws them: each in a channel's colour (src/model/bands.js), --tone inside it.
import { toneStyle } from '../model/bands.js';
import { TRACK_NAMES } from '../protocol/params.js';

export const trackStyle = (i) => toneStyle(i);
export const trackName = (i) => TRACK_NAMES[i] ?? `T${i + 1}`;
