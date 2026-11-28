import { h, icon, toast, haptic, header, sheet, ring, celebrate, segmented } from '../ui.js';
import { native } from '../bridge.js';
import { todayKey, profile, setProfile, bus } from '../store.js';
import { loadMeta, loadText, gOf, saOf, arNum, RECITERS, lastRead, setLastRead, bookmarks, toggleBookmark, readToday, markRead, juzOf, downloadSurah, deleteSurahAudio, offlineSurahs } from '../quran-data.js';
import { ai } from '../ai.js';

export const transMode = (p) => p.trans || (p.translation === false ? 'none' : 'en');

/** Word-by-word meanings (quran.com API, cached). */
export async function wordByWord(s, a) {
  const key = `wbw:${s}:${a}`;
  const hit = sessionStorage.getItem(key);
  if (hit) return JSON.parse(hit);
  const r = await fetch(`https://api.quran.com/api/v4/verses/by_key/${s}:${a}?words=true&word_fields=text_uthmani&language=en`);
  if (!r.ok) throw new Error('offline');
  const d = await r.json();
  const words = d.verse.words.filter((w) => w.char_type_name === 'word').map((w) => ({ ar: w.text_uthmani, en: w.translation?.text || '', tr: w.transliteration?.text || '', audio: w.audio_url ? 'https://audio.qurancdn.com/' + w.audio_url : null }));
  sessionStorage.setItem(key, JSON.stringify(words));
  return words;
}

export function wbwSheet(s, a, title) {
  const box = h('div', { class: 'wbw' }, h('p', { class: 'muted center' }, 'Loading…'));
  sheet(() => box, { title: title || `Word by word · ${s}:${a}` });
  wordByWord(s, a).then((ws) => {
    const au = new Audio();
    box.replaceChildren(h('div', { class: 'wbw-grid', dir: 'rtl' }, ws.map((w) => h('button', { class: 'wbw-w', onclick: () => { if (w.audio) { au.src = w.audio; au.play().catch(() => {}); } } },
      h('span', { class: 'arabic wbw-ar' }, w.ar), h('small', { class: 'wbw-tr' }, w.tr), h('small', { class: 'wbw-en' }, w.en)))),
    h('p', { class: 'hint' }, 'Tap a word to hear it. Meanings: quran.com'));
  }).catch(() => box.replaceChildren(h('p', { class: 'muted center' }, 'Word-by-word needs an internet connection.')));
}
import { player } from '../audio.js';
import { getH, todaySession, stats as hifzStats } from '../hifz-core.js';

