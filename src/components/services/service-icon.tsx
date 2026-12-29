import {
  CalendarClock,
  ClipboardCheck,
  Clock,
  Cpu,
  Download,
  Gamepad2,
  Gauge,
  HardDrive,
  Home,
  Laptop,
  Monitor,
  Rocket,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Thermometer,
  Truck,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  wrench: Wrench,
  gamepad: Gamepad2,
  zap: Zap,
  monitor: Monitor,
  laptop: Laptop,
  download: Download,
  stethoscope: Stethoscope,
  'hard-drive': HardDrive,
  cpu: Cpu,
  thermometer: Thermometer,
  clock: Clock,
  truck: Truck,
  clipboard: ClipboardCheck,
  calendar: CalendarClock,
  rocket: Rocket,
  gauge: Gauge,
  shield: ShieldCheck,
  home: Home,
}

export function ServiceIcon({ name, size = 18, className = '' }: { name: string; size?: number; className?: string }) {
  const Icon = ICONS[name] ?? Wrench
  return <Icon size={size} className={className} aria-hidden="true" strokeWidth={1.7} />
}
