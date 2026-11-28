// "Ask Islamify": AI guide. Qur'an citations are rendered from the app's own verified text, never from the AI.
import { h, icon, toast, haptic, sheet, toggle, segmented } from '../ui.js';
import { native, onNative } from '../bridge.js';
import { LS } from '../store.js';
import { ai } from '../ai.js';
import { loadMeta, loadText, arNum } from '../quran-data.js';
import { getH, stats as hifzStats } from '../hifz-core.js';
import { logRange, prayerStreak, qadaTotal } from '../prayers.js';

const SUGGEST = [
  ['mosque', 'How do I make up prayers I missed?'],
  ['sunrise', 'Practical tips to never miss Fajr'],
  ['book', 'Explain Ayat al-Kursi simply'],
  ['heart', 'How can I have more khushu in salah?'],
  ['info', 'What breaks wudu?'],
  ['sparkle', 'Best duas when I feel anxious'],
];
const DEF_PREFS = { length: 'balanced', lang: 'auto', madhhab: '', personal: true, followups: true, cards: true };
const prefs = () => ({ ...DEF_PREFS, ...LS.get('ask:prefs', {}) });

// ---- conversations: LS 'ask:chats' = [{ id, title, at, msgs: [{role, content, error?, ctx?}] }] ----
function loadChats() {
  let chats = LS.get('ask:chats', null);
  if (!chats) {
    const old = LS.get('ask:chat', []);
    chats = old.length ? [{ id: 'c' + Date.now(), title: titleOf(old), at: Date.now(), msgs: old }] : [];
    LS.set('ask:chats', chats);
  }
  return chats;
}
function titleOf(msgs) {
  const q = msgs.find((m) => m.role === 'user')?.content || 'New chat';
  return q.length > 48 ? q.slice(0, 46) + '…' : q;
}
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };

function esc(s) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function splitFollowups(text) {
  const i = text.search(/\n?\s*FOLLOWUPS?:/i);
  if (i < 0) return { body: text, fu: [] };
  const fu = text.slice(i).replace(/^\s*FOLLOWUPS?:\s*/i, '').split('|').map((x) => x.trim().replace(/^[-*\d.\s]+/, '')).filter((x) => x.length > 3).slice(0, 3);
  return { body: text.slice(0, i).trimEnd(), fu };
}
function mdLite(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|\n)#{1,4} (.+)/g, '$1<span class="h">$2</span>')
    .replace(/(^|\n)\s*[*-] (.+)/g, '$1<span class="li">$2</span>')
    .replace(/(^|\n)(\d+)\. (.+)/g, '$1<span class="li n"><i>$2.</i> $3</span>')
    .replace(/\[\[(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?\]\]/g, (m, s, a, b) => `<button class="vref" data-s="${s}" data-a="${a}" data-b="${b || a}">${s}:${a}${b ? '–' + b : ''}</button>`)
    .replace(/(^|\n)\s*(?:-{3,}|\*{3,}|_{3,})\s*(?=\n|$)/g, '$1')
    .replace(/\*(?!\s)([^*\n]+?)\*/g, '<i>$1</i>')
    .replace(/<\/span>\n+/g, '</span>')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n/g, '<br>');
}

