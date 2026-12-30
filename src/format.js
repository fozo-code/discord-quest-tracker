/** Small text helpers. Arabic labels with Western digits, because quest data is English. */

const AR = {
  minute: 'دقيقة', minutes: 'دقايق', hour: 'ساعة', hours: 'ساعات', day: 'يوم', days: 'أيام',
  second: 'ثانية', seconds: 'ثواني', now: 'دلوقتي', left: 'باقي', ended: 'خلص',
};
const EN = {
  minute: 'min', minutes: 'min', hour: 'hour', hours: 'hours', day: 'day', days: 'days',
  second: 'sec', seconds: 'sec', now: 'now', left: 'left', ended: 'ended',
};

/** Arabic counts: 1 -> singular, 2 -> dual, 3-10 -> plural, 11+ -> singular accusative. */
function arCount(n, [one, two, few, many]) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

const AR_UNITS = {
  day: ['يوم', 'يومين', 'أيام', 'يوم'],
  hour: ['ساعة', 'ساعتين', 'ساعات', 'ساعة'],
  minute: ['دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'],
  second: ['ثانية', 'ثانيتين', 'ثواني', 'ثانية'],
};

export function fmtDuration(seconds, lang = 'ar') {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return null;
  const s = Math.max(0, Math.round(seconds));
  if (lang === 'en') {
    if (s < 60) return `${s} sec`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return m % 60 && h < 6 ? `${h} hr ${m % 60} min` : `${h} hour${h === 1 ? '' : 's'}`;
    const d = Math.floor(h / 24);
    return h % 24 && d < 4 ? `${d} day${d === 1 ? '' : 's'} ${h % 24} hr` : `${d} day${d === 1 ? '' : 's'}`;
  }
  if (s < 60) return arCount(s, AR_UNITS.second);
  const m = Math.round(s / 60);
  if (m < 60) return arCount(m, AR_UNITS.minute);
  const h = Math.floor(m / 60);
  if (h < 24) {
    if (m % 60 && h < 6) return `${arCount(h, AR_UNITS.hour)} و${arCount(m % 60, AR_UNITS.minute)}`;
    return arCount(h, AR_UNITS.hour);
  }
  const d = Math.floor(h / 24);
  if (h % 24 && d < 4) return `${arCount(d, AR_UNITS.day)} و${arCount(h % 24, AR_UNITS.hour)}`;
  return arCount(d, AR_UNITS.day);
}

export function fmtRemaining(seconds, lang = 'ar') {
  const L = lang === 'en' ? EN : AR;
  if (seconds === null || seconds === undefined) return null;
  if (seconds <= 0) return L.ended;
  if (seconds < 60) return lang === 'en' ? 'under a minute left' : 'أقل من دقيقة';
  return lang === 'en' ? `${fmtDuration(seconds, lang)} left` : `${L.left} ${fmtDuration(seconds, lang)}`;
}

/** "#4752C4" -> 4678340 */
export function hexToInt(hex, fallback = null) {
  if (typeof hex !== 'string') return fallback;
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return fallback;
  return Number.parseInt(m[1], 16);
}

export function unix(date) {
  const t = date instanceof Date ? date.getTime() : new Date(date).getTime();
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}
