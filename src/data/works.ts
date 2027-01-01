import type { ComponentType } from 'react'
import {
  Bot,
  FileText,
  Gauge,
  Globe2,
  HardDrive,
  Heart,
  ShoppingBag,
  Sparkles,
  Store,
  Wrench,
} from 'lucide-react'
import type { DictKey } from '../lib/i18n'

export type SoftwareCategory = 'business' | 'personal' | 'automation'
export type RepairCategory = 'hardware' | 'diagnostics' | 'upgrades'
export type WorkCategory = SoftwareCategory | RepairCategory
export type WorkStatus = 'project' | 'demo' | 'sample'

export interface WorkItem {
  /** stable id — used as React key and deep-link anchor fragment */
  id: string
  kind: 'software' | 'repair'
  category: WorkCategory
  status: WorkStatus
  icon: ComponentType<{ size?: number | string; strokeWidth?: number | string }>
  /** placeholder gradient (deep → accent) shown when no screenshot exists */
  gradient: [string, string]
  /** optional real screenshot/demo image */
  image?: string
  imageAlt: DictKey
  title: DictKey
  body: DictKey
  detail: DictKey
  tags: DictKey[]
  /** optional working demo/live link — omit when unverified */
  demoUrl?: string
  url?: string
  /** Home-card secondary CTA destination (service deep link or repair anchor) */
  explore?: string
  /** Verified live project/demo URL for the Home "View Work" action.
      Omit when unverified — the card then opens the preview dialog. */
  workUrl?: string
}

export const CATEGORY_LABEL_KEYS: Record<WorkCategory, DictKey> = {
  business: 'software.filterBusiness',
  personal: 'software.filterPersonal',
  automation: 'software.filterAutomation',
  hardware: 'works.catHardware',
  diagnostics: 'works.catDiagnostics',
  upgrades: 'works.catUpgrades',
}

export const STATUS_LABEL_KEYS: Record<WorkStatus, DictKey> = {
  project: 'works.statusProject',
  demo: 'works.statusDemo',
  sample: 'works.statusSample',
}

/*
 * Starter catalog. Software examples marked Demo/Sample are illustrative
 * mockups of the services we sell (no live URLs exist in the repo yet, so
 * none are linked). Repair entries are illustrative jobs, labelled Sample.
 * VIKKA is included from the approved starter list as a Demo item —
 * replace its placeholder with approved screenshots/branding when available.
 */
