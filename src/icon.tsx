import { ArrowLeftRight, Banknote, Bus, Car, Clapperboard, Cpu, Gift, GraduationCap, HandCoins, HeartPulse, House, Laptop, PiggyBank, Repeat, Scale, Shirt, ShoppingBag, Smartphone, Store, Tag, Users, Utensils, type LucideIcon } from 'lucide-react'

// El primer patrón que coincide con el nombre decide el ícono y su color.
const RULES: [RegExp, LucideIcon, string][] = [
  [/inteligencia|\bia\b|chatgpt|claude|gemini/, Cpu, '#a99bff'], [/compu|laptop|\bpc\b/, Laptop, '#7fb0ff'],
  [/telefono|celular|internet|datos/, Smartphone, '#5fd0e6'], [/comida|super|almuerzo|cena|pupusa/, Utensils, '#ffb45e'], [/transporte|\bbus|pasaje|gasolina|uber/, Bus, '#74dcae'],
  [/moto|carro/, Car, '#74dcae'], [/casa|servicio|alquiler|luz|agua/, House, '#7fb0ff'], [/salud|medic|farmacia/, HeartPulse, '#ff8f9b'], [/estudio|universidad|curso|mensualidad/, GraduationCap, '#a99bff'],
  [/familia/, Users, '#ff9fd0'], [/ropa|personal/, Shirt, '#ff9fd0'], [/salida|antojo|cine/, Clapperboard, '#ffb45e'], [/suscrip|musica|netflix|spotify/, Repeat, '#a99bff'], [/compra/, ShoppingBag, '#ff9fd0'],
  [/salario|sueldo/, Banknote, '#74dcae'], [/aguinaldo|bono|regalo/, Gift, '#74dcae'], [/negocio|venta/, Store, '#74dcae'],
]
const KIND: Record<string, [LucideIcon, string]> = { transfer: [ArrowLeftRight, '#9aa6e8'], saving: [PiggyBank, '#5fd0e6'], withdraw: [PiggyBank, '#5fd0e6'], debt_pay: [Scale, '#ff8f9b'], debt_collect: [Scale, '#74dcae'], income: [HandCoins, '#74dcae'] }
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** `names` va del más específico al más general. */
export function CatIcon({ names, kind = '' }: { names: (string | undefined | null)[]; kind?: string }) {
  let hit: [LucideIcon, string] | undefined = kind === 'income' || kind === 'expense' ? undefined : KIND[kind]
  for (const n of names) if (!hit && n) { const r = RULES.find(x => x[0].test(plain(n))); if (r) hit = [r[1], r[2]] }
  const [I, h] = hit ?? KIND[kind] ?? [Tag, '#9aa6e8']
  return <span className="ic" style={{ '--h': h } as React.CSSProperties}><I size={20} aria-hidden /></span>
}