export default async function askPage(root, arg) {
  const [meta, uth, en] = await Promise.all([loadMeta(), loadText('quran-uthmani'), loadText('en-sahih')]);
  let chats = loadChats();
  let cur = null; // current conversation
  let busy = false, ctrl = null, voiceOn = false;
  const ayahText = (s, a) => (uth[s - 1] && uth[s - 1][a - 1]) || null;

  // Context from route: ayah-S-A[-B]
  let ctxAyahs = null;
  const m = /^ayah-(\d+)-(\d+)(?:-(\d+))?$/.exec(arg || '');
  if (m) {
    const s = +m[1], a1 = +m[2], a2 = Math.min(+(m[3] || m[2]), a1 + 9);
    ctxAyahs = [];
    for (let a = a1; a <= a2; a++) if (ayahText(s, a)) ctxAyahs.push({ ref: `${s}:${a}`, ar: ayahText(s, a), en: en[s - 1][a - 1] });
  }

  const list = h('div', { class: 'chat-list' });
  const input = h('textarea', { class: 'chat-input', rows: 1, placeholder: 'Ask anything…' });
  const sendBtn = h('button', { class: 'chat-send', 'aria-label': 'Send' }, icon('right', 20));
  const micBtn = h('button', { class: 'chat-mic', 'aria-label': 'Speak your question' }, icon('mic', 19));
  input.oninput = () => { input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px'; sendBtn.classList.toggle('ready', !!input.value.trim()); };
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  sendBtn.onclick = () => (busy ? stopGen() : send());
  const titleEl = h('div', null, 'Ask Islamify');
  const subEl = h('small', null, 'AI guide · free');

  // ---- voice input ----
  micBtn.onclick = () => {
    if (voiceOn) { native.stopSpeech(); return; }
    const p = prefs();
    voiceOn = true; micBtn.classList.add('on'); input.placeholder = 'Listening…'; haptic(10);
    native.startSpeech(p.lang === 'ar' ? 'ar-SA' : p.lang === 'ha' ? 'ha-NG' : p.lang === 'fr' ? 'fr-FR' : 'en-US');
  };
  const offSpeech = onNative('speech', (d) => {
    if (!voiceOn || !d) return;
    if ((d.type === 'partial' || d.type === 'final') && d.text) { input.value = d.text; input.oninput(); }
    if (d.type === 'final' && d.text) { voiceOn = false; native.stopSpeech(); }
    if (d.type === 'end' || d.type === 'error' || (d.type === 'final' && !d.text)) {
      voiceOn = false; micBtn.classList.remove('on'); input.placeholder = 'Ask anything…';
      if (d.type === 'error' && d.text === 'unavailable') toast('Voice input isn\'t available on this phone');
    }
  });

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

  function botBody(msg, live) {
    const { body, fu } = splitFollowups(msg.content);
    const el = h('div', { class: 'msg-body' + (live ? ' live' : ''), html: mdLite(body) + (live ? '<span class="caret"></span>' : '') });
    el.querySelectorAll('.vref').forEach((b) => { b.onclick = () => showVerse(+b.dataset.s, +b.dataset.a, +b.dataset.b); });
    return { el, body, fu };
  }

  function bubble(msg, k) {
    if (msg.role === 'user') return h('div', { class: 'msg user' }, h('div', { class: 'msg-u' }, msg.content));
    const { el: body, body: text, fu } = botBody(msg, false);
    const p = prefs();
    const refs = p.cards ? [...text.matchAll(/\[\[(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?\]\]/g)].slice(0, 2) : [];
    const cards = refs.map(([, s, a, b]) => { const sm = meta.surahs[+s - 1]; return sm && +a <= sm.ayahs ? h('div', { class: 'verse-card' }, h('small', { class: 'eyebrow' }, `${sm.en} ${s}:${a}${b ? '–' + b : ''} · verified text`), verseCard(+s, +a, +(b || a))) : null; });
    const last = k === cur.msgs.length - 1;
    const plain = text.replace(/\[\[(\d+:\d+(?:-\d+)?)\]\]/g, '($1)');
    return h('div', { class: 'msg bot' + (msg.error ? ' err' : '') },
      h('div', { class: 'bot-ic' }, icon('sparkle', 14)),
      h('div', { class: 'grow' }, body, cards,
        msg.error
          ? h('div', { class: 'msg-tools' }, h('button', { onclick: regenerate }, icon('refresh', 14), 'Try again'))
          : h('div', { class: 'msg-tools' },
            h('button', { title: 'Copy', onclick: () => { navigator.clipboard?.writeText(plain); toast('Copied'); } }, icon('copy', 14), 'Copy'),
            h('button', { title: 'Share', onclick: () => native.share(plain + '\n\n— via Islamify') }, icon('share', 14), 'Share'),
            last ? h('button', { title: 'Regenerate', onclick: regenerate }, icon('refresh', 14), 'Retry') : null),
        last && fu.length && !busy ? h('div', { class: 'followups' }, fu.map((q) => h('button', { class: 'fu', onclick: () => send(q) }, icon('right', 13), q))) : null));
  }

  function empty() {
    return h('div', { class: 'ask-empty' },
      h('div', { class: 'ask-logo' }, icon('sparkle', 30)),
      h('h2', null, 'Assalamu alaikum'),
      h('p', { class: 'muted' }, 'Ask anything about Islam, an ayah, or your practice. Qur\'an verses are always shown from the verified mushaf text.'),
      h('div', { class: 'suggest-grid' }, SUGGEST.map(([ic, q]) => h('button', { class: 'sg', onclick: () => send(q) }, icon(ic, 18), h('span', null, q)))));
  }

  function paint(scroll = true) {
    titleEl.textContent = cur && cur.msgs.length ? titleOf(cur.msgs) : 'Ask Islamify';
    subEl.textContent = busy ? 'typing…' : 'AI guide · free';
    list.replaceChildren(!cur || !cur.msgs.length ? empty() : null, ...(cur ? cur.msgs.map(bubble) : []));
    sendBtn.replaceChildren(icon(busy ? 'pause' : 'right', 20));
    sendBtn.classList.toggle('stop', busy);
    if (scroll) requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }));
  }

  function persist() {
    if (!cur || !cur.msgs.length) return;
    cur.at = Date.now(); cur.title = titleOf(cur.msgs);
    chats = [cur, ...chats.filter((c) => c.id !== cur.id)].slice(0, 30);
    LS.set('ask:chats', chats);
    LS.set('ask:current', cur.id);
  }
  function newChat() { if (busy) stopGen(); cur = { id: 'c' + Date.now(), title: 'New chat', at: Date.now(), msgs: [] }; ctxAyahs = null; LS.set('ask:current', cur.id); paint(); input.focus(); }

  function profileCtx() {
    if (!prefs().personal) return undefined;
    const H = getH(); const st = hifzStats(H);
    return `Memorizing: ${H.plan?.title || 'not started'} (${st.memorized} ayahs). Prayer streak: ${prayerStreak(logRange(60))} days. Make-up prayers owed: ${qadaTotal()}.`;
  }

  async function ask() {
    busy = true; paint();
    const p = prefs();
    const live = { role: 'assistant', content: '' };
    cur.msgs.push(live);
    paint();
    const liveEl = list.lastChild?.querySelector('.msg-body');
    let lastPaint = 0;
    ctrl = new AbortController();
    try {
      const history = cur.msgs.filter((x) => !x.error && x !== live).slice(-12).map(({ role, content }) => ({ role, content: role === 'assistant' ? splitFollowups(content).body : content }));
      const text = await ai.chatStream(history, { ayahs: ctxAyahs || undefined, profile: profileCtx(), prefs: { length: p.length, lang: p.lang, madhhab: p.madhhab, followups: p.followups } }, (t) => {
        live.content = t;
        const now = performance.now();
        if (liveEl && now - lastPaint > 60) {
          lastPaint = now;
          liveEl.innerHTML = mdLite(splitFollowups(t).body) + '<span class="caret"></span>';
          const r = liveEl.getBoundingClientRect();
          if (r.bottom > window.innerHeight - 120) window.scrollBy({ top: r.bottom - window.innerHeight + 140 });
        }
      }, ctrl.signal);
      live.content = text || 'Sorry, I could not answer that.';
    } catch (e) {
      if (e.name === 'AbortError') { if (!live.content) cur.msgs.pop(); }
      else { live.content = (navigator.onLine === false ? 'You\'re offline — connect to the internet to ask.' : String(e.message || e)); live.error = true; }
    }
    busy = false; ctrl = null;
    persist(); paint(false);
  }

  function stopGen() { ctrl?.abort(); haptic(10); }

  async function send(text) {
    const q = (text ?? input.value).trim();
    if (!q || busy) return;
    if (!ai.enabled) { toast('AI is turned off in settings'); return; }
    if (!cur) newChat();
    input.value = ''; input.oninput();
    cur.msgs.push({ role: 'user', content: q });
    haptic(8);
    await ask();
  }

  function regenerate() {
    if (busy || !cur) return;
    while (cur.msgs.length && cur.msgs[cur.msgs.length - 1].role === 'assistant') cur.msgs.pop();
    if (cur.msgs.length) ask();
  }

  function historySheet() {
    sheet((close) => h('div', null,
      h('button', { class: 'btn primary block', onclick: () => { close(); newChat(); } }, icon('plus', 16), 'New chat'),
      chats.length ? h('div', { class: 'sheet-list chats' }, chats.map((c) => h('div', { class: 'chat-row' + (cur?.id === c.id ? ' on' : '') },
        h('button', { class: 'grow', onclick: () => { cur = c; LS.set('ask:current', c.id); close(); paint(); } }, h('b', null, c.title), h('small', { class: 'muted' }, `${Math.ceil(c.msgs.length / 2)} message${c.msgs.length > 2 ? 's' : ''} · ${ago(c.at)}`)),
        h('button', { class: 'icon-btn ghost', 'aria-label': 'Delete chat', onclick: (e) => { e.stopPropagation(); chats = chats.filter((x) => x.id !== c.id); LS.set('ask:chats', chats); if (cur?.id === c.id) newChat(); close(); historySheet(); } }, icon('x', 16)))))
        : h('p', { class: 'muted center' }, 'No saved chats yet.'),
      chats.length ? h('button', { class: 'btn ghost block', onclick: () => { chats = []; LS.set('ask:chats', []); close(); newChat(); toast('All chats deleted'); } }, 'Delete all chats') : null), { title: 'Your chats' });
  }

  function settingsSheet() {
    sheet((close) => {
      const p = prefs();
      const set = (k, v) => { LS.set('ask:prefs', { ...prefs(), [k]: v }); };
      return h('div', { class: 'ai-settings' },
        h('label', { class: 'field' }, h('span', null, 'Answer length'), segmented([['short', 'Short'], ['balanced', 'Balanced'], ['detailed', 'Detailed']], p.length, (v) => set('length', v))),
        h('label', { class: 'field' }, h('span', null, 'Language'), segmented([['auto', 'Auto'], ['en', 'English'], ['ha', 'Hausa'], ['ar', 'العربية']], p.lang, (v) => set('lang', v))),
        h('label', { class: 'field' }, h('span', null, 'My madhhab (for fiqh questions)'), segmented([['', 'Any'], ['Maliki', 'Maliki'], ['Hanafi', 'Hanafi'], ['Shafi\'i', 'Shafi\'i'], ['Hanbali', 'Hanbali']], p.madhhab, (v) => set('madhhab', v))),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'Personalize'), h('small', { class: 'muted' }, 'Share my streaks and hifz progress so answers fit me')), toggle(p.personal, (v) => set('personal', v))),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'Suggested follow-ups'), h('small', { class: 'muted' }, 'Show questions to ask next')), toggle(p.followups, (v) => set('followups', v))),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'Verse cards'), h('small', { class: 'muted' }, 'Show cited ayahs inline from the mushaf')), toggle(p.cards, (v) => { set('cards', v); paint(false); })),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'AI features'), h('small', { class: 'muted' }, 'Turn off to hide Ask Islamify and AI checks')), toggle(!LS.get('ai:off', false), (v) => LS.set('ai:off', !v))),
        h('p', { class: 'muted xs' }, 'Answers come from Google Gemini through Islamify\'s server. Don\'t share private details you wouldn\'t want sent.'),
        h('button', { class: 'btn primary block', onclick: close }, 'Done'));
    }, { title: 'AI settings' });
  }

  // restore the last conversation (unless an ayah context starts a fresh one)
  const lastId = LS.get('ask:current', null);
  cur = ctxAyahs ? null : chats.find((c) => c.id === lastId) || null;

  root.append(h('div', { class: 'page ask' },
    h('header', { class: 'topbar ask-top' },
      h('button', { class: 'icon-btn', onclick: () => history.length > 1 ? history.back() : (location.hash = '#/') }, icon('left')),
      h('button', { class: 'topbar-title ask-title', onclick: historySheet }, titleEl, subEl),
      h('button', { class: 'icon-btn', title: 'Chats', onclick: historySheet }, icon('grid', 18)),
      h('button', { class: 'icon-btn', title: 'AI settings', onclick: settingsSheet }, icon('settings', 18)),
      h('button', { class: 'icon-btn', title: 'New chat', onclick: newChat }, icon('plus', 20))),
    ctxAyahs ? h('div', { class: 'ctx-chip' }, icon('book', 14), `Talking about ${meta.surahs[+m[1] - 1].en} ${ctxAyahs[0].ref}${ctxAyahs.length > 1 ? '–' + ctxAyahs[ctxAyahs.length - 1].ref.split(':')[1] : ''}`) : null,
    list,
    h('p', { class: 'ask-note' }, 'AI can make mistakes. Verify hadith, and ask a trusted scholar for personal rulings.'),
    h('div', { class: 'chat-bar' }, micBtn, input, sendBtn)));
  paint();

  if (ctxAyahs) {
    const r = ctxAyahs.length > 1 ? `${ctxAyahs[0].ref}–${ctxAyahs[ctxAyahs.length - 1].ref.split(':')[1]}` : ctxAyahs[0].ref;
    newChat();
    send(`Explain ${meta.surahs[+m[1] - 1].en} ${r} simply: meaning, context and a lesson I can act on today.`);
  }
  return () => { offSpeech(); ctrl?.abort(); if (voiceOn) native.stopSpeech(); };
}