export default async function quranHome(root) {
  const meta = await loadMeta();
  const p = profile();
  const lr = lastRead();
  const read = readToday().length;
  const goal = p.quranGoal || 10;
  const H = getH();
  const hs = H.plan ? todaySession(H) : null;
  const st = hifzStats(H);

  const list = h('div', { class: 'surah-list' });
  const search = h('input', { class: 'input search', placeholder: 'Search surah — name or number', type: 'search' });
  function fill(q = '') {
    q = q.trim().toLowerCase();
    const items = meta.surahs.filter((s) => !q || String(s.n) === q || s.en.toLowerCase().includes(q) || s.tr.toLowerCase().includes(q) || s.ar.includes(q));
    list.replaceChildren(...items.map((s) => h('a', { class: 'surah', href: `#/quran/${s.n}` },
      h('span', { class: 'snum' }, h('i', null, s.n)),
      h('span', { class: 'sname' }, h('b', null, s.en), h('small', null, `${s.tr} · ${s.ayahs} ayahs · ${s.type === 'Meccan' ? 'Makki' : 'Madani'}`)),
      h('span', { class: 'sar arabic' }, s.ar.replace('سُورَةُ ', '')))));
  }
  search.oninput = () => fill(search.value);
  fill();

  const lrSurah = lr ? meta.surahs[lr.s - 1] : null;
  const bms = bookmarks().slice(0, 6);

  root.append(h('div', { class: 'page' },
    header('Qur\'an', { back: false }),
    h('div', { class: 'duo' },
      h('a', { class: 'tile tile-read', href: lr ? `#/quran/${lr.s}/${lr.a}` : '#/quran/1' },
        icon('book', 22), h('small', null, lr ? 'Continue reading' : 'Start reading'),
        h('b', null, lrSurah ? lrSurah.en : 'Al-Fatiha'), h('span', null, lr ? `Ayah ${lr.a}` : 'The Opening')),
      h('a', { class: 'tile tile-hifz', href: H.plan ? '#/hifz' : '#/hifz/setup' },
        icon('brain', 22), h('small', null, 'Memorize'),
        h('b', null, H.plan ? `${st.memorized} ayahs` : 'Start hifz'),
        h('span', null, H.plan ? `${hs.newItems.length} new · ${hs.reviews.length} review today` : 'With recitation checking'))),
    h('a', { class: 'card mem-hifz', href: '#/memorize' }, h('div', { class: 'cat-ic' }, icon('beads', 20)), h('div', { class: 'grow' }, h('b', null, 'Memorize adhkar & hadith'), h('small', { class: 'muted' }, 'Same voice checking, with spaced review')), icon('right', 18, 'chev')),
    h('section', { class: 'card goal' },
      h('div', { class: 'ring-wrap em' }, ring(Math.min(1, read / goal), 52, 5), h('b', null, Math.min(read, goal))),
      h('div', { class: 'grow' }, h('b', null, 'Daily reading goal'), h('small', { class: 'muted' }, read >= goal ? `Goal reached — ${read} ayahs read today` : `${read} of ${goal} ayahs today`)),
      h('button', {
        class: 'btn ghost sm', onclick: () => sheet((close) => h('div', { class: 'sheet-list' }, [5, 10, 20, 50, 100, 300].map((n) => h('button', { class: 'sheet-item', onclick: () => { setProfile({ quranGoal: n }); close(); bus.emit('rerender'); } }, `${n} ayahs a day`))), { title: 'Daily goal' }),
      }, 'Change')),
    bms.length ? h('section', { class: 'card' }, h('h2', null, 'Bookmarks'), h('div', { class: 'chips' }, bms.map((b) => h('a', { class: 'chip', href: `#/quran/${b.s}/${b.a}` }, icon('bookmark', 14), `${meta.surahs[b.s - 1].en} ${b.a}`)))) : null,
    search,
    list,
  ));
}

