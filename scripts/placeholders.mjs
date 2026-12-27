// Draws the stand-in characters. Replace the files in public/characters with real art.
import { writeFileSync } from 'node:fs'

const INK = '#2b1b45'
const cast = {
  king: {
    a: '#f2b632', b: '#c9332c', hair: '#ffe9a8',
    back: 'M118 210 C60 300 30 430 62 560 C110 520 130 560 170 540 C215 570 260 530 300 562 C350 440 330 300 282 210Z',
    top: '<path d="M150 92 L140 34 L172 62 L200 18 L228 62 L260 34 L250 92Z" fill="A"/>',
    hairs: 'M138 150 C120 90 160 66 200 66 C244 66 282 90 262 152 L250 128 L238 146 L222 116 L204 142 L186 114 L168 146 L154 126Z',
    prop: '<path d="M312 120 L326 104 L340 120 L333 470 L319 470Z" fill="#fff6dc"/><path d="M288 330 h76 v16 h-76Z" fill="A"/>',
  },
  queen: {
    a: '#ff7fa8', b: '#7a3fc4', hair: '#ff9fc0',
    back: 'M128 220 C90 330 20 420 20 570 C90 530 120 584 200 556 C280 584 310 530 380 570 C380 420 310 330 272 220Z',
    top: '<path d="M156 78 L160 44 L182 64 L200 30 L218 64 L240 44 L244 78Z" fill="#f2b632"/>',
    hairs: 'M134 170 C112 84 160 62 200 62 C244 62 290 84 266 170 C300 250 330 280 316 372 C290 330 270 300 256 220 L246 134 L200 108 L154 134 L144 220 C130 300 110 330 84 372 C70 280 104 250 134 170Z',
    prop: '<circle cx="330" cy="230" r="30" fill="#fff0b8"/><path d="M325 256 h10 v230 h-10Z" fill="#f2b632"/>',
  },
  bishop: {
    a: '#6fd0c0', b: '#1f7f86', hair: '#e8fbf6',
    back: 'M140 200 C96 330 84 460 60 580 L340 580 C316 460 304 330 260 200Z',
    top: '<path d="M150 104 C140 50 180 14 200 0 C220 14 260 50 250 104Z" fill="A"/><path d="M194 30 h12 v22 h18 v12 h-18 v30 h-12 v-30 h-18 v-12 h18Z" fill="#fff6dc"/>',
    hairs: 'M142 176 C130 110 160 92 200 92 C240 92 270 110 258 176 L246 130 L154 130Z',
    prop: '<path d="M64 110 a34 34 0 1 1 50 40 l-10 -14 a18 18 0 1 0 -24 -22 v430 h-16Z" fill="#f2b632"/>',
  },
  knight: {
    a: '#5aa2ff', b: '#2456b8', hair: '#dfeaff',
    back: 'M130 220 C40 260 10 360 40 470 C90 420 120 450 160 430 L250 430 C300 380 300 280 268 220Z',
    top: '<path d="M176 86 C150 20 210 -4 292 34 C262 32 236 48 226 86Z" fill="A"/>',
    hairs: 'M136 158 C124 96 160 70 200 70 C242 70 276 96 264 158 L256 160 L252 124 L148 124 L144 160Z',
    prop: '<path d="M36 560 L330 96 L352 66 L346 104 L52 572Z" fill="#fff6dc"/><path d="M322 88 l40 -34 l-6 52Z" fill="A"/>',
  },
  rook: {
    a: '#ff9d5c', b: '#8d4a2b', hair: '#4b2f2a',
    back: 'M96 214 L70 440 L330 440 L304 214Z',
    top: '<path d="M138 98 V52 h26 v18 h22 V52 h28 v18 h22 V52 h26 v46Z" fill="A"/>',
    hairs: 'M140 158 C132 104 160 88 200 88 C240 88 268 104 260 158 L250 126 L150 126Z',
    prop: '<path d="M22 260 h104 v110 c0 60 -30 84 -52 98 c-22 -14 -52 -38 -52 -98Z" fill="B"/><path d="M36 276 h76 v92 c0 48 -22 66 -38 78 c-16 -12 -38 -30 -38 -78Z" fill="A"/><path d="M62 300 h24 v110 h-24Z" fill="#fff6dc"/>',
  },
  pawn: {
    a: '#8fd35a', b: '#3c7d3a', hair: '#ff8a4c',
    back: 'M150 226 C110 270 70 280 26 262 C52 320 110 340 160 330 L250 330 L250 226Z',
    top: '',
    hairs: 'M132 160 L108 120 L140 122 L126 72 L166 92 L180 44 L206 84 L242 50 L240 94 L284 82 L262 124 L292 132 L264 162 L250 130 L230 150 L206 122 L184 150 L160 126 L148 164Z',
    prop: '<path d="M318 40 L334 86 L324 92 V566 h-12 V92 L302 86Z" fill="#fff6dc"/><path d="M324 110 C360 104 372 128 398 118 V178 C372 190 358 164 324 172Z" fill="A"/>',
  },
}

const figure = (c) => {
  const fill = (s) => s.replaceAll('"A"', `"${c.a}"`).replaceAll('"B"', `"${c.b}"`)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">
<g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
<path d="${c.back}" fill="${c.b}"/>
<path d="M166 372 L148 470 L126 574 L176 580 L192 474 L204 400 L232 470 L236 580 L288 572 L262 460 L244 372Z" fill="${INK}"/>
<path d="M122 540 L176 548 L178 588 L108 588Z M234 548 L284 538 L304 586 L236 588Z" fill="${c.a}"/>
<path d="M140 220 C160 206 240 206 260 220 L254 312 L282 412 L200 432 L118 412 L146 312Z" fill="#fff6ea"/>
<path d="M146 304 h108 l4 24 h-116Z" fill="${c.a}"/>
<path d="M200 214 L176 300 h48Z" fill="${c.b}"/>
<path d="M142 222 C108 236 92 290 78 350 L108 362 C122 320 136 290 152 272Z M258 222 C296 232 314 270 332 322 L304 338 C288 306 270 288 248 272Z" fill="${c.a}"/>
<circle cx="92" cy="362" r="17" fill="#ffdcc2"/><circle cx="322" cy="336" r="17" fill="#ffdcc2"/>
${fill(c.prop)}
<path d="M184 190 h32 v30 h-32Z" fill="#f5c4a4"/>
<path d="M146 130 C146 92 254 92 254 130 C256 170 226 204 200 208 C174 204 144 170 146 130Z" fill="#ffdcc2"/>
<path d="${c.hairs}" fill="${c.hair}"/>
${fill(c.top)}
</g>
<g fill="${INK}"><ellipse cx="177" cy="162" rx="8" ry="12"/><ellipse cx="223" cy="162" rx="8" ry="12"/></g>
<g fill="#fff"><circle cx="180" cy="157" r="3.4"/><circle cx="226" cy="157" r="3.4"/></g>
<path d="M192 188 q8 6 16 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
</svg>`
}
for (const [id, c] of Object.entries(cast)) writeFileSync(new URL(`../public/characters/${id}.svg`, import.meta.url), figure(c))
