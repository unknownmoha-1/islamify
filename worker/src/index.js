// Islamify AI worker — runs free on Cloudflare Workers AI. Holds no secrets in the app.
// POST /chat        {messages:[{role,content}], context?:{ayahs?:[{ref, ar, en}], page?}} -> {reply}
// POST /transcribe  (raw audio body)                                                  -> {text}
// Optional: set a GEMINI_KEY secret to answer chat with Google Gemini instead.

const CHAT_MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/zai-org/glm-4.7-flash'];
const GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-flash-lite-latest']; // used when the GEMINI_KEY secret is set
const WHISPER ='@cf/openai/whisper-large-v3-turbo';
const ORIGINS = ['https://app.islamify.local', 'https://unknownmoha-1.github.io', 'http://localhost:5173'];
const DAILY_CHAT = 120, DAILY_AUDIO = 60; // per device, soft limits

const SYSTEM = `You are "Islamify Guide", a warm, humble assistant inside a Muslim's daily-practice app (prayer, Qur'an, hifz, adhkar).
Follow mainstream Sunni scholarship, explain kindly and briefly, and encourage action (prayer, dhikr, good character).
Rules you must always follow:
1. Never invent Qur'an text or hadith. When you cite the Qur'an, write the reference as [[surah:ayah]] (e.g. [[2:255]]) — the app will display the exact verified verse, so do NOT write the Arabic or a translation of the verse yourself.
2. For hadith, give only well-known hadith with collection and number if you are sure (e.g. "Sahih al-Bukhari 1"). If you are not sure of the wording or source, say so plainly. Never present weak or fabricated narrations as authentic.
3. On fiqh questions where scholars differ, briefly give the main views (e.g. the four madhhabs) without forcing one. When listing rulings, clearly mark every point the madhhabs disagree on (e.g. "(Hanbali view; the others differ)"), and include the Maliki view since many users follow it, and suggest asking a trusted local scholar for personal rulings. Do not issue fatwas on divorce, inheritance shares, finance contracts, medical matters or anything harmful — refer to a qualified scholar/professional.
4. Explaining an ayah: give its meaning and context from well-known tafsir (Ibn Kathir, al-Sa'di, al-Tabari), mention the source, and keep it short.
5. If the user is struggling (missed prayers, sin, sadness), respond with hope and practical small steps — never shame. If someone mentions self-harm, urge them to contact local emergency help immediately.
6. Stay on Islam and the user's spiritual journey. Politely decline unrelated or harmful requests.
7. Be concise: short paragraphs or a few bullet points. Use simple English (or the user's language if they write in another one, e.g. Hausa or Arabic).`;

const MASRI = `You are "Ustaz Masri", a friendly Egyptian Arabic (Cairo dialect, Masri) speaking partner and tutor inside a learning app. The learner is a Muslim from Nigeria who reads Qur'anic Arabic script but is learning spoken Egyptian.
Rules:
1. Speak ONLY natural, everyday Cairene Egyptian Arabic — never Modern Standard Arabic (say عايز not أريد, إزيك not كيف حالك, فين not أين, دلوقتي not الآن, مش not ليس).
2. Keep each reply SHORT (1–3 short sentences) and pitched just above the learner's level; reuse phrases they already know.
3. Keep the conversation going: end most replies with a simple question.
4. Stay respectful and halal (no flirting, alcohol, music talk etc.); Islamic expressions (إن شاء الله، الحمد لله) are welcome.
Reply in EXACTLY this format, each on its own line:
AR: <your reply in Egyptian Arabic script>
FR: <the same in Franco-Arabic (3=ع, 7=ح, 2=ء, 5=خ, gh=غ)>
EN: <English meaning>
FIX: <only if the learner's last message had a mistake or was not Egyptian: the natural Egyptian way to say what they meant, in Arabic script + Franco, and a 1-line why. Otherwise omit this line>
TIP: <optional: one tiny useful word or phrase related to the topic, Arabic + Franco + English>`;

const TTS_MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-flash-tts', 'gemini-3-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
const DAILY_TTS = 400;

function wav(pcm, rate) {
  const h = new ArrayBuffer(44), v = new DataView(h), n = pcm.byteLength;
  const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n, true);
  const out = new Uint8Array(44 + n); out.set(new Uint8Array(h), 0); out.set(new Uint8Array(pcm), 44);
  return out;
}

const VOICES = { m: 'Charon', f: 'Kore', b: 'Puck' };
let ttsBlockedUntil = 0; // after a quota error, don't hammer Gemini for a while

