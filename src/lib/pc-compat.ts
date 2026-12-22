import type { CatalogGame } from './supabase'
import { CPU_TIERS, GPU_TIERS, tierForCpu, tierForGpu, tierForRam } from './pc-hardware'

export type PcSpecification = {
  form: 'desktop' | 'laptop'
  cpuBrand: 'intel' | 'amd' | 'other'
  cpuModel: string
  ramGb: number | null
  gpuModel: string
  graphicsType: 'integrated' | 'dedicated'
  vramGb: number | null
  storageGb: number | null
  os: string
}

export type CompatibilityStatus = 'recommended' | 'minimum' | 'below' | 'unknown'

export type CompatibilityResult = {
  game: CatalogGame
  status: CompatibilityStatus
  reasons: string[]
  suggestions: string[]
}

type RequirementSet = Record<string, string | undefined>

const pick = (source: RequirementSet | undefined, keys: string[]): string => {
  if (!source) return ''
  for (const key of keys) {
    const value = source[key]
    if (value && String(value).trim()) return String(value).trim()
  }
  return ''
}

const numberFrom = (value: string): number | null => {
  const match = value.match(/(\d+(?:\.\d+)?)/)
  return match ? Number(match[1]) : null
}

/** Matches the player's CPU/GPU model against the maintained tier tables. */
export function tierForPlayerCpu(model: string): number | null {
  const normalised = model.toLowerCase().trim()
  if (!normalised) return null
  for (const [fragment, tier] of Object.entries(CPU_TIERS)) {
    if (normalised.includes(fragment)) return tier
  }
  return tierForCpu(normalised)
}

export function tierForPlayerGpu(model: string, kind: 'integrated' | 'dedicated'): number | null {
  const normalised = model.toLowerCase().trim()
  if (!normalised) return kind === 'integrated' ? 2 : null
  for (const [fragment, tier] of Object.entries(GPU_TIERS)) {
    if (normalised.includes(fragment)) return tier
  }
  return tierForGpu(normalised)
}

type DimensionOutcome = {
  label: string
  state: 'rec' | 'min' | 'fail' | 'unknown'
  detail: string
}

const LABELS_SI: Record<string, string> = {
  Processor: 'ප්‍රොසෙසරය', Graphics: 'ග්‍රැෆික්ස්', Memory: 'මතකය (RAM)', Storage: 'ගබඩා ඉඩ', 'Operating system': 'මෙහෙයුම් පද්ධතිය',
}

