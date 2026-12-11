import { ChartPie, House, PiggyBank, Plus, Settings } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

const ITEMS: { to: string; label: string; icon: LucideIcon; end?: boolean; main?: boolean; also?: string[] }[] = [
  { to: '/', label: 'Inicio', icon: House, end: true },
  { to: '/analisis', label: 'Gastos', icon: ChartPie, also: ['/historial'] },
  { to: '/registrar', label: 'Registrar', icon: Plus, main: true },
  { to: '/ahorro', label: 'Ahorro', icon: PiggyBank },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
];

export function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="bottom-nav">
      {ITEMS.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `${isActive || i.also?.some((p) => pathname.startsWith(p)) ? 'active' : ''} ${i.main ? 'main' : ''}`}>
          <span className="nav-icon"><i.icon size={i.main ? 26 : 22} strokeWidth={i.main ? 2.5 : 2} aria-hidden="true" /></span>
          <span className="nav-label">{i.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
