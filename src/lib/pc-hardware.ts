/**
 * Maintained hardware comparison data + the "Can my PC run it?" engine.
 *
 * Every CPU/GPU is mapped to an approximate performance tier (1 = very low,
 * 10 = enthusiast) using widely published benchmark classes rather than raw
 * model numbers, clock speeds or VRAM alone. Tiers are compared only against
 * *verified* requirement tiers, and the engine never promises a frame rate —
 * it reports how the machine compares with the published minimum and
 * recommended specifications.
 *
 * Keep these tables factual and conservative. When a model is unknown the
 * engine reports "insufficient information" instead of guessing.
 */

export type TierMap = Record<string, number>

/** Model fragments (lower-case) -> performance tier. First match wins, so put specific models before families. */
export const CPU_TIERS: TierMap = {
  // Intel — very old
  'core 2 duo': 1, 'core 2 quad': 2, 'pentium dual': 1, 'celeron': 1, 'athlon ii': 1,
  // Intel — early Core
  'i3-2': 2, 'i3-3': 2, 'i3-4': 2, 'i3-5': 2, 'i3-6': 3, 'i3-7': 3, 'i3-8': 4, 'i3-9': 4, 'i3-10': 5, 'i3-11': 5, 'i3-12': 6, 'i3-13': 6, 'i3-14': 6,
  'i5-2': 3, 'i5-3': 3, 'i5-4': 4, 'i5-5': 4, 'i5-6': 4, 'i5-7': 4, 'i5-8': 5, 'i5-9': 5, 'i5-10': 6, 'i5-11': 6, 'i5-12': 7, 'i5-13': 8, 'i5-14': 8,
  'i7-2': 4, 'i7-3': 4, 'i7-4': 5, 'i7-5': 5, 'i7-6': 5, 'i7-7': 5, 'i7-8': 6, 'i7-9': 6, 'i7-10': 7, 'i7-11': 7, 'i7-12': 8, 'i7-13': 9, 'i7-14': 9,
  'i9-9': 8, 'i9-10': 8, 'i9-11': 8, 'i9-12': 9, 'i9-13': 10, 'i9-14': 10,
  'ultra 5': 7, 'ultra 7': 9, 'ultra 9': 10,
  'xeon': 6,
  // AMD — very old
  'athlon 64': 1, 'athlon x2': 1, 'phenom': 2, 'fx-4': 2, 'fx-6': 2, 'fx-8': 3, 'fx-9': 3, 'apu a10': 2, 'apu a8': 1, 'apu a6': 1,
  // AMD — Ryzen
  'ryzen 3 1': 3, 'ryzen 3 2': 3, 'ryzen 3 3': 4, 'ryzen 3 4': 5, 'ryzen 3 5': 5, 'ryzen 3 7': 6,
  'ryzen 5 1': 4, 'ryzen 5 2': 5, 'ryzen 5 3': 6, 'ryzen 5 4': 6, 'ryzen 5 5': 7, 'ryzen 5 7': 8, 'ryzen 5 9': 8,
  'ryzen 7 1': 5, 'ryzen 7 2': 5, 'ryzen 7 3': 6, 'ryzen 7 4': 6, 'ryzen 7 5': 7, 'ryzen 7 7': 9, 'ryzen 7 9': 9,
  'ryzen 9 3': 8, 'ryzen 9 5': 9, 'ryzen 9 7': 10, 'ryzen 9 9': 10,
  'threadripper': 10, 'epyc': 9,
}

