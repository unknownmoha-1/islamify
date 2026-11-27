// Daily reminders (meanings of well-known authentic narrations and verses).
export const REMINDERS = [
  { t: 'The most beloved deeds to Allah are those done consistently, even if they are small.', s: 'Al-Bukhari & Muslim' },
  { t: 'The first matter the servant will be brought to account for on the Day of Judgement is the prayer.', s: 'At-Tirmidhi, An-Nasa\'i' },
  { t: 'The best of you are those who learn the Qur\'an and teach it.', s: 'Al-Bukhari' },
  { t: 'Read the Qur\'an, for it will come on the Day of Resurrection as an intercessor for its companions.', s: 'Muslim' },
  { t: 'Whoever reads a letter from the Book of Allah receives a good deed, and a good deed is multiplied ten times.', s: 'At-Tirmidhi' },
  { t: 'It will be said to the companion of the Qur\'an: recite and rise, for your rank is at the last verse you recite.', s: 'Abu Dawud, At-Tirmidhi' },
  { t: 'The one who recites the Qur\'an while struggling with it, finding it difficult, has two rewards.', s: 'Al-Bukhari & Muslim' },
  { t: 'Prayer in congregation is twenty-seven times better than praying alone.', s: 'Al-Bukhari & Muslim' },
  { t: 'Whoever prays Fajr is under the protection of Allah.', s: 'Muslim' },
  { t: 'Whoever prays the two cool prayers (Fajr and Asr) will enter Paradise.', s: 'Al-Bukhari & Muslim' },
  { t: 'If there were a river at your door and you bathed in it five times a day, would any dirt remain? That is the example of the five prayers.', s: 'Al-Bukhari & Muslim' },
  { t: 'Remember Me; I will remember you. And be grateful to Me and do not deny Me.', s: 'Qur\'an 2:152' },
  { t: 'Verily, in the remembrance of Allah do hearts find rest.', s: 'Qur\'an 13:28' },
  { t: 'Seek help through patience and prayer.', s: 'Qur\'an 2:45' },
  { t: 'Indeed, prayer prohibits immorality and wrongdoing.', s: 'Qur\'an 29:45' },
  { t: 'And We have certainly made the Qur\'an easy to remember, so is there anyone who will be mindful?', s: 'Qur\'an 54:17' },
  { t: 'Allah does not burden a soul beyond what it can bear.', s: 'Qur\'an 2:286' },
  { t: 'Two words are light on the tongue, heavy on the Scale and beloved to the Most Merciful: SubhanAllahi wa bihamdihi, SubhanAllahil-\'Adheem.', s: 'Al-Bukhari & Muslim' },
  { t: 'Keep your tongue moist with the remembrance of Allah.', s: 'At-Tirmidhi' },
  { t: 'The closest a servant is to his Lord is while in prostration, so make plenty of du\'a.', s: 'Muslim' },
  { t: 'Every son of Adam sins, and the best of those who sin are those who repent.', s: 'At-Tirmidhi' },
  { t: 'Deeds are presented on Mondays and Thursdays, and I love that my deeds are presented while I am fasting.', s: 'At-Tirmidhi' },
  { t: 'Take advantage of five before five: your youth before old age, health before sickness, wealth before poverty, free time before busyness, and life before death.', s: 'Al-Hakim' },
  { t: 'Whoever takes a path in search of knowledge, Allah makes easy for him a path to Paradise.', s: 'Muslim' },
  { t: 'So remember Allah standing, sitting and lying on your sides.', s: 'Qur\'an 4:103' },
  { t: 'Indeed, with hardship comes ease.', s: 'Qur\'an 94:6' },
  { t: 'Whoever reads Surah Al-Kahf on Friday, a light will shine for him between the two Fridays.', s: 'Al-Hakim, Al-Bayhaqi' },
  { t: 'Among the best of your days is Friday, so send abundant salawat upon me on it.', s: 'Abu Dawud' },
];

export function reminderFor(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  const day = Math.floor((date - start) / 86400000);
  if (date.getDay() === 5) return REMINDERS.find((r) => r.t.includes('Al-Kahf on Friday'));
  return REMINDERS[day % REMINDERS.length];
}

export const PRAYER_AR = ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
export const PRAYER_EN = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
