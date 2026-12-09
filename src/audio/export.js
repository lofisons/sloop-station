// SPDX-License-Identifier: GPL-3.0-only
// Exports: a recording to WAV or MP3, and saving a file where the platform lets the user put it.
import { encodeWav, peakOf } from './wav.js';
import { inArtifact, artifactSave } from '../util/host.js';

/** Scales a recording down so its peak is at most `ceil` (no clipping in the file). */
export function normalizePeak({ channels, sampleRate }, ceil = 0.98) {
  const peak = peakOf(channels);
  if (peak > ceil) {
    const k = ceil / peak;
    channels.forEach((ch) => { for (let i = 0; i < ch.length; i++) ch[i] *= k; });
  }
  return { channels, sampleRate, peak };
}

export function wavBlob({ channels, sampleRate }) {
  return new Blob([encodeWav(channels, sampleRate)], { type: 'audio/wav' });
}

/** MP3 in a worker. onProgress(0..1). */
export function mp3Blob({ channels, sampleRate }, { kbps = 192, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./mp3-worker.js', import.meta.url));
    w.onmessage = (e) => {
      const m = e.data;
      if (m.progress !== undefined) onProgress?.(m.progress);
      else if (m.done) { w.terminate(); resolve(new Blob(m.parts, { type: 'audio/mpeg' })); }
      else if (m.error) { w.terminate(); reject(new Error(m.error)); }
    };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'mp3 worker failed')); };
    const left = channels[0].slice(), right = channels[1].slice();
    w.postMessage({ left, right, sampleRate, kbps }, [left.buffer, right.buffer]);
  });
}

/** Saves a blob: through the app's host when there is one (Android), the share sheet on phones when it can take
 *  files, else a download (the desktop app asks where). Returns 'saved' | 'shared' | 'downloaded' | 'cancelled'. */
export async function saveBlob(blob, filename) {
  if (inArtifact()) return artifactSave(blob, filename);
  if (window.mjolnirHost?.saveFile) return window.mjolnirHost.saveFile(blob, filename);   // the Android app
  const file = typeof File === 'function' ? new File([blob], filename, { type: blob.type }) : null;
  if (file && navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}
