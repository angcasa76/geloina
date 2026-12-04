// White A5-style Sportback (no badges) with black optics and black rims,
// driven by a cartoon Geloina mangrove clam. Side view, facing right.
// Local units: 120 x 60, wheels' contact line at y = 52.

export function clamSVG({ x = 0, y = 0, s = 1, mood = 'happy' } = {}) {
  // Rounded-triangular olive-brown shell with growth rings, eyes and a smile.
  const mouth = mood === 'wow'
    ? '<ellipse cx="0" cy="5" rx="3" ry="3.6" fill="#3a2a17"/>'
    : '<path d="M -5 3.5 Q 0 9 5 3.5" fill="none" stroke="#3a2a17" stroke-width="1.8" stroke-linecap="round"/>';
  return `<g class="clam" transform="translate(${x} ${y}) scale(${s})">
    <path d="M 0 -15 C 9 -15 17 -6 17 4 C 17 12 9 16 0 16 C -9 16 -17 12 -17 4 C -17 -6 -9 -15 0 -15 Z" fill="#7a6a2e" stroke="#4d421c" stroke-width="1.6"/>
    <path d="M 0 -11 C 7 -11 13 -4 13 4 C 13 10 7 13 0 13 C -7 13 -13 10 -13 4 C -13 -4 -7 -11 0 -11 Z" fill="none" stroke="#9c8a44" stroke-width="1.3"/>
    <path d="M 0 -6.5 C 4.5 -6.5 9 -2 9 4 C 9 8 4.5 10 0 10 C -4.5 10 -9 8 -9 4 C -9 -2 -4.5 -6.5 0 -6.5 Z" fill="none" stroke="#a89650" stroke-width="1.1" opacity="0.8"/>
    <path d="M -3 -15 Q 0 -19 3 -15" fill="#5c5022"/>
    <circle cx="-5" cy="-2" r="3.4" fill="#fff"/><circle cx="5" cy="-2" r="3.4" fill="#fff"/>
    <circle cx="-4.2" cy="-1.6" r="1.7" fill="#1b1b1b"/><circle cx="5.8" cy="-1.6" r="1.7" fill="#1b1b1b"/>
    <circle cx="-3.6" cy="-2.4" r="0.6" fill="#fff"/><circle cx="6.4" cy="-2.4" r="0.6" fill="#fff"/>
    ${mouth}
    <ellipse cx="-10" cy="4" rx="2.6" ry="1.6" fill="#c98a6a" opacity="0.55"/><ellipse cx="10" cy="4" rx="2.6" ry="1.6" fill="#c98a6a" opacity="0.55"/>
  </g>`;
}

function wheel(cx, cy) {
  const spokes = [0, 72, 144, 216, 288].map(a =>
    `<path d="M 0 0 L 0 -6.6" stroke="#111" stroke-width="2.6" stroke-linecap="round" transform="rotate(${a})"/>`).join('');
  return `<g transform="translate(${cx} ${cy})">
    <circle r="11" fill="#222"/>
    <circle r="10.2" fill="none" stroke="#3a3a3a" stroke-width="1"/>
    <g class="rim">
      <circle r="7.6" fill="#1a1a1a" stroke="#000" stroke-width="0.8"/>
      ${spokes}
      <circle r="7.6" fill="none" stroke="#2d2d2d" stroke-width="1.2"/>
      <circle r="1.8" fill="#333"/>
    </g>
  </g>`;
}

export function carSVG() {
  // Body silhouette: long hood, sloping fastback roofline.
  const body = 'M 6 44 L 6 33 Q 7 27 14 26 L 26 24 Q 40 13 56 12 Q 70 12 80 21 L 92 25 Q 108 27 113 32 Q 116 35 115 41 L 114 45 Z';
  return `<g class="car" transform="translate(-60 -50)">
    <ellipse cx="60" cy="53" rx="52" ry="4" fill="#000" opacity="0.18"/>
    <path d="${body}" fill="#fbfbfb" stroke="#9aa0a6" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M 10 37 L 112 37" stroke="#e3e6e9" stroke-width="2"/>
    <path d="M 8 44 L 114 44 L 114 40 Q 60 41 8 41 Z" fill="#141414"/>
    <path d="M 28 25 Q 41 15 55 14.5 Q 68 14.5 77 22 L 78 24.5 L 27 25.8 Z" fill="#161a1e" stroke="#000" stroke-width="1"/>
    <path d="M 33 24.6 Q 42 17.5 52 16.8 L 52 24.4 Z" fill="#3d4b57"/>
    <path d="M 55 16.8 Q 66 17 73 23.6 L 55 24.2 Z" fill="#46596a"/>
    <path d="M 53.5 15.2 L 53.5 25" stroke="#000" stroke-width="2.4"/>
    <path d="M 74 24.5 L 79 22 L 81 25 Z" fill="#111"/>
    <path d="M 100 30 Q 107 30 111 33 L 103 34 Z" fill="#dff3ff" stroke="#111" stroke-width="1"/>
    <path d="M 99 33.5 L 111 33" stroke="#9fe0ff" stroke-width="0.9"/>
    <path d="M 105 36.5 L 114 36.5 L 114 41 L 106 41 Z" fill="#101010"/>
    <path d="M 106.5 37.6 L 113 37.6 M 106.5 39.6 L 113 39.6" stroke="#2b2b2b" stroke-width="0.8"/>
    <path d="M 7 29 L 14 28.4 L 14 31 L 7 31.4 Z" fill="#c0262d"/>
    <path d="M 40 26.5 L 40 40 M 72 26.5 L 72 40" stroke="#d9dde0" stroke-width="1.1"/>
    <path d="M 63 30 L 67 30" stroke="#8a8f94" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M 33 30 L 37 30" stroke="#8a8f94" stroke-width="1.4" stroke-linecap="round"/>
    <clipPath id="gl-win"><path d="M 55 16.8 Q 66 17 73 23.6 L 55 24.2 Z"/></clipPath>
    <g clip-path="url(#gl-win)">${clamSVG({ x: 64, y: 21.5, s: 0.5 })}</g>
    ${wheel(28, 42)}
    ${wheel(92, 42)}
  </g>`;
}
