// Single shared recitation player: queue of ayahs, per-ayah repeat, loop.
import { audioUrl } from './quran-data.js';
import { profile, bus } from './store.js';

const audio = new Audio();
audio.preload = 'auto';
let queue = [], qi = 0, rep = 0, opts = {};

function playCurrent() {
  const g = queue[qi];
  audio.src = audioUrl(opts.reciter || profile().reciter || 'ar.alafasy', g);
  audio.play().catch((e) => { opts.onError?.(e); bus.emit('audio'); });
  opts.onAyah?.(g, qi);
  bus.emit('audio');
  // Prefetch the next file
  if (qi + 1 < queue.length) { const n = new Audio(); n.preload = 'auto'; n.src = audioUrl(opts.reciter || profile().reciter, queue[qi + 1]); }
}

audio.addEventListener('ended', () => {
  rep++;
  if (rep < (opts.repeat || 1) && !(opts.noRepeat || []).includes(queue[qi])) return playCurrent();
  rep = 0;
  qi++;
  if (qi < queue.length) return playCurrent();
  if (opts.loop) { qi = 0; return playCurrent(); }
  opts.onEnd?.();
  bus.emit('audio');
});
audio.addEventListener('error', () => { opts.onError?.(audio.error); bus.emit('audio'); });

export const player = {
  play(gs, o = {}) { this.stop(); queue = gs; qi = 0; rep = 0; opts = o; if (queue.length) playCurrent(); },
  pause() { audio.pause(); bus.emit('audio'); },
  resume() { if (queue.length) audio.play().catch(() => {}); bus.emit('audio'); },
  stop() { audio.pause(); audio.removeAttribute('src'); queue = []; qi = 0; bus.emit('audio'); },
  next() { if (qi + 1 < queue.length) { qi++; rep = 0; playCurrent(); } },
  prev() { if (qi > 0) { qi--; rep = 0; playCurrent(); } },
  setRepeat(n) { opts.repeat = n; },
  get playing() { return !audio.paused && queue.length > 0; },
  get active() { return queue.length > 0; },
  get current() { return queue[qi]; },
  get options() { return opts; },
};
