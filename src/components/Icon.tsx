// Íconos de la app (Lucide, SVG de línea). Reemplazan a los emoji para que se vean
// iguales en todos los celulares y combinen con el tema.
import {
  ArrowDownToLine, ArrowRightLeft, Baby, Banknote, BookOpen, Briefcase, Building2, Bus, Car, Circle, CircleHelp, Coffee,
  Coins, CreditCard, Dog, Dumbbell, Film, Fuel, Gamepad2, Gift, GraduationCap, HandCoins, Heart, House, Landmark, Laptop,
  Music, Package, PartyPopper, Pill, Plane, Receipt, Scale, Scissors, Shirt, ShoppingCart, Smartphone, Sparkles, Store,
  Tag, Target, Tv, UtensilsCrossed, Users, Wallet, Wrench, Zap, type LucideIcon, type LucideProps,
} from 'lucide-react';

/** Íconos que se pueden elegir para una categoría (clave guardada => componente). */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'carrito': ShoppingCart, 'cubiertos': UtensilsCrossed, 'cafe': Coffee, 'bus': Bus, 'auto': Car, 'gasolina': Fuel,
  'avion': Plane, 'casa': House, 'luz': Zap, 'celular': Smartphone, 'tv': Tv, 'pastilla': Pill, 'corazon': Heart,
  'libro': BookOpen, 'birrete': GraduationCap, 'fiesta': PartyPopper, 'cine': Film, 'musica': Music, 'juegos': Gamepad2,
  'polo': Shirt, 'tienda': Store, 'tijeras': Scissors, 'brillo': Sparkles, 'regalo': Gift, 'familia': Users,
  'bebe': Baby, 'mascota': Dog, 'banco': Landmark, 'recibo': Receipt, 'bowling': Target, 'pesas': Dumbbell,
  'herramienta': Wrench, 'edificio': Building2, 'caja': Package, 'maletin': Briefcase, 'laptop': Laptop,
  'recibido': ArrowDownToLine, 'monedas': Coins, 'billetes': Banknote, 'mano-monedas': HandCoins, 'billetera': Wallet,
  'tarjeta': CreditCard, 'etiqueta': Tag, 'otro': Circle,
};

// Emoji usados antes (datos ya guardados) => ícono equivalente. Así no hace falta migrar nada.
const EMOJI: Record<string, string> = {
  '🛒': 'carrito', '🍔': 'cubiertos', '🚌': 'bus', '🏠': 'casa', '📱': 'celular', '📺': 'tv', '💊': 'pastilla',
  '📚': 'libro', '🎉': 'fiesta', '👕': 'polo', '💈': 'tijeras', '🎁': 'regalo', '👨‍👩‍👧': 'familia', '🏦': 'banco',
  '🎳': 'bowling', '📦': 'caja', '💼': 'maletin', '🎊': 'fiesta', '🧑‍💻': 'laptop', '📥': 'recibido', '💰': 'monedas',
  '📌': 'etiqueta', '💳': 'tarjeta', '❔': 'otro',
};

export function categoryIcon(key?: string): LucideIcon | null {
  if (!key) return null;
  return CATEGORY_ICONS[key] ?? CATEGORY_ICONS[EMOJI[key] ?? ''] ?? null;
}

/**
 * Ícono de una categoría dentro de un círculo de color suave.
 * Si la categoría tiene un emoji que no conocemos (creado por el usuario), se muestra tal cual.
 */
export function CatIcon({ icon, size = 18, tone }: { icon?: string; size?: number; tone?: 'pos' | 'neutral' }) {
  const I = categoryIcon(icon);
  return (
    <span className={`cat-icon ${tone ?? ''}`} aria-hidden="true">
      {I ? <I size={size} strokeWidth={2} /> : icon ? <span className="cat-emoji">{icon}</span> : <CircleHelp size={size} />}
    </span>
  );
}

/** Ícono fijo para movimientos que no tienen categoría (transferencias, ajustes). */
export function TxKindIcon({ kind }: { kind: 'transferencia' | 'ajuste' }) {
  const I = kind === 'transferencia' ? ArrowRightLeft : Scale;
  return <span className="cat-icon neutral" aria-hidden="true"><I size={18} /></span>;
}

/** Ícono en línea junto a un texto (botones, menús). */
export function Ico({ as: I, size = 18, ...rest }: { as: LucideIcon } & LucideProps) {
  return <I size={size} strokeWidth={2} aria-hidden="true" className="ico" {...rest} />;
}
