import { House, PiggyBank, Plus, ReceiptText, Settings } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

const ITEMS: { to: string; label: string; icon: LucideIcon; end?: boolean; main?: boolean }[] = [
  { to: '/', label: 'Inicio', icon: House, end: true },
  { to: '/historial', label: 'Historial', icon: ReceiptText },
  { to: '/registrar', label: 'Registrar', icon: Plus, main: true },
  { to: '/ahorro', label: 'Ahorro', icon: PiggyBank },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav">
      {ITEMS.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `${isActive ? 'active' : ''} ${i.main ? 'main' : ''}`}>
          <span className="nav-icon"><i.icon size={i.main ? 26 : 22} strokeWidth={i.main ? 2.5 : 2} aria-hidden="true" /></span>
          <span className="nav-label">{i.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
