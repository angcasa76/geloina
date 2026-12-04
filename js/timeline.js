// Every prompt says what time span its answers come from.
// Forms: all-time | current | timeless | since YYYY | before YYYY | YYYY-YYYY | YYYY or YYYY
const RE = /^(all-time|current|timeless|since \d{4}|before \d{4}|(\d{4})-(\d{4})|\d{4} or \d{4})$/;

export function isValidWhen(w) {
  if (typeof w !== 'string') return false;
  const m = RE.exec(w);
  if (!m) return false;
  return !m[2] || +m[2] < +m[3];
}

export function whenLabel(w) {
  if (!isValidWhen(w) || w === 'timeless') return '';
  if (w === 'all-time') return 'All-time';
  if (w === 'current') return 'Current';
  const range = /^(\d{4})-(\d{4})$/.exec(w);
  if (range) return `${range[1]} to ${range[2]}`;
  return w[0].toUpperCase() + w.slice(1);
}
