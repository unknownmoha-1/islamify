// Adhkar from Hisn al-Muslim (Fortress of the Muslim). Qur'anic items are rendered from the bundled mushaf text.
// Item: { ar | q:[surah, fromAyah, toAyah] | surah, n: repetitions, title?, en, ref, virtue?, link? }

const LA_ILAHA = 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ';

const QULS = (n, virtue) => [
  { surah: 112, n, title: 'Surah Al-Ikhlas', en: 'Say: He is Allah, the One...', ref: 'Abu Dawud, At-Tirmidhi', virtue },
  { surah: 113, n, title: 'Surah Al-Falaq', en: 'Say: I seek refuge in the Lord of daybreak...', ref: 'Abu Dawud, At-Tirmidhi' },
  { surah: 114, n, title: 'Surah An-Nas', en: 'Say: I seek refuge in the Lord of mankind...', ref: 'Abu Dawud, At-Tirmidhi' },
];

function morningEvening(m) {
  const list = [
    { q: [2, 255, 255], n: 1, title: 'Ayat al-Kursi', en: 'Allah — there is no deity except Him, the Ever-Living, the Sustainer of all existence...', ref: 'Al-Hakim, An-Nasa\'i', virtue: `Whoever recites it in the ${m ? 'morning' : 'evening'} is protected from the jinn until the ${m ? 'evening' : 'morning'}.` },
    ...QULS(3, 'Recited three times morning and evening, they will suffice you against everything.'),
    {
      ar: m
        ? 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، ' + LA_ILAHA + '، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ'
        : 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، ' + LA_ILAHA + '، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ',
      n: 1,
      en: `We have entered the ${m ? 'morning' : 'evening'} and the dominion belongs to Allah, and all praise is for Allah. None has the right to be worshipped but Allah alone, without partner; His is the dominion and His is the praise, and He is over all things capable. My Lord, I ask You for the good of this ${m ? 'day' : 'night'} and the good after it, and I seek refuge in You from the evil of this ${m ? 'day' : 'night'} and the evil after it. My Lord, I seek refuge in You from laziness and the misery of old age. My Lord, I seek refuge in You from punishment in the Fire and punishment in the grave.`,
      ref: 'Muslim',
    },
    {
      ar: m
        ? 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ'
        : 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
      n: 1,
      en: m
        ? 'O Allah, by You we enter the morning and by You we enter the evening, by You we live and by You we die, and to You is the resurrection.'
        : 'O Allah, by You we enter the evening and by You we enter the morning, by You we live and by You we die, and to You is the final return.',
      ref: 'At-Tirmidhi',
    },
    {
      title: 'Sayyid al-Istighfar',
      ar: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَىٰ عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ لَكَ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
      n: 1,
      en: 'O Allah, You are my Lord; none has the right to be worshipped but You. You created me and I am Your servant, and I keep Your covenant and promise as much as I can. I seek refuge in You from the evil of what I have done. I acknowledge Your favour upon me and I acknowledge my sin, so forgive me, for none forgives sins but You.',
      ref: 'Al-Bukhari',
      virtue: `Whoever says it in the ${m ? 'day' : 'night'} with firm faith and dies before the ${m ? 'evening' : 'morning'} will be among the people of Paradise.`,
    },
    {
      ar: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَٰهَ إِلَّا أَنْتَ',
      n: 3,
      en: 'O Allah, grant me well-being in my body. O Allah, grant me well-being in my hearing. O Allah, grant me well-being in my sight. None has the right to be worshipped but You. O Allah, I seek refuge in You from disbelief and poverty, and I seek refuge in You from the punishment of the grave. None has the right to be worshipped but You.',
      ref: 'Abu Dawud',
    },
    {
      ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي، وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ، وَمِنْ خَلْفِي، وَعَنْ يَمِينِي، وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي',
      n: 1,
      en: 'O Allah, I ask You for pardon and well-being in this world and the Hereafter. O Allah, I ask You for pardon and well-being in my religion, my worldly life, my family and my wealth. O Allah, conceal my faults and calm my fears. O Allah, guard me from in front of me and behind me, from my right and my left, and from above me; and I seek refuge in Your greatness from being taken unaware from beneath me.',
      ref: 'Abu Dawud, Ibn Majah',
    },
    {
      ar: 'اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَىٰ نَفْسِي سُوءًا، أَوْ أَجُرَّهُ إِلَىٰ مُسْلِمٍ',
      n: 1,
      en: 'O Allah, Knower of the unseen and the seen, Creator of the heavens and the earth, Lord and Sovereign of all things: I bear witness that none has the right to be worshipped but You. I seek refuge in You from the evil of my own soul, from the evil of Shaytan and his call to shirk, and from bringing evil upon myself or driving it to any Muslim.',
      ref: 'Abu Dawud, At-Tirmidhi',
    },
    {
      ar: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ',
      n: 3,
      en: 'In the name of Allah, with whose name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, the All-Knowing.',
      ref: 'Abu Dawud, At-Tirmidhi',
      virtue: 'Whoever says it three times will not be struck by any sudden affliction.',
    },
    {
      ar: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
      n: 3,
      en: 'I am pleased with Allah as my Lord, with Islam as my religion and with Muhammad ﷺ as my Prophet.',
      ref: 'Abu Dawud, Ahmad',
      virtue: 'Allah has promised to please whoever says it on the Day of Resurrection.',
    },
    {
      ar: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَىٰ نَفْسِي طَرْفَةَ عَيْنٍ',
      n: 1,
      en: 'O Ever-Living, O Sustainer of all, by Your mercy I seek help: set right all of my affairs and do not leave me to myself even for the blink of an eye.',
      ref: 'Al-Hakim, An-Nasa\'i',
    },
    {
      ar: (m ? 'أَصْبَحْنَا' : 'أَمْسَيْنَا') + ' عَلَىٰ فِطْرَةِ الْإِسْلَامِ، وَعَلَىٰ كَلِمَةِ الْإِخْلَاصِ، وَعَلَىٰ دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَىٰ مِلَّةِ أَبِينَا إِبْرَاهِيمَ، حَنِيفًا مُسْلِمًا، وَمَا كَانَ مِنَ الْمُشْرِكِينَ',
      n: 1,
      en: `We have entered the ${m ? 'morning' : 'evening'} upon the natural religion of Islam, the word of sincerity, the religion of our Prophet Muhammad ﷺ and the way of our father Ibrahim, upright and a Muslim, and he was not of those who associate partners with Allah.`,
      ref: 'Ahmad',
    },
    m
      ? { ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ', n: 3, en: 'Glory be to Allah and praise Him — by the number of His creation, by His pleasure, by the weight of His Throne and by the ink of His words.', ref: 'Muslim' }
      : { ar: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ', n: 3, en: 'I seek refuge in the perfect words of Allah from the evil of what He has created.', ref: 'Muslim' },
    {
      ar: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ، وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
      n: 7,
      en: 'Allah is sufficient for me; there is no deity except Him. In Him I put my trust, and He is the Lord of the Mighty Throne.',
      ref: 'Abu Dawud',
    },
    { ar: LA_ILAHA, n: 10, en: 'None has the right to be worshipped but Allah alone, without partner. His is the dominion and His is the praise, and He is over all things capable.', ref: 'An-Nasa\'i; 100 times daily in Al-Bukhari & Muslim' },
    {
      ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
      n: 100,
      en: 'Glory be to Allah and praise Him.',
      ref: 'Muslim',
      virtue: 'No one will bring anything better on the Day of Resurrection, except someone who said the same or more.',
    },
  ];
  if (m) {
    list.push({ ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا', n: 1, en: 'O Allah, I ask You for beneficial knowledge, good provision and accepted deeds.', ref: 'Ibn Majah' });
    list.push({ ar: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', n: 100, en: 'I seek Allah\'s forgiveness and turn to Him in repentance.', ref: 'Al-Bukhari & Muslim' });
  }
  list.push({ ar: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَىٰ نَبِيِّنَا مُحَمَّدٍ', n: 10, en: 'O Allah, send prayers and peace upon our Prophet Muhammad.', ref: 'At-Tabarani', virtue: 'Whoever sends salawat ten times morning and evening will receive his intercession.' });
  return list;
}

export const CATEGORIES = [
  { id: 'morning', title: 'Morning', ar: 'أذكار الصباح', icon: 'sunrise', tint: 'gold', habit: 'morning', when: 'After Fajr, before or after sunrise' },
  { id: 'evening', title: 'Evening', ar: 'أذكار المساء', icon: 'moon', tint: 'violet', habit: 'evening', when: 'After Asr, until night' },
  { id: 'salah', title: 'After Salah', ar: 'أذكار بعد الصلاة', icon: 'mosque', tint: 'green', when: 'After every obligatory prayer' },
  { id: 'sleep', title: 'Before Sleep', ar: 'أذكار النوم', icon: 'star', tint: 'blue', habit: 'sleep', when: 'In bed, before sleeping' },
  { id: 'waking', title: 'Waking Up', ar: 'أذكار الاستيقاظ', icon: 'sun', tint: 'orange', when: 'As soon as you wake' },
  { id: 'daily', title: 'Daily Duas', ar: 'أدعية يومية', icon: 'heart', tint: 'rose', when: 'Home, masjid, food, travel, worry' },
];

export const ADHKAR = {
  morning: morningEvening(true),
  evening: morningEvening(false),
  salah: [
    { ar: 'أَسْتَغْفِرُ اللَّهَ', n: 3, en: 'I seek Allah\'s forgiveness.', ref: 'Muslim' },
    { ar: 'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ', n: 1, en: 'O Allah, You are Peace and from You comes peace. Blessed are You, O Possessor of majesty and honour.', ref: 'Muslim' },
    { ar: LA_ILAHA + '، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ', n: 1, en: 'None has the right to be worshipped but Allah alone, without partner; His is the dominion and the praise, and He is over all things capable. O Allah, none can withhold what You give, none can give what You withhold, and no wealth can benefit its owner against You.', ref: 'Al-Bukhari & Muslim' },
    { ar: 'سُبْحَانَ اللَّهِ', n: 33, en: 'Glory be to Allah.', ref: 'Muslim' },
    { ar: 'الْحَمْدُ لِلَّهِ', n: 33, en: 'All praise is for Allah.', ref: 'Muslim' },
    { ar: 'اللَّهُ أَكْبَرُ', n: 33, en: 'Allah is the Greatest.', ref: 'Muslim' },
    { ar: LA_ILAHA, n: 1, en: 'None has the right to be worshipped but Allah alone, without partner. His is the dominion and the praise, and He is over all things capable.', ref: 'Muslim', virtue: 'Completes the hundred: sins are forgiven even if they are like the foam of the sea.' },
    { q: [2, 255, 255], n: 1, title: 'Ayat al-Kursi', en: 'Allah — there is no deity except Him...', ref: 'An-Nasa\'i', virtue: 'Nothing stands between the one who recites it after every prayer and Paradise except death.' },
    ...QULS(1, 'Recite each once after every prayer, and three times after Fajr and Maghrib.'),
    { ar: 'اللَّهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ', n: 1, en: 'O Allah, help me to remember You, to thank You and to worship You well.', ref: 'Abu Dawud, An-Nasa\'i' },
  ],
  sleep: [
    ...QULS(3, 'Cup your hands, blow into them, recite, then wipe over as much of your body as you can — three times.').map((x) => ({ ...x, ref: 'Al-Bukhari' })),
    { q: [2, 255, 255], n: 1, title: 'Ayat al-Kursi', en: 'Allah — there is no deity except Him...', ref: 'Al-Bukhari', virtue: 'A guardian from Allah will stay with you and no devil will come near you until morning.' },
    { q: [2, 285, 286], n: 1, title: 'Last two verses of Al-Baqarah', en: 'The Messenger has believed in what was revealed to him from his Lord...', ref: 'Al-Bukhari & Muslim', virtue: 'Whoever recites them at night, they will suffice him.' },
    { ar: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', n: 1, en: 'In Your name, O Allah, I die and I live.', ref: 'Al-Bukhari' },
    { ar: 'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ', n: 3, en: 'O Allah, protect me from Your punishment on the Day You resurrect Your servants.', ref: 'Abu Dawud' },
    { ar: 'سُبْحَانَ اللَّهِ', n: 33, en: 'Glory be to Allah.', ref: 'Al-Bukhari & Muslim' },
    { ar: 'الْحَمْدُ لِلَّهِ', n: 33, en: 'All praise is for Allah.', ref: 'Al-Bukhari & Muslim' },
    { ar: 'اللَّهُ أَكْبَرُ', n: 34, en: 'Allah is the Greatest.', ref: 'Al-Bukhari & Muslim', virtue: 'Better for you than a servant.' },
    { link: '#/quran/67', title: 'Surah Al-Mulk', n: 1, en: 'Recite Surah Al-Mulk before sleeping.', ref: 'At-Tirmidhi', virtue: 'A surah of thirty verses that intercedes for its companion until he is forgiven.' },
    { ar: 'اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَوَجَّهْتُ وَجْهِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ', n: 1, en: 'O Allah, I submit myself to You, entrust my affairs to You, turn my face to You and rely completely on You, out of hope and fear of You. There is no refuge and no escape from You except to You. I believe in Your Book which You revealed and in Your Prophet whom You sent.', ref: 'Al-Bukhari & Muslim', virtue: 'Make it the last thing you say, lying on your right side. If you die that night, you die upon the fitrah.' },
  ],
  waking: [
    { ar: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ', n: 1, en: 'All praise is for Allah who gave us life after causing us to die, and to Him is the resurrection.', ref: 'Al-Bukhari' },
    { title: 'If you wake during the night', ar: LA_ILAHA + '، سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ، رَبِّ اغْفِرْ لِي', n: 1, en: 'None has the right to be worshipped but Allah alone... Glory be to Allah, all praise is for Allah, none has the right to be worshipped but Allah, Allah is the Greatest, and there is no power nor might except with Allah, the Most High, the Most Great. My Lord, forgive me.', ref: 'Al-Bukhari', virtue: 'Whoever says it and then asks forgiveness is forgiven; if he makes wudu and prays, his prayer is accepted.' },
  ],
  daily: [
    { title: 'Leaving home', ar: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', n: 1, en: 'In the name of Allah, I place my trust in Allah, and there is no might nor power except with Allah.', ref: 'Abu Dawud, At-Tirmidhi', virtue: 'It is said to him: you are guided, defended and protected.' },
    { title: 'Entering the masjid', ar: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ', n: 1, en: 'O Allah, open for me the gates of Your mercy.', ref: 'Muslim' },
    { title: 'Leaving the masjid', ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ', n: 1, en: 'O Allah, I ask You of Your bounty.', ref: 'Muslim' },
    { title: 'Before eating', ar: 'بِسْمِ اللَّهِ', n: 1, en: 'In the name of Allah. (If you forget at the start: بِسْمِ اللَّهِ أَوَّلَهُ وَآخِرَهُ — in the name of Allah at its beginning and its end.)', ref: 'Abu Dawud, At-Tirmidhi' },
    { title: 'After eating', ar: 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَٰذَا، وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ', n: 1, en: 'All praise is for Allah who fed me this and provided it for me without any might or power on my part.', ref: 'Abu Dawud, At-Tirmidhi', virtue: 'His past sins are forgiven.' },
    { title: 'Entering the toilet', ar: 'بِسْمِ اللَّهِ، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْخُبُثِ وَالْخَبَائِثِ', n: 1, en: 'In the name of Allah. O Allah, I seek refuge in You from all evil and evil-doers.', ref: 'Al-Bukhari & Muslim' },
    { title: 'Leaving the toilet', ar: 'غُفْرَانَكَ', n: 1, en: 'I ask You for forgiveness.', ref: 'Abu Dawud, At-Tirmidhi' },
    { title: 'After wudu', ar: 'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ', n: 1, en: 'I bear witness that none has the right to be worshipped but Allah alone, without partner, and I bear witness that Muhammad is His servant and Messenger.', ref: 'Muslim', virtue: 'The eight gates of Paradise are opened for him; he may enter by whichever he wishes.' },
    { title: 'Travelling', q: [43, 13, 14], n: 1, en: 'Glory be to Him who has subjected this to us, and we could not have done it ourselves. And indeed, to our Lord we will surely return.', ref: 'Muslim (said after takbir three times)' },
    { title: 'Worry and grief', ar: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ', n: 1, en: 'O Allah, I seek refuge in You from worry and grief, from incapacity and laziness, from miserliness and cowardice, from the burden of debt and from being overpowered by men.', ref: 'Al-Bukhari' },
    { title: 'In distress (du\'a of Yunus)', q: [21, 87, 87], n: 1, en: '...There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers.', ref: 'At-Tirmidhi', virtue: 'No Muslim calls upon Allah with it for anything except that Allah answers him.' },
    { title: 'Good of both worlds', q: [2, 201, 201], n: 1, en: 'Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.', ref: 'Al-Bukhari & Muslim (the Prophet\'s most frequent du\'a)' },
  ],
};