export const WORKS: WorkItem[] = [
  {
    id: 'vikka-marketplace',
    kind: 'software',
    category: 'business',
    status: 'demo',
    icon: ShoppingBag,
    gradient: ['#059669', '#10b981'],
    imageAlt: 'works.vikkaAlt',
    title: 'works.vikkaTitle',
    body: 'works.vikkaBody',
    detail: 'works.vikkaDetail',
    tags: ['works.vikkaTag1', 'works.vikkaTag2'],
    explore: '/software?category=business#business-websites',
    workUrl: 'https://vikka.pages.dev/',
  },
  {
    id: 'retail-pos-demo',
    kind: 'software',
    category: 'business',
    status: 'demo',
    icon: Store,
    gradient: ['#0f766e', '#12a594'],
    imageAlt: 'works.posAlt',
    title: 'works.posTitle',
    body: 'works.posBody',
    detail: 'works.posDetail',
    tags: ['works.posTag1', 'works.posTag2', 'works.posTag3'],
    explore: '/software?category=business#custom-pos',
  },
  {
    id: 'business-website-demo',
    kind: 'software',
    category: 'business',
    status: 'demo',
    icon: Globe2,
    gradient: ['#0b5f58', '#0f766e'],
    imageAlt: 'works.webAlt',
    title: 'works.webTitle',
    body: 'works.webBody',
    detail: 'works.webDetail',
    tags: ['works.webTag1', 'works.webTag2', 'works.webTag3'],
    explore: '/software?category=business#business-websites',
  },
  {
    id: 'wedding-invitation-demo',
    kind: 'software',
    category: 'personal',
    status: 'sample',
    icon: Heart,
    gradient: ['#6d4cb3', '#8b6fd6'],
    imageAlt: 'works.weddingAlt',
    title: 'works.weddingTitle',
    body: 'works.weddingBody',
    detail: 'works.weddingDetail',
    tags: ['works.weddingTag1', 'works.weddingTag2'],
    explore: '/software?category=personal#wedding-invitations',
  },
  {
    id: 'cv-bio-card-demo',
    kind: 'software',
    category: 'personal',
    status: 'demo',
    icon: FileText,
    gradient: ['#58389a', '#6d4cb3'],
    imageAlt: 'works.cvAlt',
    title: 'works.cvTitle',
    body: 'works.cvBody',
    detail: 'works.cvDetail',
    tags: ['works.cvTag1', 'works.cvTag2'],
    explore: '/software?category=personal#portfolios-bio-cards',
  },
  {
    id: 'whatsapp-chatbot-demo',
    kind: 'software',
    category: 'automation',
    status: 'demo',
    icon: Bot,
    gradient: ['#2459b3', '#3d7bd6'],
    imageAlt: 'works.botAlt',
    title: 'works.botTitle',
    body: 'works.botBody',
    detail: 'works.botDetail',
    tags: ['works.botTag1', 'works.botTag2'],
    explore: '/software?category=automation#whatsapp-chatbots',
  },
  {
    id: 'ai-smart-replies-sample',
    kind: 'software',
    category: 'automation',
    status: 'sample',
    icon: Sparkles,
    gradient: ['#1d4690', '#2459b3'],
    imageAlt: 'works.aiAlt',
    title: 'works.aiTitle',
    body: 'works.aiBody',
    detail: 'works.aiDetail',
    tags: ['works.aiTag1', 'works.aiTag2'],
    explore: '/software?category=automation#ai-workflows',
  },
  {
    id: 'pc-diagnostic-sample',
    kind: 'repair',
    category: 'diagnostics',
    status: 'sample',
    icon: Gauge,
    gradient: ['#047857', '#10b981'],
    imageAlt: 'works.diagAlt',
    title: 'works.diagTitle',
    body: 'works.diagBody',
    detail: 'works.diagDetail',
    tags: ['works.diagTag1', 'works.diagTag2'],
    explore: '/repair#work-pc-diagnostic-sample',
  },
  {
    id: 'ssd-upgrade-sample',
    kind: 'repair',
    category: 'upgrades',
    status: 'sample',
    icon: HardDrive,
    gradient: ['#065f46', '#059669'],
    imageAlt: 'works.ssdAlt',
    title: 'works.ssdTitle',
    body: 'works.ssdBody',
    detail: 'works.ssdDetail',
    tags: ['works.ssdTag1', 'works.ssdTag2'],
    explore: '/repair#work-ssd-upgrade-sample',
  },
  {
    id: 'laptop-hardware-repair-sample',
    kind: 'repair',
    category: 'hardware',
    status: 'sample',
    icon: Wrench,
    gradient: ['#13221f', '#1b5e4b'],
    imageAlt: 'works.hwAlt',
    title: 'works.hwTitle',
    body: 'works.hwBody',
    detail: 'works.hwDetail',
    tags: ['works.hwTag1', 'works.hwTag2'],
    explore: '/repair#work-laptop-hardware-repair-sample',
  },
]

export const softwareWorks = WORKS.filter((w) => w.kind === 'software')
export const repairWorks = WORKS.filter((w) => w.kind === 'repair')

export type WorkFilterValue =
  | 'all'
  | SoftwareCategory
  | RepairCategory
  | 'repairs'

export function workMatches(item: WorkItem, filter: WorkFilterValue): boolean {
  if (filter === 'all') return true
  if (filter === 'repairs') return item.kind === 'repair'
  return item.category === filter
}
