// "Ask Islamify": AI guide. Qur'an citations are rendered from the app's own verified text, never from the AI.
import { h, icon, toast, haptic, sheet } from '../ui.js';
import { native } from '../bridge.js';
import { LS } from '../store.js';
import { ai } from '../ai.js';
import { loadMeta, loadText, arNum } from '../quran-data.js';
import { getH, stats as hifzStats } from '../hifz-core.js';
import { logRange, prayerStreak } from '../prayers.js';

const SUGGEST = [
  'How do I make up prayers I missed?',
  'Give me practical tips to never miss Fajr',
  'Explain Ayat al-Kursi simply',
  'How can I have more khushu (focus) in salah?',
  'What breaks wudu?',
  'Best duas to make when I feel anxious',
];

function esc(s) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function mdLite(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|\n)#{1,4} (.+)/g, '$1<b>$2</b>')
    .replace(/(^|\n)[*-] (.+)/g, '$1<span class="li">• $2</span>')
    .replace(/(^|\n)(\d+)\. (.+)/g, '$1<span class="li">$2. $3</span>')
    .replace(/\[\[(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?\]\]/g, (m, s, a, b) => `<button class="vref" data-s="${s}" data-a="${a}" data-b="${b || a}">${s}:${a}${b ? '–' + b : ''}</button>`)
    .replace(/(^|\n)\s*(?:-{3,}|\*{3,}|_{3,})\s*(?=\n|$)/g, '$1')
    .replace(/\*(?!\s)([^*\n]+?)\*/g, '<i>$1</i>')
    .replace(/<\/span>\n+/g, '</span>')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n/g, '<br>');
}

