// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
// The firmwares the FM-1 can play, from the emulator's catalog
// (web/firmwares.json: the FM-1 Firmware Hub's list and our own), and a
// package fetched from its author's site as the page does. Only firmwares
// with a package to fetch are listed: one you bring yourself (M-VAVE's own)
// is opened from a file.
/** The largest an update package is (the FM-1's flash is 1 MiB; a package carries more). */
export const MAX_PACKAGE = 8 << 20;
export function catalogFrom(json) {
    const list = json.firmwares.filter((f) => typeof f.package === "string" && !f.byo);
    const first = list.findIndex((f) => f.id === json.default);
    if (first > 0)
        list.unshift(...list.splice(first, 1));
    return list.map(({ id, name, version, author, license, about, package: pkg, minMhz }) => ({ id, name, version, author, license, about, package: pkg, minMhz }));
}
export function findFirmware(list, said) {
    const s = said.trim().toLowerCase();
    return list.find((f) => f.id === s) ?? list.find((f) => f.name.toLowerCase() === s);
}
export async function fetchFirmware(f, fetchFn = fetch) {
    let r;
    try {
        r = await fetchFn(f.package);
    }
    catch {
        throw new Error(`${f.name} could not be fetched from ${f.package}: no connection`);
    }
    if (!r.ok || !r.arrayBuffer)
        throw new Error(`${f.name} could not be fetched from ${f.package} (${r.status})`);
    const bytes = await r.arrayBuffer();
    if (bytes.byteLength > MAX_PACKAGE)
        throw new Error(`what ${f.package} sent is larger than an FM-1 package`);
    return new Uint8Array(bytes);
}