export function evaluateCompatibility(game: CatalogGame, pc: PcSpecification, lang: 'en' | 'si' = 'en'): CompatibilityResult {
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const min = (game.minimum_requirements || {}) as RequirementSet
  const rec = (game.recommended_requirements || {}) as RequirementSet
  const hasAnyRequirement = Object.values(min).some(Boolean) || Object.values(rec).some(Boolean)
  const reasons: string[] = []
  const suggestions: string[] = []

  if (!game.requirements_verified || !hasAnyRequirement) {
    return {
      game,
      status: 'unknown',
      reasons: [
        L(`Official system requirements are not verified for ${game.title} yet, so no comparison can be made.`,
          `${game.title} සඳහා නිල පද්ධති අවශ්‍යතා තවම තහවුරු කර නැති බැවින් සැසඳිය නොහැක.`),
        L('Bishop Technologies records requirements from official sources before publishing them.',
          'අවශ්‍යතා ප්‍රකාශයට පත් කිරීමට පෙර නිල මූලාශ්‍රවලින් තහවුරු කරනු ලැබේ.'),
      ],
      suggestions: [L('Ask Bishop Technologies on WhatsApp — the team will check your PC against the official specifications for this title.',
        'WhatsApp හරහා විමසන්න — නිල පිරිවිතර සමඟ ඔබේ PC එක අපි පරීක්ෂා කර දෙන්නෙමු.')],
    }
  }

  const cpuReqText = pick(min, ['processor', 'cpu']) || pick(rec, ['processor', 'cpu'])
  const gpuReqText = pick(min, ['graphics', 'gpu', 'video_card']) || pick(rec, ['graphics', 'gpu', 'video_card'])
  const ramReqText = pick(min, ['memory', 'ram']) || pick(rec, ['memory', 'ram'])
  const storageReqText = pick(min, ['storage', 'disk_space', 'hard_drive']) || pick(rec, ['storage', 'disk_space', 'hard_drive'])
  const osReqText = pick(min, ['operating_system', 'os']) || pick(rec, ['operating_system', 'os'])

  const outcomes: DimensionOutcome[] = []

  // CPU
  const cpuReqTier = cpuReqText ? tierForCpu(cpuReqText) : null
  const cpuPlayerTier = tierForPlayerCpu(pc.cpuModel)
  if (cpuReqTier != null && cpuPlayerTier != null) {
    outcomes.push({
      label: 'Processor',
      state: cpuPlayerTier >= cpuReqTier + 1 ? 'rec' : cpuPlayerTier >= cpuReqTier ? 'min' : 'fail',
      detail: L(`${pc.cpuModel || 'Your CPU'} vs required ${cpuReqText}`, `${pc.cpuModel || 'ඔබේ CPU'} · අවශ්‍ය: ${cpuReqText}`),
    })
  } else {
    outcomes.push({
      label: 'Processor',
      state: 'unknown',
      detail: cpuReqTier == null
        ? L(`Requirement "${cpuReqText || 'not recorded'}" is not in the comparison table yet`, `"${cpuReqText || 'සටහන් කර නැත'}" තවම සැසඳිය නොහැක`)
        : L('Enter your exact CPU model so it can be compared', 'සැසඳීමට ඔබේ CPU මාදිලිය නිවැරදිව ඇතුළත් කරන්න'),
    })
  }

  // Graphics
  const gpuReqTier = gpuReqText ? tierForGpu(gpuReqText) : null
  const gpuPlayerTier = tierForPlayerGpu(pc.gpuModel, pc.graphicsType)
  if (gpuReqTier != null && gpuPlayerTier != null) {
    outcomes.push({
      label: 'Graphics',
      state: gpuPlayerTier >= gpuReqTier + 1 ? 'rec' : gpuPlayerTier >= gpuReqTier ? 'min' : 'fail',
      detail: L(`${pc.gpuModel || (pc.graphicsType === 'integrated' ? 'Integrated graphics' : 'Your GPU')} vs required ${gpuReqText}`,
        `${pc.gpuModel || (pc.graphicsType === 'integrated' ? 'අන්තර්ගත ග්‍රැෆික්ස්' : 'ඔබේ GPU')} · අවශ්‍ය: ${gpuReqText}`),
    })
  } else {
    outcomes.push({
      label: 'Graphics',
      state: 'unknown',
      detail: gpuReqTier == null
        ? L(`Requirement "${gpuReqText || 'not recorded'}" is not in the comparison table yet`, `"${gpuReqText || 'සටහන් කර නැත'}" තවම සැසඳිය නොහැක`)
        : L('Enter your graphics card model so it can be compared', 'සැසඳීමට ඔබේ ග්‍රැෆික්ස් කාඩ්පතේ මාදිලිය ඇතුළත් කරන්න'),
    })
  }

  // RAM
  const ramReqGb = numberFrom(ramReqText)
  if (ramReqGb != null && pc.ramGb != null) {
    outcomes.push({
      label: 'Memory',
      state: pc.ramGb >= ramReqGb + 8 ? 'rec' : pc.ramGb >= ramReqGb ? 'min' : 'fail',
      detail: L(`${pc.ramGb} GB installed vs ${ramReqGb} GB required`, `ඇත්තේ ${pc.ramGb} GB · අවශ්‍ය ${ramReqGb} GB`),
    })
  } else {
    outcomes.push({ label: 'Memory', state: 'unknown', detail: ramReqGb == null ? L('RAM requirement not recorded', 'RAM අවශ්‍යතාව සටහන් කර නැත') : L('Enter your installed RAM', 'ඔබේ RAM ප්‍රමාණය ඇතුළත් කරන්න') })
  }

  // Storage
  const storageReqGb = numberFrom(storageReqText)
  if (storageReqGb != null && pc.storageGb != null) {
    outcomes.push({
      label: 'Storage',
      state: pc.storageGb >= storageReqGb ? 'min' : 'fail',
      detail: L(`${pc.storageGb} GB free vs ${storageReqGb} GB required`, `හිස් ${pc.storageGb} GB · අවශ්‍ය ${storageReqGb} GB`),
    })
  } else if (storageReqGb != null) {
    outcomes.push({ label: 'Storage', state: 'unknown', detail: L('Enter your free storage space', 'හිස් ගබඩා ඉඩ ඇතුළත් කරන්න') })
  }

  // Operating system (coarse check — never a performance claim)
  if (osReqText && pc.os) {
    const requiredWindows = osReqText.match(/windows\s*(\d+)/i)
    const playerWindows = pc.os.match(/windows\s*(\d+)/i)
    if (requiredWindows && playerWindows) {
      const ok = Number(playerWindows[1]) >= Number(requiredWindows[1])
      outcomes.push({ label: 'Operating system', state: ok ? 'min' : 'fail', detail: `${pc.os} vs ${osReqText}` })
    } else {
      outcomes.push({ label: 'Operating system', state: 'unknown', detail: `${pc.os} vs ${osReqText}` })
    }
  }

  for (const outcome of outcomes) {
    const marker = outcome.state === 'rec' ? '✔' : outcome.state === 'min' ? '✔' : outcome.state === 'fail' ? '✖' : '○'
    reasons.push(`${marker} ${L(outcome.label, LABELS_SI[outcome.label])}: ${outcome.detail}`)
  }

  const core = ['Processor', 'Graphics', 'Memory']
  const coreFullyKnown = core.every(label => {
    const outcome = outcomes.find(item => item.label === label)
    return outcome && outcome.state !== 'unknown'
  })
  const failures = outcomes.filter(item => item.state === 'fail')
  const unknownCore = outcomes.filter(item => item.state === 'unknown' && core.includes(item.label))

  let status: CompatibilityStatus
  if (failures.length) status = 'below'
  else if (!coreFullyKnown) status = 'unknown'
  else if (outcomes.some(item => item.state === 'rec')) status = 'recommended'
  else status = 'minimum'

  if (status === 'below') {
    if (failures.some(item => item.label === 'Memory')) suggestions.push(L('A RAM upgrade would bring this PC up to the required specification.', 'RAM වැඩි කිරීමෙන් අවශ්‍ය මට්ටමට ළඟා විය හැක.'))
    if (failures.some(item => item.label === 'Storage')) suggestions.push(L('Freeing up or adding storage is needed before installing this title.', 'ස්ථාපනයට පෙර ගබඩා ඉඩ නිදහස් කිරීම හෝ වැඩි කිරීම අවශ්‍යයි.'))
    if (failures.some(item => item.label === 'Graphics')) suggestions.push(L('A graphics upgrade is the main gap for this title.', 'මෙම ක්‍රීඩාවට ප්‍රධාන අඩුව ග්‍රැෆික්ස් කාඩ්පතයි.'))
    if (failures.some(item => item.label === 'Processor')) suggestions.push(L('This processor is below the published minimum for this title.', 'ප්‍රොසෙසරය මෙම ක්‍රීඩාවේ අවම අවශ්‍යතාවට වඩා අඩුයි.'))
    if (!suggestions.length) suggestions.push(L('Some requirements are below the published minimum for this title.', 'සමහර අවශ්‍යතා අවම මට්ටමට වඩා අඩුයි.'))
  } else if (status === 'unknown') {
    unknownCore.forEach(item => reasons.push(L(`Insufficient information: ${item.label.toLowerCase()} could not be compared.`, `තොරතුරු ප්‍රමාණවත් නැත: ${LABELS_SI[item.label]} සැසඳිය නොහැකි විය.`)))
    suggestions.push(L('Add the missing details above, or ask Bishop Technologies to check the PC for you.', 'අඩු විස්තර ඉහළින් ඇතුළත් කරන්න, නැතහොත් PC එක පරීක්ෂා කර ගැනීමට අපෙන් විමසන්න.'))
  } else {
    suggestions.push(status === 'recommended'
      ? L('This PC meets the published recommended requirements.', 'මෙම PC එක නිර්දේශිත අවශ්‍යතා සපුරයි.')
      : L('This PC meets the published minimum requirements.', 'මෙම PC එක අවම අවශ්‍යතා සපුරයි.'))
  }

  return { game, status, reasons, suggestions }
}
