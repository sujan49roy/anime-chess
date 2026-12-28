/**
 * What each scene sounds like: the places that are heard the whole time, what the ground is made of, and everything
 * that happens. Footsteps, hooves and cloth are not written here: `foley.ts` hears those from how people move.
 *
 * Every entry begins with its second. A name is a sound of the book (scripts/sounds/recipes.py) or one of `music.ts`;
 * `far-` before it means a long way off, `soft-` quieter. The test in `sounds.test.ts` knows them all.
 */
export type Ground = 'grass' | 'snow' | 'stone' | 'wood' | 'cloth'
export interface Sounding { beds: [number, Record<string, number>][]; ground: [number, Ground][]; cues: [number, string][] }

/** Something that repeats. */
const each = (from: number, every: number, n: number, name: string): [number, string][] => Array.from({ length: n }, (_, i) => [from + every * i, name])

export const SOUNDS: Record<string, Sounding> = {
  // ---------------------------------------------------------------- what everyone knows
  morning: {
    beds: [[0, { 'bed-garden': 1 }], [6.8, { 'bed-square': 0.8 }], [12, { 'bed-garden': 0.9 }], [20.4, { 'bed-square': 0.8 }], [81, { 'bed-hills': 0.6 }]], ground: [[0, 'grass'], [16, 'stone']],
    cues: [[2.4, 'far-bell'], [21.6, 'doves'], [33.2, 'bread'], [57.4, 'bell'], [60.4, 'far-bell'], [63.6, 'bell'], [71.4, 'soft-snort'], [83.6, 'far-thunder']],
  },
  family: {
    beds: [[0, { 'bed-garden': 0.8 }], [18, { 'bed-river': 0.4 }], [84.6, { 'bed-night': 1 }]], ground: [[0, 'stone']],
    cues: [[4.6, 'soft-splash'], [7, 'light'], [19.4, 'lullaby'], [24.8, 'practice'], [28.4, 'soft-practice'], [46, 'soft-practice'], [71, 'soft-kneel'], [98.8, 'aurora'], [103.6, 'far-howl']],
  },
  invasion: {
    beds: [[0, { 'bed-night': 1 }], [14.6, { 'bed-grief': 0.8 }], [80, { 'bed-room': 0.6 }], [94, { 'bed-night': 0.5 }]], ground: [[0, 'stone'], [12, 'grass'], [27, 'stone']],
    cues: [[12, 'far-howl'], [15, 'alarm'], [24.4, 'neigh'], [34.4, 'surge'], [36.4, 'fallsoft'], [39.8, 'shutter'], [42.2, 'soft-shutter'], [45, 'soft-shutter'], [52, 'snort'], [57, 'silence'], [68, 'thunder'], [76, 'fireout'], [96, 'heart'], [97.6, 'heart'], [99.2, 'heart'], [101.4, 'far-door']],
  },
  lost: {
    beds: [[0, { 'bed-room': 1 }], [12, { 'bed-grief': 0.8 }], [65, {}], [73, { 'bed-room': 0.6 }], [109, { 'bed-dusk': 0.5 }]], ground: [[0, 'cloth']],
    cues: [[1.6, 'far-thunder'], [6.4, 'fireout'], [11.8, 'portal'], [28, 'heart'], [29.6, 'heart'], [31.2, 'heart'], [46, 'soft-shieldhit'], [57.2, 'soft-surge'], [62.8, 'door'], [66, 'silence'], [67.2, 'pieceset'], [92, 'far-lullaby'], [117.2, 'far-bell']],
  },
  voice: {
    beds: [[0, { 'bed-square': 0.35 }], [41, {}], [46, { 'bed-stars': 0.8 }], [79, { 'bed-square': 0.5 }], [103, { 'bed-hills': 0.7 }]], ground: [[0, 'stone']],
    cues: [[9.4, 'bell'], [41, 'silence'], [45.4, 'light'], [57.4, 'aurora'], [84, 'soft-lanterns'], [92.4, 'snort'], [102.4, 'far-horn'], [109, 'doves']],
  },
  road: {
    beds: [[0, { 'bed-hills': 1 }], [40, { 'bed-snow': 1.2 }], [57.4, { 'bed-snow': 0.5 }], [66, { 'bed-snow': 0.9 }], [71, { 'bed-stars': 0.8 }], [101, { 'bed-cave': 0.7 }]], ground: [[0, 'snow'], [89, 'stone']],
    cues: [[4.6, 'snort'], [9.6, 'crow'], [14.6, 'far-door'], [32.6, 'shutter'], [41.4, 'far-howl'], [46.4, 'neigh'], [49.6, 'snowrush'], [70.4, 'silence'], [71.8, 'aurora'], [85, 'light'], [98.8, 'icering'], [102, 'icegate']],
  },
  crown: {
    beds: [[0, { 'bed-cave': 1.2 }], [28, { 'bed-crown': 0.8 }], [56, {}], [61, { 'bed-stars': 1 }]], ground: [[0, 'stone']],
    cues: [[2.8, 'drip'], [27.8, 'light'], [29.2, 'stones'], [46.4, 'surge'], [51, 'quake'], [56, 'silence'], [59, 'thunder'], [60.6, 'soar'], [84, 'seat'], [87, 'appear'], [102.4, 'surge'], [105.6, 'cage'], [109.2, 'heart'], [110.8, 'heart']],
  },
  terms: {
    beds: [[0, { 'bed-prison': 1 }], [26, { 'bed-stars': 0.9 }], [57, { 'bed-crown': 0.6 }], [87, { 'bed-stars': 1 }]], ground: [[0, 'stone']],
    cues: [[1, 'soft-cage'], [9.8, 'heart'], [11.4, 'heart'], [15.4, 'soft-thunder'], [40.8, 'soft-pieceset'], [57.4, 'lanterns'], [77.4, 'surge'], [91.4, 'aurora'], [100.6, 'silence'], [107.6, 'soft-light']],
  },
  // ---------------------------------------------------------------- King Edward's past
  w1: {
    beds: [[0, { 'bed-river': 1, 'bed-garden': 0.5 }], [59, { 'bed-river': 0.7, 'bed-garden': 0.25 }]], ground: [[0, 'grass']],
    cues: [[10.2, 'pieceset'], [12.8, 'tick'], [17.4, 'pieceset'], [20.4, 'soft-doves'], [23.4, 'slide'], [23.8, 'splash'], [24.6, 'doves'], [37, 'bread'], [44, 'pieceset'], [53.2, 'light'], [60, 'horn'], [62, 'far-horn'], [67, 'far-crow']],
  },
  w2: {
    beds: [[0, { 'bed-room': 1, 'bed-rain': 1 }], [52, { 'bed-rain': 1.3, 'bed-hills': 0.5 }], [65, { 'bed-square': 1, 'bed-garden': 0.8 }]], ground: [[0, 'wood'], [52, 'grass'], [65, 'stone']],
    cues: [[1.2, 'far-thunder'], [6, 'thunder'], [10.6, 'paper'], [15, 'soft-page'], [24.8, 'far-thunder'], [32, 'heart'], [33.4, 'heart'], [40.8, 'quill'], [42.6, 'quill'], [44.9, 'seal'], [46.8, 'fireout'], [52.8, 'cart'], [55, 'snort'], [58, 'neigh'], [60.4, 'thunder'], [65.4, 'doves'], [66, 'bell'], [67.6, 'far-bell'], [68.4, 'bread'], [69.2, 'bell'], [73, 'soft-snort']],
  },
  w3: {
    beds: [[0, { 'bed-room': 1, 'bed-snow': 0.25 }], [13, { 'bed-snow': 0.6, 'bed-square': 0.7 }], [26, { 'bed-room': 1, 'bed-hearth': 0.4 }], [40, { 'bed-garden': 0.45, 'bed-room': 0.5 }], [60, { 'bed-garden': 0.35, 'bed-hills': 0.6 }]], ground: [[0, 'cloth'], [13, 'snow'], [26, 'cloth']],
    // A child is born: a held breath, its first cries, and then every bell of the city.
    cues: [[8.4, 'heart'], [9.8, 'heart'], [11.2, 'soft-silence'], [11.6, 'cry'], [12.8, 'soft-birth'], [13.4, 'bell'], [14.6, 'far-bell'], [15, 'lanterns'], [15.6, 'bell'], [16.8, 'far-bell'], [18.4, 'bell'], [20, 'far-bell'], [22, 'far-bell'], [28.6, 'soft-cry'], [31.4, 'light'], [42, 'soft-cry'], [47.4, 'cloth'], [53, 'lullaby'], [66, 'gust']],
  },
  w4: {
    beds: [[0, { 'bed-room': 1, 'bed-night': 0.5 }], [27, { 'bed-snow': 0.5 }], [60.4, {}], [66, { 'bed-room': 0.6 }], [108.4, { 'bed-stars': 0.8 }]], ground: [[0, 'wood']],
    cues: [[2.4, 'paper'], [9.4, 'paper'], [14.2, 'drawer'], [28, 'pagesrise'], [39.8, 'soft-surge'], [52.8, 'paper'], [55, 'light'], [60.4, 'silence'], [62, 'fireout'], [64.4, 'heart'], [66, 'heart'], [71.4, 'soft-pieceset'], [90.4, 'paper'], [101.2, 'soft-page'], [109, 'lanterns']],
  },
  w5: {
    beds: [[0, { 'bed-stars': 1, 'bed-prison': 0.5 }]], ground: [[0, 'stone']],
    cues: [[0.6, 'light'], [9.4, 'gust'], [11.4, 'soar'], [15, 'cloth'], [25.4, 'cage'], [32, 'cage'], [38, 'wake'], [40, 'light'], [42, 'soar'], [46, 'wagonsup'], [50.6, 'surge'], [51.4, 'wagonsup'], [54, 'heart'], [55.4, 'heart'], [56.8, 'heart']],
  },
  // ---------------------------------------------------------------- the Black King's past
  b1: {
    beds: [[0, { 'bed-hills': 1.1 }], [17, { 'bed-river': 1, 'bed-garden': 0.5 }], [55, { 'bed-hills': 0.9, 'bed-night': 0.5 }]], ground: [[0, 'stone'], [12, 'grass']],
    cues: [[0.6, 'gust'], ...each(2.4, 1.15, 5, 'hammer'), [9, 'far-crow'], [26.4, 'pieceset'], [31.4, 'tick'], [33.4, 'heart'], [37, 'pieceset'], [41, 'splash'], [46, 'light'], [54.4, 'far-horn'], [57.6, 'bread'], [62, 'wake'], [66, 'gust'], [69, 'far-howl']],
  },
  b2: {
    beds: [[0, { 'bed-snow': 0.5, 'bed-feast': 0.25 }], [11, { 'bed-hearth': 1.2, 'bed-snow': 0.15 }], [49, { 'bed-feast': 1.1, 'bed-snow': 0.3 }], [64, { 'bed-feast': 0.6, 'bed-snow': 0.6 }]], ground: [[0, 'snow'], [11, 'wood'], [49, 'snow']],
    cues: [[3.9, 'swing'], [4.2, 'snowball'], [7.2, 'soft-snowball'], [9, 'swing'], [9.4, 'snowball'], [13, 'quill'], [14.6, 'soft-quill'], [16.6, 'tick'], [20.4, 'soft-quill'], [24.6, 'quill'], [27, 'soft-pieceset'], [33.4, 'lullaby'], [50.4, 'lanterns'], [51.4, 'soar'], [53, 'light'], [54.4, 'lanterns'], [65.6, 'cart'], [70, 'neigh'], [73, 'snort']],
  },
  b3: {
    beds: [[0, { 'bed-snow': 1 }], [35, { 'bed-snow': 1.3 }], [40.4, { 'bed-room': 0.7, 'bed-hearth': 0.4 }], [69.6, { 'bed-room': 0.7 }], [91.6, { 'bed-grief': 0.5 }], [100, {}], [104.4, { 'bed-room': 0.3 }], [106, { 'bed-snow': 1.2 }], [114, { 'bed-garden': 0.6, 'bed-hills': 0.5 }], [134, { 'bed-snow': 1 }]], ground: [[0, 'snow'], [40.4, 'wood'], [114, 'grass'], [135, 'snow']],
    cues: [[2, 'soft-snort'], [12.6, 'paper'], [24.8, 'snort'], [32, 'cart'], [36, 'far-howl'], [42.6, 'quill'], [54.8, 'bread'], [72, 'bowl'], [80, 'soft-bowl'], [90, 'soft-fireout'], [94.4, 'heart'], [97, 'soft-heart'], [99.6, 'silence'], [107, 'far-fireout'], [115, 'soft-doves'], [118.8, 'soft-pieceset']],
  },
  b4: {
    beds: [[0, { 'bed-grief': 1.2, 'bed-stars': 0.4 }], [26.4, { 'bed-grief': 1.2, 'bed-prison': 0.8 }], [57, { 'bed-grief': 0.8, 'bed-snow': 0.7 }]], ground: [[0, 'snow']],
    cues: [[0.8, 'gust'], [5, 'soft-teardrop'], [8, 'soft-teardrop'], [10.6, 'soft-teardrop'], [13.6, 'gust'], [21.8, 'setdown'], [23, 'heart'], [24.4, 'heart'], [26, 'silence'], [26.4, 'surge'], [26.6, 'thunder'], [34, 'surge'], [42, 'quake'], [46.6, 'portal'], [48, 'thunder'], [50, 'wagonsup'], [51.6, 'clash'], [53, 'surge'], [59.6, 'neigh'], [63, 'snort'], [66, 'cloth'], [69, 'snort'], [73, 'thunder']],
  },
  b5: {
    beds: [[0, { 'bed-prison': 1, 'bed-stars': 0.7 }]], ground: [[0, 'stone']],
    cues: [[0.4, 'lullaby'], [6.4, 'cloth'], [9.6, 'heart'], [11, 'heart'], [14, 'stone'], [30, 'wake'], [34, 'teardrop'], [37.6, 'soft-teardrop'], [40, 'surge'], [42, 'thunder'], [46.8, 'pieceset'], [53.8, 'quake'], [54.8, 'wagonsup'], [57, 'neigh'], [60, 'heart'], [61.4, 'heart'], [62.8, 'heart']],
  },
  // Between the stories: the sky with its islands, and the two courts across the board.

  // ---------------------------------------------------------------- the last charge
  clash: {
    beds: [[0, { 'bed-stars': 0.8 }], [8.4, { 'bed-war': 0.7 }], [20.4, { 'bed-prison': 0.8 }], [23, { 'bed-war': 1 }], [32.4, { 'bed-grief': 0.4 }], [36.1, { 'bed-river': 0.5 }], [38.7, { 'bed-grief': 0.4 }]], ground: [[0, 'stone']],
    // Drums gather. At `charge` the music breaks loose, at `hold` it is gone: nothing but hearts, two stones, and one blow.
    cues: [[5.2, 'far-thunder'], [9.4, 'neigh'], [12.2, 'light'], [16.2, 'thunder'], [21, 'soft-cage'], [23, 'charge'], [23.8, 'horn'], [27.6, 'stonehit'], [29.6, 'thunder'], [31, 'neigh'], [32.2, 'hold'], [32.8, 'heart'], [34.4, 'heart'], [36.6, 'soft-pieceset'], [38.2, 'pieceset'], [39.2, 'heart'], [39.8, 'heart'], [40.2, 'silence'], [40.2, 'duel-steel']],
  },
  // ---------------------------------------------------------------- how it can end
  'white-wins': {
    beds: [[0, { 'bed-stars': 1, 'bed-crown': 0.6 }], [48, { 'bed-stars': 0.8 }], [62, { 'bed-stars': 0.3 }], [92, { 'bed-river': 0.5 }], [97.4, { 'bed-stars': 0.4 }], [101, { 'bed-square': 0.6, 'bed-hills': 0.7, 'bed-garden': 0.5 }], [112.6, { 'bed-garden': 0.7 }], [119, { 'bed-night': 0.7 }]], ground: [[0, 'stone'], [101, 'snow'], [112.6, 'grass']],
    cues: [[0.8, 'light'], [3.4, 'surge'], [4.6, 'cagebreak'], [5.8, 'soar'], [39.4, 'crownset'], [50.6, 'soft-pieceset'], [69, 'heart'], [71, 'soft-heart'], [92.4, 'light'], [93.8, 'soft-pieceset'], [99, 'soft-pieceset'], [101.6, 'bell'], [102.8, 'cart'], ...each(103.4, 1.9, 4, 'hammer'), [111.4, 'doves'], [119.4, 'soft-lanterns'], [126, 'far-bell']],
  },
  'black-wins': {
    beds: [[0, { 'bed-stars': 0.8, 'bed-prison': 0.8 }], [41.6, { 'bed-grief': 1 }], [66, { 'bed-prison': 0.5 }], [80, { 'bed-snow': 0.8 }], [91, { 'bed-snow': 0.6 }], [107.6, {}], [114, { 'bed-snow': 0.5 }]], ground: [[0, 'stone'], [80, 'grass'], [91, 'stone']],
    cues: [[1, 'aurora'], [4, 'surge'], [6.4, 'thunder'], [18.1, 'crowndrop'], [31, 'pieceset'], [33.6, 'light'], [41, 'quake'], [42.2, 'cagerise'], [54.6, 'heart'], [56.4, 'heart'], [58.4, 'silence'], [66.4, 'soft-surge'], [83.6, 'fireout'], [85.6, 'far-fireout'], [88, 'far-bell'], [107.2, 'fireout'], [109.6, 'soft-heart'], [114.2, 'far-thunder']],
  },
  draw: {
    beds: [[0, { 'bed-stars': 1, 'bed-crown': 1 }]], ground: [[0, 'stone']],
    cues: [[0.8, 'light'], [1.4, 'stone'], [2.8, 'cage'], [4.2, 'stone'], [5.2, 'fold'], [9.6, 'quill']],
  },
}