export default async function askPage(root, arg) {
  const [meta, uth, en] = await Promise.all([loadMeta(), loadText('quran-uthmani'), loadText('en-sahih')]);
  let chat = LS.get('ask:chat', []);
  let busy = false;
  const ayahText = (s, a) => (uth[s - 1] && uth[s - 1][a - 1]) || null;

  // context from route: ayah-S-A[-B]
  let ctxAyahs = null;
  const m = /^ayah-(\d+)-(\d+)(?:-(\d+))?$/.exec(arg || '');
  if (m) {
    const s = +m[1], a1 = +m[2], a2 = Math.min(+(m[3] || m[2]), a1 + 9);
    ctxAyahs = [];
    for (let a = a1; a <= a2; a++) if (ayahText(s, a)) ctxAyahs.push({ ref: `${s}:${a}`, ar: ayahText(s, a), en: en[s - 1][a - 1] });
  }

  const list = h('div', { class: 'chat-list' });
  const input = h('textarea', { class: 'chat-input', rows: 1, placeholder: 'Ask about Islam, the Qur\'an, your practice…' });
  const sendBtn = h('button', { class: 'chat-send', 'aria-label': 'Send' }, icon('right', 20));
  input.oninput = () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; };
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  sendBtn.onclick = () => send();

  function verseCard(s, a, b) {
    const sm = meta.surahs[s - 1];
    if (!sm) return null;
    const rows = [];
    for (let x = a; x <= Math.min(b, a + 4, sm.ayahs); x++) rows.push(h('div', { class: 'vc-ayah' }, h('div', { class: 'arabic vc-ar', dir: 'rtl' }, ayahText(s, x), ' ', h('span', { class: 'aend' }, '۝' + arNum(x))), h('p', { class: 'vc-en' }, en[s - 1][x - 1])));
    return rows;
  }
  function showVerse(s, a, b) {
    const sm = meta.surahs[s - 1];
    if (!sm || a > sm.ayahs) { toast('That reference doesn\'t exist — the AI made a mistake'); return; }
    sheet(() => h('div', null, verseCard(s, a, b), h('a', { class: 'btn ghost block', href: `#/quran/${s}/${a}` }, icon('book', 16), 'Open in Qur\'an')), { title: `${sm.en} · ${s}:${a}${b > a ? '–' + b : ''}` });
  }

  function bubble(msg) {
    if (msg.role === 'user') return h('div', { class: 'msg user' }, msg.content);
    const body = h('div', { class: 'msg-body', html: mdLite(msg.content) });
    body.querySelectorAll('.vref').forEach((b) => { b.onclick = () => showVerse(+b.dataset.s, +b.dataset.a, +b.dataset.b); });
    // Show the first cited verse(s) inline, from verified local text
    const refs = [...msg.content.matchAll(/\[\[(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?\]\]/g)].slice(0, 2);
    const cards = refs.map(([, s, a, b]) => { const sm = meta.surahs[+s - 1]; return sm && +a <= sm.ayahs ? h('div', { class: 'verse-card' }, h('small', { class: 'eyebrow' }, `${sm.en} ${s}:${a}${b ? '–' + b : ''} · verified text`), verseCard(+s, +a, +(b || a))) : null; });
    return h('div', { class: 'msg bot' + (msg.error ? ' err' : '') }, h('div', { class: 'bot-ic' }, icon('sparkle', 14)), h('div', { class: 'grow' }, body, cards,
      msg.error ? null : h('div', { class: 'msg-tools' },
        h('button', { onclick: () => { native.share(msg.content.replace(/\[\[(\d+:\d+(?:-\d+)?)\]\]/g, '($1)') + '\n\n— via Islamify'); } }, icon('share', 14)),
        h('button', { onclick: () => { navigator.clipboard?.writeText(msg.content); toast('Copied'); } }, 'Copy'))));
  }

  function paint() {
    list.replaceChildren(
      !chat.length ? h('div', { class: 'ask-empty' },
        h('div', { class: 'ask-logo' }, icon('sparkle', 30)),
        h('h2', null, 'Ask Islamify'),
        h('p', { class: 'muted' }, 'Your guide for questions about Islam, the meaning of ayahs, and staying consistent. Qur\'an verses are always shown from the verified mushaf text.'),
        h('div', { class: 'suggest' }, SUGGEST.map((q) => h('button', { class: 'chip', onclick: () => send(q) }, q)))) : null,
      ...chat.map(bubble),
      busy ? h('div', { class: 'msg bot typing' }, h('div', { class: 'bot-ic' }, icon('sparkle', 14)), h('div', { class: 'dots' }, h('i'), h('i'), h('i'))) : null);
    requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }));
  }

  function profileCtx() {
    const H = getH(); const st = hifzStats(H);
    return `Memorizing: ${H.plan?.title || 'not started'} (${st.memorized} ayahs). Prayer streak: ${prayerStreak(logRange(60))} days.`;
  }

  async function send(text) {
    const q = (text ?? input.value).trim();
    if (!q || busy) return;
    if (!ai.enabled) { toast('AI is not set up yet'); return; }
    input.value = ''; input.style.height = 'auto';
    chat.push({ role: 'user', content: q });
    busy = true; paint(); haptic(8);
    try {
      const reply = await ai.chat(chat.filter((x) => !x.error).slice(-10), { ayahs: ctxAyahs || undefined, profile: profileCtx() });
      chat.push({ role: 'assistant', content: reply || 'Sorry, I could not answer that.' });
    } catch (e) {
      chat.push({ role: 'assistant', content: (navigator.onLine === false ? 'You\'re offline — connect to the internet to ask.' : String(e.message || e)), error: true });
    }
    busy = false;
    chat = chat.slice(-40);
    LS.set('ask:chat', chat);
    paint();
  }

  root.append(h('div', { class: 'page ask' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', onclick: () => history.length > 1 ? history.back() : (location.hash = '#/') }, icon('left')),
      h('div', { class: 'topbar-title' }, h('div', null, 'Ask Islamify'), h('small', null, 'AI guide · free')),
      h('button', { class: 'icon-btn', title: 'New chat', onclick: () => { chat = []; ctxAyahs = null; LS.set('ask:chat', chat); paint(); } }, icon('refresh', 18))),
    ctxAyahs ? h('div', { class: 'ctx-chip' }, icon('book', 14), `Talking about ${meta.surahs[+m[1] - 1].en} ${ctxAyahs[0].ref}${ctxAyahs.length > 1 ? '–' + ctxAyahs[ctxAyahs.length - 1].ref.split(':')[1] : ''}`) : null,
    list,
    h('p', { class: 'ask-note' }, 'AI can make mistakes. Verify hadith, and ask a trusted scholar for personal rulings.'),
    h('div', { class: 'chat-bar' }, input, sendBtn)));
  paint();
  if (ctxAyahs && !chat.some((x) => x.ctx === arg)) {
    const r = ctxAyahs.length > 1 ? `${ctxAyahs[0].ref}–${ctxAyahs[ctxAyahs.length - 1].ref.split(':')[1]}` : ctxAyahs[0].ref;
    chat.push({ role: 'user', content: `Explain ${meta.surahs[+m[1] - 1].en} ${r} simply: meaning, context and a lesson I can act on today.`, ctx: arg });
    busy = true; paint();
    try { chat.push({ role: 'assistant', content: await ai.chat(chat.slice(-6), { ayahs: ctxAyahs, profile: profileCtx() }) }); }
    catch (e) { chat.push({ role: 'assistant', content: String(e.message || e), error: true }); }
    busy = false; LS.set('ask:chat', chat.slice(-40)); paint();
  }
}
