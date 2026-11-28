// Client for the Islamify AI worker (free Cloudflare Worker that holds no secrets in the app).
// Endpoints: POST /chat {messages} -> {reply}; POST /transcribe (audio body) -> {text}
import { LS } from './store.js';

export const AI_BASE = 'https://islamify-ai.islamify-ai.workers.dev';

function deviceId() {
  let id = LS.get('ai:device', '');
  if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); LS.set('ai:device', id); }
  return id;
}

async function call(path, body, type) {
  const res = await fetch(AI_BASE + path, {
    method: 'POST',
    headers: { 'content-type': type || 'application/json', 'x-device': deviceId() },
    body: type ? body : JSON.stringify(body),
  });
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new Error(data.error || (res.status === 429 ? 'Daily free limit reached — try again tomorrow' : 'Service unavailable (' + res.status + ')'));
  return data;
}

export const ai = {
  get enabled() { return !!AI_BASE && LS.get('ai:off', false) !== true; },
  async chat(messages, context) { return (await call('/chat', { messages, context })).reply; },
  /** Streams the answer: onDelta(textSoFar) is called as words arrive. Resolves with the full text. */
  async chatStream(messages, context, onDelta, signal, extra) {
    const res = await fetch(AI_BASE + '/chat', {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-device': deviceId() },
      body: JSON.stringify({ messages, context, stream: true, ...(extra || {}) }),
    });
    if (!res.ok || !res.body) {
      let data = {}; try { data = await res.json(); } catch { /* ignore */ }
      throw new Error(data.error || (res.status === 429 ? 'Daily free limit reached — try again tomorrow' : 'Service unavailable (' + res.status + ')'));
    }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '', text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const ev = buf.slice(0, i).trim(); buf = buf.slice(i + 2);
        if (!ev.startsWith('data:')) continue;
        const d = JSON.parse(ev.slice(5));
        if (d.error) throw new Error(d.error);
        if (d.t) { text += d.t; onDelta?.(text); }
      }
    }
    return text;
  },
  async transcribe(blob) { return (await call('/transcribe', blob, blob.type || 'audio/webm')).text || ''; },
};