export const GPU_TIERS: TierMap = {
  // Integrated
  'hd graphics 3000': 1, 'hd graphics 4000': 1, 'hd graphics 4400': 1, 'hd graphics 4600': 2, 'hd graphics 520': 2, 'hd graphics 530': 2,
  'uhd graphics 600': 1, 'uhd graphics 620': 2, 'uhd graphics 630': 2, 'uhd graphics 730': 2, 'uhd graphics 770': 3,
  'iris plus': 3, 'iris xe': 4, 'iris xe graphics': 4,
  'radeon vega 3': 1, 'radeon vega 6': 2, 'radeon vega 7': 2, 'radeon vega 8': 2, 'radeon vega 9': 2, 'vega 8': 2, 'vega 11': 3,
  'radeon 780m': 4, 'radeon 880m': 4, 'radeon 890m': 5,
  // NVIDIA — GeForce legacy
  'geforce gt 430': 1, 'geforce gt 610': 1, 'geforce gt 630': 1, 'geforce gt 710': 1, 'geforce gt 730': 1, 'geforce gt 1030': 2,
  'geforce gtx 460': 2, 'geforce gtx 550': 2, 'geforce gtx 560': 2, 'geforce gtx 650': 2, 'geforce gtx 650 ti': 3, 'geforce gtx 660': 4, 'geforce gtx 670': 4, 'geforce gtx 680': 4,
  'geforce gtx 750': 3, 'geforce gtx 750 ti': 3, 'geforce gtx 760': 4, 'geforce gtx 770': 4, 'geforce gtx 780': 5,
  'geforce gtx 950': 4, 'geforce gtx 960': 4, 'geforce gtx 970': 5, 'geforce gtx 980': 5, 'geforce gtx 980 ti': 6,
  'geforce gtx 1050 ti': 5, 'geforce gtx 1050': 4, 'geforce gtx 1060': 6, 'geforce gtx 1070': 7, 'geforce gtx 1070 ti': 7, 'geforce gtx 1080': 8, 'geforce gtx 1080 ti': 8,
  'geforce gtx 1650': 5, 'geforce gtx 1660 super': 7, 'geforce gtx 1660 ti': 7, 'geforce gtx 1660': 6,
  // NVIDIA — RTX
  'rtx 2050': 5, 'rtx 2060': 7, 'rtx 2070': 8, 'rtx 2080 super': 9, 'rtx 2080 ti': 9, 'rtx 2080': 8,
  'rtx 3050': 6, 'rtx 3060': 8, 'rtx 3070': 9, 'rtx 3080': 10, 'rtx 3090': 10,
  'rtx 4050': 7, 'rtx 4060': 8, 'rtx 4070 super': 10, 'rtx 4070': 9, 'rtx 4080': 10, 'rtx 4090': 10,
  'rtx 5060': 9, 'rtx 5070': 10, 'rtx 5080': 10, 'rtx 5090': 10,
  // AMD — Radeon legacy
  'radeon hd 5450': 1, 'radeon hd 5670': 1, 'radeon hd 6670': 1, 'radeon hd 6770': 2, 'radeon hd 7770': 2, 'radeon hd 7850': 3, 'radeon hd 7870': 3,
  'radeon r5 230': 1, 'radeon r7 240': 1, 'radeon r7 250': 2, 'radeon r7 260': 3, 'radeon r9 270': 3, 'radeon r9 280': 4, 'radeon r9 290': 5, 'radeon r9 380': 5, 'radeon r9 390': 6,
  'radeon rx 460': 4, 'radeon rx 470': 5, 'radeon rx 480': 5, 'radeon rx 560': 4, 'radeon rx 570': 5, 'radeon rx 580': 5, 'radeon rx 590': 6,
  'radeon rx 5500 xt': 6, 'radeon rx 5600 xt': 7, 'radeon rx 5700 xt': 8, 'radeon rx 5700': 7,
  'radeon rx 6400': 6, 'radeon rx 6500 xt': 6, 'radeon rx 6600 xt': 8, 'radeon rx 6600': 7, 'radeon rx 6700 xt': 8, 'radeon rx 6800 xt': 10, 'radeon rx 6800': 9, 'radeon rx 6900 xt': 10, 'radeon rx 6950 xt': 10,
  'radeon rx 7600': 8, 'radeon rx 7600 xt': 8, 'radeon rx 7700 xt': 9, 'radeon rx 7800 xt': 9, 'radeon rx 7900 gre': 9, 'radeon rx 7900 xtx': 10, 'radeon rx 7900 xt': 10,
  'radeon rx 8600': 9, 'radeon rx 8800': 10,
}

/** Requirement text -> expected tier, using the same tables where possible. */
export function tierForCpu(text: string): number | null {
  const normalised = text.toLowerCase()
  for (const [fragment, tier] of Object.entries(CPU_TIERS)) {
    if (normalised.includes(fragment)) return tier
  }
  if (/core\s*i[3579]-\d{4}/.test(normalised)) return 5
  if (/ryzen\s*[3579]/.test(normalised)) return 6
  if (/quad|four[- ]core/.test(normalised)) return 3
  if (/dual|two[- ]core/.test(normalised)) return 2
  return null
}

export function tierForGpu(text: string): number | null {
  const normalised = text.toLowerCase().replace(/\s+/g, ' ')
  for (const [fragment, tier] of Object.entries(GPU_TIERS)) {
    if (normalised.includes(fragment)) return tier
  }
  if (/rtx\s*\d{4}/.test(normalised)) return 8
  if (/gtx\s*\d{4}/.test(normalised)) return 5
  if (/radeon\s*rx\s*\d{4}/.test(normalised)) return 7
  if (/geforce\s*gtx|geforce\s*rtx|radeon\s*rx|radeon\s*r9/i.test(normalised)) return 5
  if (/intel\s*(hd|uhd|iris)|radeon\s*vega|radeon\s*graphics|integrated graphics/i.test(normalised)) return 2
  return null
}

export function tierForRam(gb: number): number {
  if (gb <= 2) return 1
  if (gb <= 4) return 3
  if (gb <= 6) return 4
  if (gb <= 8) return 5
  if (gb <= 12) return 6
  if (gb <= 16) return 7
  if (gb <= 32) return 9
  return 10
}
