import { h, fmt, fmtTime } from './dom.js';

export function renderBoard(list, rows, me = null) {
  list.replaceChildren();
  if (!rows.length) {
    list.append(h('li', { class: 'empty' }, 'No scores yet. Be the first.'));
    return;
  }
  for (const r of rows) {
    const isMe = me && r.nickname === me.nickname && r.points === me.points;
    list.append(h('li', { class: isMe ? 'me' : null },
      h('span', { class: 'nick' }, r.nickname),
      h('span', { class: 'pts' }, `${fmt(r.points * 10)} m`),
      h('span', { class: 'time' }, fmtTime(r.timeMs))));
  }
}

export function recordText(rec) {
  return rec ? `All-time record: ${fmt(rec.points * 10)} m (${rec.points} pts) by ${rec.nickname}` : 'All-time record: none yet';
}