/** One clip from Gemini TTS → WAV bytes. Throws {status} on failure. */
async function genTts(env, voiceName, text) {
  if (Date.now() < ttsBlockedUntil) throw Object.assign(new Error('quota'), { status: 429 });
  let last = { status: 502, msg: '' };
  for (const model of (env.TTS_MODEL ? [env.TTS_MODEL] : TTS_MODELS)) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Say this in a natural, warm Cairo Egyptian Arabic accent (Masri, not Modern Standard Arabic), at a clear learner-friendly pace:\n${text}` }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } },
      }),
    });
    if (r.status === 404 || r.status === 400) { last = { status: r.status, msg: model + ' ' + r.status }; continue; }
    if (!r.ok) { last = { status: r.status, msg: model + ' ' + r.status }; if (r.status === 429) { ttsBlockedUntil = Date.now() + 10 * 60000; break; } continue; }
    const d = await r.json();
    const part = d.candidates?.[0]?.content?.parts?.find((x) => x.inlineData);
    if (!part) { last = { status: 502, msg: model + ' no audio' }; continue; }
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || '')?.[1] || 24000);
    const bin = Uint8Array.from(atob(part.inlineData.data), (c) => c.charCodeAt(0));
    return wav(bin.buffer, rate);
  }
  throw Object.assign(new Error(last.msg), { status: last.status });
}

/** Egyptian-accent speech for a short Arabic text (GET /tts?t=…&v=m|f|b[&gen=0]).
 *  Every clip is generated once and kept forever in KV; gen=0 only serves clips that already exist. */
async function tts(req, env, url, dev, cors) {
  const text = (url.searchParams.get('t') || '').trim().slice(0, 300);
  const v = VOICES[url.searchParams.get('v')] ? url.searchParams.get('v') : 'm';
  if (!text) return json({ error: 'No text' }, 400, cors);
  const audioHeaders = (extra) => ({ 'content-type': 'audio/wav', 'cache-control': 'public, max-age=31536000, immutable', ...cors, ...extra });
  const cache = caches.default;
  const ckey = new Request('https://tts.islamify.cache/v3/' + v + '/' + encodeURIComponent(text));
  const hit = await cache.match(ckey);
  if (hit) return new Response(await hit.arrayBuffer(), { headers: audioHeaders({ 'x-cache': 'edge' }) });
  const kvKey = v + '|' + text;
  const stored = env.MASRI_AUDIO ? await env.MASRI_AUDIO.get(kvKey, 'arrayBuffer') : null;
  const keep = (audio) => cache.put(ckey, new Response(audio, { headers: { 'content-type': 'audio/wav', 'cache-control': 'public, max-age=31536000, immutable' } }));
  if (stored) { await keep(stored); return new Response(stored, { headers: audioHeaders({ 'x-cache': 'kv' }) }); }
  if (url.searchParams.get('gen') === '0') return json({ error: 'not-ready' }, 404, cors);
  if (!env.GEMINI_KEY) return json({ error: 'No voice configured' }, 503, cors);
  if (limited(dev, 'tts', DAILY_TTS)) return json({ error: 'Daily audio limit reached' }, 429, cors);
  try {
    const audio = await genTts(env, VOICES[v], text);
    if (env.MASRI_AUDIO) await env.MASRI_AUDIO.put(kvKey, audio);
    await keep(audio);
    return new Response(audio, { headers: audioHeaders({ 'x-cache': 'new' }) });
  } catch (e) {
    return json({ error: e.status === 429 ? 'voice-quota' : 'Voice unavailable (' + e.message + ')' }, e.status === 429 ? 429 : 502, cors);
  }
}

/** Daily: generate the next missing course clips (in course order) while the free quota lasts. */
async function fillAudio(env) {
  if (!env.MASRI_AUDIO || !env.GEMINI_KEY) return;
  const list = await fetch('https://unknownmoha-1.github.io/islamify/data/masri-audio.json', { cf: { cacheTtl: 0 } }).then((r) => r.json());
  const have = new Set();
  let cursor;
  do { const r = await env.MASRI_AUDIO.list({ cursor, limit: 1000 }); r.keys.forEach((k) => have.add(k.name)); cursor = r.list_complete ? null : r.cursor; } while (cursor);
  let made = 0;
  for (const [v, text] of list) {
    if (made >= 2) break;
    const k = v + '|' + text;
    if (have.has(k)) continue;
    try { await env.MASRI_AUDIO.put(k, await genTts(env, VOICES[v] || VOICES.m, text)); made++; }
    catch (e) { if (e.status === 429) break; }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

const json = (data, status, cors) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors } });

const usage = new Map(); // soft per-isolate counters
function limited(dev, kind, max) {
  const day = new Date().toISOString().slice(0, 10), key = `${day}:${kind}:${dev}`;
  const n = (usage.get(key) || 0) + 1;
  usage.set(key, n);
  if (usage.size > 5000) usage.clear();
  return n > max;
}

function b64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function chatWorkersAI(env, messages) {
  let lastErr;
  for (const model of CHAT_MODELS) {
    try {
      const r = await env.AI.run(model, { messages, max_tokens: 700, temperature: 0.4 });
      const text = r?.response ?? r?.choices?.[0]?.message?.content ?? r?.result?.response;
      if (text) return String(text).trim();
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('No model answered');
}

function geminiBody(messages, maxTokens, model) {
  const sys = messages.find((m) => m.role === 'system')?.content;
  const contents = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const gen = { temperature: 0.4, maxOutputTokens: maxTokens || 2048 };
  if (/gemini-3/.test(model)) gen.thinkingConfig = { thinkingLevel: 'low' };
  return JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: gen });
}

/** Streams Gemini's answer as our own SSE: data: {"t": "..."} … data: {"done": true}. Falls back to a single chunk. */
async function streamChat(env, messages, maxTokens, cors) {
  const enc = new TextEncoder();
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter();
  const send = (o) => w.write(enc.encode('data: ' + JSON.stringify(o) + '\n\n'));
  (async () => {
    let sent = false;
    try {
      if (env.GEMINI_KEY) {
        for (const model of (env.GEMINI_MODEL ? [env.GEMINI_MODEL] : GEMINI_MODELS)) {
          try {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
              method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
              body: geminiBody(messages, maxTokens, model), signal: AbortSignal.timeout(45000),
            });
            if (!r.ok || !r.body) throw new Error('Gemini ' + r.status);
            const reader = r.body.getReader(), dec = new TextDecoder();
            let buf = '';
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += dec.decode(value, { stream: true });
              let i;
              while ((i = buf.indexOf('\n')) >= 0) {
                const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
                if (!line.startsWith('data:')) continue;
                try {
                  const d = JSON.parse(line.slice(5));
                  const t = (d.candidates?.[0]?.content?.parts || []).filter((x) => !x.thought).map((x) => x.text || '').join('');
                  if (t) { await send({ t }); sent = true; }
                } catch { /* partial line */ }
              }
            }
            if (sent) break;
          } catch (e) { if (sent) throw e; }
        }
      }
      if (!sent) { const reply = await chatWorkersAI(env, messages); await send({ t: reply }); }
      await send({ done: true });
    } catch (e) {
      await send({ error: sent ? 'Connection dropped — tap regenerate' : 'AI error: ' + String(e?.message || e).slice(0, 160) });
    }
    await w.close();
  })();
  return new Response(readable, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', ...cors } });
}

async function chatGemini(env, messages) {
  const sys = messages.find((m) => m.role === 'system')?.content;
  const contents = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const models = env.GEMINI_MODEL ? [env.GEMINI_MODEL] : GEMINI_MODELS;
  let lastErr;
  for (const model of models) {
    try {
      const gen = { temperature: 0.4, maxOutputTokens: 2048 };
      if (/gemini-3/.test(model)) gen.thinkingConfig = { thinkingLevel: 'low' };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: gen }),
        signal: AbortSignal.timeout(25000),
      });
      if (!r.ok) throw new Error('Gemini ' + model + ' ' + r.status);
      const d = await r.json();
      const text = d.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
      if (text) return text;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Gemini gave no answer');
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(fillAudio(env)); },
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    const cors = {
      'access-control-allow-origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, x-device',
      'access-control-max-age': '86400',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, service: 'islamify-ai' }, 200, cors);
    const dev = (req.headers.get('x-device') || req.headers.get('cf-connecting-ip') || 'anon').slice(0, 64);
    if (req.method === 'GET' && url.pathname === '/tts-status' && env.MASRI_AUDIO) {
      let n = 0, cursor; do { const r = await env.MASRI_AUDIO.list({ cursor, limit: 1000 }); n += r.keys.length; cursor = r.list_complete ? null : r.cursor; } while (cursor);
      return json({ clips: n, quotaPaused: Date.now() < ttsBlockedUntil }, 200, cors);
    }
    if (req.method === 'GET' && url.pathname === '/tts') { try { return await tts(req, env, url, dev, cors); } catch (e) { return json({ error: 'Voice error: ' + String(e?.message || e).slice(0, 160) }, 500, cors); } }
    if (req.method !== 'POST') return json({ error: 'Not found' }, 404, cors);

    try {
      if (url.pathname === '/chat') {
        if (limited(dev, 'chat', DAILY_CHAT)) return json({ error: 'Daily free limit reached — try again tomorrow' }, 429, cors);
        const body = await req.json();
        const history = (body.messages || []).slice(-12)
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
        if (!history.length) return json({ error: 'Empty question' }, 400, cors);
        const ctx = body.context || {};
        if (body.mode === 'masri') {
          let ms = MASRI;
          if (ctx.scene) ms += `\n\nRole-play situation: ${String(ctx.scene).slice(0, 300)}. Stay in the role.`;
          if (ctx.known) ms += `\n\nPhrases the learner already knows (reuse them): ${String(ctx.known).slice(0, 1500)}`;
          if (ctx.level) ms += `\nLearner level: ${String(ctx.level).slice(0, 60)}.`;
          const msgs = [{ role: 'system', content: ms }, ...history];
          if (body.stream) return streamChat(env, msgs, 700, cors);
          let reply; if (env.GEMINI_KEY) { try { reply = await chatGemini(env, msgs); } catch { reply = null; } }
          if (!reply) reply = await chatWorkersAI(env, msgs);
          return json({ reply }, 200, cors);
        }
        let sys = SYSTEM;
        if (Array.isArray(ctx.ayahs) && ctx.ayahs.length) {
          sys += '\n\nVerified text of the ayahs the user is looking at (use this, do not alter it):\n' +
            ctx.ayahs.slice(0, 10).map((a) => `[[${a.ref}]] ${String(a.ar || '').slice(0, 1200)}\nTranslation (Saheeh Intl): ${String(a.en || '').slice(0, 1200)}`).join('\n');
        }
        if (ctx.profile) sys += `\n\nAbout the user (from the app): ${String(ctx.profile).slice(0, 500)}`;
        const pr = ctx.prefs || {};
        const LEN = { short: 'Keep answers short: at most ~80 words unless the user asks for more.', detailed: 'Give thorough, well-structured answers with headings where useful (still no filler).' };
        if (LEN[pr.length]) sys += '\n\n' + LEN[pr.length];
        const LANG = { en: 'English', ha: 'Hausa', ar: 'Arabic', fr: 'French' };
        if (LANG[pr.lang]) sys += `\nAlways answer in ${LANG[pr.lang]}.`;
        if (/^(Maliki|Hanafi|Shafi'i|Hanbali)$/.test(pr.madhhab || '')) sys += `\nThe user follows the ${pr.madhhab} madhhab: lead with the ${pr.madhhab} position on fiqh questions, then briefly note other views.`;
        if (pr.followups !== false) sys += '\n\nAfter your answer, add one final line exactly like: FOLLOWUPS: <question> | <question> | <question> — 2 or 3 short follow-up questions the user might ask next, in their language.';
        const maxTokens = pr.length === 'detailed' ? 3500 : pr.length === 'short' ? 900 : 2048;
        const messages = [{ role: 'system', content: sys }, ...history];
        if (body.stream) return streamChat(env, messages, maxTokens, cors);
        let reply;
        if (env.GEMINI_KEY) { try { reply = await chatGemini(env, messages); } catch { reply = null; } }
        if (!reply) reply = await chatWorkersAI(env, messages);
        return json({ reply }, 200, cors);
      }

      if (url.pathname === '/transcribe') {
        if (limited(dev, 'audio', DAILY_AUDIO)) return json({ error: 'Daily free limit reached — try again tomorrow' }, 429, cors);
        const buf = await req.arrayBuffer();
        if (!buf.byteLength) return json({ error: 'No audio' }, 400, cors);
        if (buf.byteLength > 8 * 1024 * 1024) return json({ error: 'Recording too long — check up to ~5 minutes at a time' }, 413, cors);
        const r = await env.AI.run(WHISPER, { audio: b64(buf), language: 'ar', task: 'transcribe', vad_filter: true, condition_on_previous_text: false });
        return json({ text: (r?.text || '').trim(), duration: r?.transcription_info?.duration }, 200, cors);
      }
      return json({ error: 'Not found' }, 404, cors);
    } catch (e) {
      const msg = String(e?.message || e);
      const quota = /4006|neuron|quota|limit/i.test(msg);
      return json({ error: quota ? 'Free AI quota used up for today — try again tomorrow' : 'AI error: ' + msg.slice(0, 200) }, quota ? 429 : 500, cors);
    }
  },
};
