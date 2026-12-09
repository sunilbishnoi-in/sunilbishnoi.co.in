// All times shown to people are in IST (Asia/Kolkata) as dd-mm-yyyy hh:mm:ss. D1 stores UTC "YYYY-MM-DD HH:MM:SS".
const FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

export function istDateTime(utc) {
  if (!utc) return '';
  const d = new Date(String(utc).replace(' ', 'T') + (String(utc).endsWith('Z') ? '' : 'Z'));
  if (Number.isNaN(d.getTime())) return String(utc);
  const p = Object.fromEntries(FMT.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}:${p.second}`;
}
// "YYYY-MM-DD" (a calendar date, no time) → "DD-MM-YYYY"
export const ddmmyyyy = (date) => (date ? String(date).slice(0, 10).split('-').reverse().join('-') : '');

// Today's date in India (yyyy-mm-dd), used to bucket analytics by IST day.
export const istDay = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
