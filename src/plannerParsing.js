function asValidDate(year, month, day) {
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function nextOccurrence(month, day) {
  let year = new Date().getFullYear();
  let date = asValidDate(year, month, day);
  if (!date) return '';
  if (date < todayString()) date = asValidDate(++year, month, day);
  return date;
}

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function parseDate(line) {
  const iso = line.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) return asValidDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
  if (local) return asValidDate(Number(local[3]), Number(local[2]), Number(local[1]));
  const shortDate = line.match(/\b(\d{1,2})[-/.](\d{1,2})\b/);
  if (shortDate) return nextOccurrence(Number(shortDate[2]), Number(shortDate[1]));
  const named = line.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:,?\s+(20\d{2}))?\b/i);
  if (named) {
    const month = new Date(`${named[1]} 1, 2000`).getMonth() + 1;
    if (named[3]) return asValidDate(Number(named[3]), month, Number(named[2]));
    return nextOccurrence(month, Number(named[2]));
  }
  const weekday = line.match(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i);
  if (weekday) {
    const weekdayIndex = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(`${weekday[1][0].toUpperCase()}${weekday[1].slice(1).toLowerCase()}`);
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + ((weekdayIndex - date.getDay() + 7) % 7));
    return asValidDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }
  return '';
}

export function parseEvents(text) {
  return text.split(/\r?\n/).map(line => {
    const date = parseDate(line);
    if (!date) return null;
    const time = line.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/)?.[0] || '';
    const title = line.replace(/\b(?:20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}(?:[-/.]20\d{2})?)\b/, '').replace(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:,?\s+20\d{2})?\b/i, '').replace(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i, '').replace(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/, '').replace(/\s+/g, ' ').replace(/[|,–—-]+/g, ' ').trim();
    return title ? { id: crypto.randomUUID(), title, date, time, remindDaily: true } : null;
  }).filter(Boolean);
}

export function parseMarks(text) {
  const rows = [];
  const sharedMaximum = Number(text.match(/\b(?:max(?:imum)?(?:\s+marks?)?|out\s+of)\D{0,8}(\d+(?:\.\d+)?)/i)?.[1]) || 0;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(?:max(?:imum)?(?:\s+marks?)?|out\s+of)\b/i.test(line)) continue;
    const match = line.match(/^\s*(.+?)\s+(\d+(?:\.\d+)?)\s*(?:\/|\s)\s*(\d+(?:\.\d+)?)\s*$/);
    const single = !match && sharedMaximum ? line.match(/^\s*([A-Za-z][\w &'-]*?)\s+(\d+(?:\.\d+)?)\s*$/) : null;
    if (!match && !single) continue;
    const name = (match?.[1] || single?.[1]).replace(/[|:]+$/, '').trim();
    const obtained = Number(match?.[2] || single?.[2]);
    const maximum = Number(match?.[3] || sharedMaximum);
    if (name && maximum > 0 && obtained >= 0 && obtained <= maximum) rows.push({ name, obtained, maximum });
  }
  if (!rows.length) return null;
  const maxima = new Set(rows.map(row => row.maximum));
  if (maxima.size > 1) return { error: 'mixed-maxima' };
  return { rows: rows.map(({ name, obtained }) => ({ name, obtained })), maximum: rows[0].maximum };
}
