// SPDX-License-Identifier: GPL-3.0-only
// The colours a thing of its own has (a track, a section): the palette's eight channels (--ch0 to --ch7, painted by
// src/theme.js). Set toneStyle(n) on an element and what is inside reads it as --tone.
export const CHANNELS = 8;

/** The n-th thing's channel, round and round. */
export const channelOf = (n) => ((n % CHANNELS) + CHANNELS) % CHANNELS;

/** The style that draws an element and what is in it in the n-th channel's colour (for h()'s style). */
export const toneStyle = (n) => ({ '--tone': `var(--ch${channelOf(n)})` });
