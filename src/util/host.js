// SPDX-License-Identifier: GPL-3.0-only
// Where m-jolnir runs. Inside a Claude artifact the page is a sandboxed frame: no Web MIDI, no microphone (so no
// FM-1, only the demo device), no service worker, and files leave through the artifact's `downloads` capability,
// which takes a fixed list of extensions (MP3 yes; WAV and .mr no).
export const inArtifact = () => typeof window !== 'undefined' && typeof window.claude?.use === 'function';

const ARTIFACT_EXT = new Set('gif png jpg jpeg webp mp4 webm mov txt json md docx pptx epub csv ttf html svg pdf xlsx zip fig ics mp3 m4a tif tiff otf woff2 psd ai sketch'.split(' '));

/** Saves through the artifact host. Returns 'downloaded' | 'cancelled'; throws with a readable message. */
export async function artifactSave(blob, filename) {
  const dl = await window.claude.use('downloads');
  if (!dl) throw new Error('este artifact no puede guardar archivos');
  let name = filename;
  const ext = name.split('.').pop().toLowerCase();
  if (ext === 'mr' || ext === 'mjolnir') name += '.json';       // the host refuses .mr: the same JSON, importable
  else if (!ARTIFACT_EXT.has(ext)) throw new Error(`aquí no se pueden guardar archivos .${ext} (usa MP3)`);
  try {
    await dl.save({ filename: name, data: blob });
    return 'downloaded';
  } catch (e) {
    if (e?.code === 'declined') return 'cancelled';
    if (e?.code === 'host_unavailable') throw new Error('esta app de Claude no guarda archivos: abre el artifact en un navegador');
    throw new Error(e?.message || 'no se pudo guardar');
  }
}
