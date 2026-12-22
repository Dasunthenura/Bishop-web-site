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

export function evaluateCompatibility(game: CatalogGame, pc: PcSpecification): CompatibilityResult {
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
        `Official system requirements are not verified for ${game.title} yet, so no comparison can be made.`,
        'Bishop Technologies records requirements from official sources before publishing them.',
      ],
      suggestions: ['Ask Bishop Technologies on WhatsApp — the team will check your PC against the official specifications for this title.'],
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
      detail: `${pc.cpuModel || 'Your CPU'} vs required ${cpuReqText}`,
    })
  } else {
    outcomes.push({
      label: 'Processor',
      state: 'unknown',
      detail: cpuReqTier == null
        ? `Requirement "${cpuReqText || 'not recorded'}" is not in the comparison table yet`
        : 'Enter your exact CPU model so it can be compared',
    })
  }

  // Graphics
  const gpuReqTier = gpuReqText ? tierForGpu(gpuReqText) : null
  const gpuPlayerTier = tierForPlayerGpu(pc.gpuModel, pc.graphicsType)
  if (gpuReqTier != null && gpuPlayerTier != null) {
    outcomes.push({
      label: 'Graphics',
      state: gpuPlayerTier >= gpuReqTier + 1 ? 'rec' : gpuPlayerTier >= gpuReqTier ? 'min' : 'fail',
      detail: `${pc.gpuModel || (pc.graphicsType === 'integrated' ? 'Integrated graphics' : 'Your GPU')} vs required ${gpuReqText}`,
    })
  } else {
    outcomes.push({
      label: 'Graphics',
      state: 'unknown',
      detail: gpuReqTier == null
        ? `Requirement "${gpuReqText || 'not recorded'}" is not in the comparison table yet`
        : 'Enter your graphics card model so it can be compared',
    })
  }

  // RAM
  const ramReqGb = numberFrom(ramReqText)
  if (ramReqGb != null && pc.ramGb != null) {
    outcomes.push({
      label: 'Memory',
      state: pc.ramGb >= ramReqGb + 8 ? 'rec' : pc.ramGb >= ramReqGb ? 'min' : 'fail',
      detail: `${pc.ramGb} GB installed vs ${ramReqGb} GB required`,
    })
  } else {
    outcomes.push({ label: 'Memory', state: 'unknown', detail: ramReqGb == null ? 'RAM requirement not recorded' : 'Enter your installed RAM' })
  }

  // Storage
  const storageReqGb = numberFrom(storageReqText)
  if (storageReqGb != null && pc.storageGb != null) {
    outcomes.push({
      label: 'Storage',
      state: pc.storageGb >= storageReqGb ? 'min' : 'fail',
      detail: `${pc.storageGb} GB free vs ${storageReqGb} GB required`,
    })
  } else if (storageReqGb != null) {
    outcomes.push({ label: 'Storage', state: 'unknown', detail: 'Enter your free storage space' })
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
    reasons.push(`${marker} ${outcome.label}: ${outcome.detail}`)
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
    if (failures.some(item => item.label === 'Memory')) suggestions.push('A RAM upgrade would bring this PC up to the required specification.')
    if (failures.some(item => item.label === 'Storage')) suggestions.push('Freeing up or adding storage is needed before installing this title.')
    if (failures.some(item => item.label === 'Graphics')) suggestions.push('A graphics upgrade is the main gap for this title.')
    if (failures.some(item => item.label === 'Processor')) suggestions.push('This processor is below the published minimum for this title.')
    if (!suggestions.length) suggestions.push('Some requirements are below the published minimum for this title.')
  } else if (status === 'unknown') {
    unknownCore.forEach(item => reasons.push(`Insufficient information: ${item.label.toLowerCase()} could not be compared.`))
    suggestions.push('Add the missing details above, or ask Bishop Technologies to check the PC for you.')
  } else {
    suggestions.push('This PC meets the published ' + (status === 'recommended' ? 'recommended' : 'minimum') + ' requirements.')
  }

  return { game, status, reasons, suggestions }
}
