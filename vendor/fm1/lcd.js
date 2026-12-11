// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
// The FM-1's LCD: 240 × 240 pixels of 16 bits (5 red, 6 green, 5 blue), as
// the emulator hands them out, turned into the RGBA a canvas takes.
export const LCD_SIZE = 240;
/** `pixels` as RGBA bytes, into `into` when it is large enough. */
export function rgb565(pixels, into) {
    const out = into && into.length >= pixels.length * 4 ? into : new Uint8ClampedArray(pixels.length * 4);
    for (let i = 0, o = 0; i < pixels.length; i++, o += 4) {
        const p = pixels[i];
        const r = (p >> 11) & 31, g = (p >> 5) & 63, b = p & 31;
        out[o] = (r << 3) | (r >> 2);
        out[o + 1] = (g << 2) | (g >> 4);
        out[o + 2] = (b << 3) | (b >> 2);
        out[o + 3] = 255;
    }
    return out;
}