export async function reader(root, sParam, aParam) {
  const s = Math.max(1, Math.min(114, Number(sParam) || 1));
  const startA = Number(aParam) || 0;
  const meta = await loadMeta();
  const p = profile();
  const tm = transMode(p);
  const [uth, en, ha] = await Promise.all([loadText('quran-uthmani'), tm === 'en' || tm === 'both' ? loadText('en-sahih') : null, tm === 'ha' || tm === 'both' ? loadText('ha-gumi') : null]);
  const sm = meta.surahs[s - 1];
  const goal = p.quranGoal || 10;
  let readCount = readToday().length;

  const progressTxt = h('small', null);
  const updateProgress = () => { progressTxt.textContent = readCount >= goal ? `Goal reached · ${readCount} today` : `${readCount}/${goal} ayahs today`; };
  updateProgress();

  const ayahEls = [];
  const body = h('div', { class: 'reader', style: { '--qscale': p.fontScale || 1 } });
  if (s !== 1 && s !== 9) body.append(h('div', { class: 'basmala arabic' }, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'));
  uth[s - 1].forEach((text, i) => {
    const a = i + 1, g = gOf(s, a);
    const el = h('div', { class: 'ayah', id: 'a' + a, dataset: { a, g } },
      h('div', { class: 'ayah-ar arabic', dir: 'rtl' }, text, h('span', { class: 'aend' }, '۝' + arNum(a))),
      en ? h('div', { class: 'ayah-en' }, h('b', null, a + '. '), en[s - 1][i]) : null,
      ha ? h('div', { class: 'ayah-en ha' }, en ? null : h('b', null, a + '. '), ha[s - 1][i]) : null);
    el.onclick = () => ayahSheet(a);
    ayahEls.push(el);
    body.append(el);
  });

  // ---- Player bar ----
  const playBtn = h('button', { class: 'pb-play' }, icon('play', 22));
  const pbInfo = h('div', { class: 'pb-info' }, h('b', null, RECITERS.find((r) => r.id === p.reciter)?.name || 'Mishary Alafasy'), h('small', null, 'Tap play to listen'));
  let repeatMode = 0; // 0 off, 1 ayah x3, 2 loop surah
  const repBtn = h('button', { class: 'icon-btn' }, icon('repeat', 20));
  const bar = h('div', { class: 'player-bar' }, h('button', { class: 'icon-btn', onclick: () => player.prev() }, icon('skipB', 18)), playBtn, h('button', { class: 'icon-btn', onclick: () => player.next() }, icon('skipF', 18)), pbInfo, repBtn);

  function playFrom(a) {
    const gs = [];
    if (a === 1 && s !== 1 && s !== 9) gs.push(1); // basmala (Al-Fatiha 1:1)
    for (let x = a; x <= sm.ayahs; x++) gs.push(gOf(s, x));
    player.play(gs, {
      reciter: p.reciter, repeat: repeatMode === 1 ? 3 : 1, loop: repeatMode === 2, noRepeat: s !== 1 ? [1] : [],
      onAyah: (g) => {
        ayahEls.forEach((e) => e.classList.remove('playing'));
        if (g === 1 && s !== 1) return;
        const { a: aa } = saOf(g);
        const el = ayahEls[aa - 1];
        el?.classList.add('playing');
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      },
      onError: () => toast('Audio needs an internet connection'),
    });
    native.keepAwake(true);
  }
  playBtn.onclick = () => {
    haptic(10);
    if (player.playing) player.pause();
    else if (player.active) player.resume();
    else {
      const visible = ayahEls.find((e) => e.getBoundingClientRect().top > 60);
      playFrom(visible ? Number(visible.dataset.a) : 1);
    }
  };
  repBtn.onclick = () => {
    repeatMode = (repeatMode + 1) % 3;
    repBtn.classList.toggle('on', repeatMode > 0);
    player.setRepeat(repeatMode === 1 ? 3 : 1);
    toast(['Repeat off', 'Repeat each ayah 3×', 'Loop the surah'][repeatMode]);
  };
  const offAudio = bus.on('audio', () => {
    playBtn.replaceChildren(icon(player.playing ? 'pause' : 'play', 22));
    const g = player.current;
    if (g) { const { s: ss, a } = saOf(g); pbInfo.lastChild.textContent = ss === s ? `${sm.en} · Ayah ${a}` : 'Basmala'; }
  });

  function ayahSheet(a) {
    const g = gOf(s, a);
    const isBm = bookmarks().some((b) => b.s === s && b.a === a);
    sheet((close) => h('div', { class: 'sheet-list' },
      h('div', { class: 'sheet-ayah arabic', dir: 'rtl' }, uth[s - 1][a - 1]),
      h('button', { class: 'sheet-item', onclick: () => { close(); playFrom(a); } }, h('span', { class: 'si-ic' }, icon('play', 18)), 'Play from here'),
      h('button', { class: 'sheet-item', onclick: () => { close(); player.play([g], { reciter: p.reciter, repeat: 5 }); } }, h('span', { class: 'si-ic' }, icon('repeat', 18)), 'Repeat this ayah 5×'),
      h('a', { class: 'sheet-item', href: `#/recite/${s}/${a}`, onclick: close }, h('span', { class: 'si-ic' }, icon('mic', 18)), 'Recite & check from here'),
      ai.enabled ? h('a', { class: 'sheet-item', href: `#/ask/ayah-${s}-${a}`, onclick: close }, h('span', { class: 'si-ic ai' }, icon('sparkle', 18)), 'Explain this ayah (AI)') : null,
      h('button', { class: 'sheet-item', onclick: () => { close(); setTimeout(() => wbwSheet(s, a), 280); } }, h('span', { class: 'si-ic' }, icon('search', 18)), 'Word-by-word meaning'),
      h('button', { class: 'sheet-item', onclick: () => { const on = toggleBookmark(s, a); toast(on ? 'Bookmarked' : 'Bookmark removed'); close(); } }, h('span', { class: 'si-ic' }, icon('bookmark', 18)), isBm ? 'Remove bookmark' : 'Bookmark'),
      h('button', { class: 'sheet-item', onclick: () => { native.share(`${uth[s - 1][a - 1]}\n\n${en ? en[s - 1][a - 1] + '\n' : ''}— Qur'an ${s}:${a}`); close(); } }, h('span', { class: 'si-ic' }, icon('share', 18)), 'Share')),
    { title: `${sm.en} · ${s}:${a}` });
  }

  function settingsSheet() {
    sheet((close) => h('div', { class: 'sheet-list' },
      h('div', { class: 'sheet-sub' }, 'Text size'),
      segmented([[0.85, 'Small'], [1, 'Normal'], [1.2, 'Large'], [1.45, 'Huge']], p.fontScale || 1, (v) => { setProfile({ fontScale: v }); body.style.setProperty('--qscale', v); }),
      h('div', { class: 'sheet-sub' }, 'Translation'),
      segmented([['en', 'English'], ['ha', 'Hausa'], ['both', 'Both'], ['none', 'Arabic']], tm, (v) => { setProfile({ trans: v, translation: v !== 'none' }); close(); bus.emit('rerender'); }),
      h('div', { class: 'sheet-sub' }, 'Offline audio'),
      offlineRow(close),
      h('div', { class: 'sheet-sub' }, 'Reciter'),
      RECITERS.map((r) => h('button', { class: 'sheet-item' + (r.id === (p.reciter || 'ar.alafasy') ? ' on' : ''), onclick: () => { setProfile({ reciter: r.id }); player.stop(); close(); bus.emit('rerender'); } }, h('span', { class: 'si-ic' }, icon('mic', 18)), r.name))),
    { title: 'Reading settings' });
  }

  function offlineRow(close) {
    const rec = p.reciter || 'ar.alafasy';
    const has = offlineSurahs()[rec + '|' + s];
    const btn = h('button', { class: 'sheet-item' }, h('span', { class: 'si-ic' }, icon(has ? 'check' : 'download', 18)), has ? `${sm.en} is saved offline — remove` : `Save ${sm.en} for offline (${RECITERS.find((r) => r.id === rec)?.name || ''})`);
    btn.onclick = async () => {
      if (has) { await deleteSurahAudio(rec, s); toast('Removed offline audio'); close(); return; }
      btn.disabled = true;
      try {
        await downloadSurah(rec, s, (d, t) => { btn.lastChild.textContent = `Downloading… ${d}/${t}`; });
        toast(`${sm.en} saved — plays without internet`); close();
      } catch (e) { toast('Download failed — check your connection'); btn.disabled = false; }
    };
    return btn;
  }

  // ---- Reading tracking (ayahs seen ≥1.2s) + last read ----
  const seenTimers = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const a = Number(e.target.dataset.a), g = Number(e.target.dataset.g);
      if (e.isIntersecting) {
        if (!seenTimers.has(g)) seenTimers.set(g, setTimeout(() => {
          const before = readCount;
          readCount = markRead(g);
          setLastRead(s, a);
          updateProgress();
          if (before < goal && readCount >= goal) { native.setDone(todayKey(), 'quran', true); celebrate('Daily Qur\'an goal reached! 🌙'); }
          if (s === 18 && a === sm.ayahs && new Date().getDay() === 5) { native.setDone(todayKey(), 'kahf', true); celebrate('Al-Kahf complete — a light until next Friday'); }
        }, 1200));
      } else {
        clearTimeout(seenTimers.get(g));
        seenTimers.delete(g);
      }
    }
  }, { threshold: 0.6 });
  ayahEls.forEach((e) => io.observe(e));

  root.append(h('div', { class: 'page reader-page' },
    header(sm.en, { sub: `${sm.tr} · Juz ${juzOf(s, 1)}`, right: h('button', { class: 'icon-btn', onclick: settingsSheet }, icon('settings', 20)) }),
    h('div', { class: 'surah-banner' },
      h('div', { class: 'arabic sb-ar' }, sm.ar),
      h('small', null, `${sm.type === 'Meccan' ? 'Makki' : 'Madani'} · ${sm.ayahs} ayahs`),
      h('div', { class: 'sb-actions' },
        h('a', { class: 'btn ghost sm', href: `#/recite/${s}/1` }, icon('mic', 16), 'Recite & check'),
        progressTxt)),
    body,
    h('div', { class: 'reader-nav' },
      s > 1 ? h('a', { class: 'btn ghost sm', href: `#/quran/${s - 1}` }, icon('left', 16), meta.surahs[s - 2].en) : h('span'),
      s < 114 ? h('a', { class: 'btn ghost sm', href: `#/quran/${s + 1}` }, meta.surahs[s].en, icon('right', 16)) : h('span')),
    bar));

  if (startA > 1) requestAnimationFrame(() => document.getElementById('a' + startA)?.scrollIntoView({ block: 'start' }));
  setLastRead(s, startA || 1);

  return () => { io.disconnect(); seenTimers.forEach(clearTimeout); offAudio(); player.stop(); native.keepAwake(false); };
}
