// SPDX-License-Identifier: GPL-3.0-only
// Mixdown of the arrangement (OfflineAudioContext) and export to WAV / MP3.
import { segments, projectEnd, barDur } from '../model/project.js';
import { encodeWav, peakOf } from './wav.js';
import { inArtifact, artifactSave } from '../util/host.js';

/**
 * Renders the project to stereo. range: {start, end} in bars (default: the whole arrangement).
 * buffers: Map srcId → AudioBuffer. Returns {channels: [L, R], sampleRate}.
 */
export async function renderProject(p, buffers, { sampleRate = 44100, range = null, tail = 0, avoidClip = true } = {}) {
  const bd = barDur(p);
  const startBar = range ? range.start : 0;
  const endBar = range ? range.end : projectEnd(p);
  if (!(endBar > startBar)) throw new Error('No hay nada que exportar: pon algún loop en el timeline');
  const t0 = startBar * bd, t1 = endBar * bd;
  const length = Math.max(1, Math.ceil((t1 - t0 + tail) * sampleRate));
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  const master = ctx.createGain();
  master.gain.value = p.master ?? 1;
  master.connect(ctx.destination);
  const laneGain = new Map();
  for (const lane of p.lanes) {
    const g = ctx.createGain();
    g.gain.value = lane.gain;
    g.connect(master);
    laneGain.set(lane.id, g);
  }
  for (const s of segments(p, { from: t0, to: t1 })) {
    const buf = buffers.get(s.src.id);
    if (!buf) continue;
    const node = ctx.createBufferSource();
    node.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = s.clip.gain;
    node.connect(g).connect(laneGain.get(s.clip.laneId));
    node.start(s.when - t0, s.offset, s.duration);
  }
  const out = await ctx.startRendering();
  const channels = [out.getChannelData(0), out.getChannelData(1)];
  const peak = peakOf(channels);
  if (avoidClip && peak > 0.98) {
    const k = 0.98 / peak;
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
