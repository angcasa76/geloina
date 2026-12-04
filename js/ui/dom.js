// Tiny DOM helpers. Untrusted text is only ever set via textContent.
export const $ = sel => document.querySelector(sel);

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.setAttribute('style', v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

import { whenLabel } from '../timeline.js';

// Small chip saying the prompt's time span (nothing for timeless prompts).
export function whenTag(prompt) {
  const label = whenLabel(prompt?.when);
  return label ? h('span', { class: 'when-tag' }, label) : null;
}

export const show = (el, on = true) => { el.hidden = !on; };
export const fmt = n => Number(n).toLocaleString('en-US');
export const tierVar = id => `--tier: var(--t-${id})`;

export function fmtTime(ms) {
  const s = Math.round(ms / 100) / 10;
  return `${s.toFixed(1)}s`;
}
