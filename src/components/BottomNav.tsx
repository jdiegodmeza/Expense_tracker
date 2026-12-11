import { CalendarClock, ChartPie, House, PiggyBank, Plus, ReceiptText, Settings, Wallet } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

// En escritorio (CSS) la barra se vuelve un menú lateral; los ítems `desk` solo se ven ahí.
const ITEMS: { to: string; label: string; icon: LucideIcon; end?: boolean; main?: boolean; also?: string[]; desk?: boolean }[] = [
  { to: '/', label: 'Inicio', icon: House, end: true },
  { to: '/analisis', label: 'Gastos', icon: ChartPie, also: ['/historial'] },
  { to: '/historial', label: 'Movimientos', icon: ReceiptText, desk: true },
  { to: '/pagos', label: 'Pagos recurrentes', icon: CalendarClock, desk: true },
  { to: '/registrar', label: 'Registrar', icon: Plus, main: true },
  { to: '/ahorro', label: 'Ahorro', icon: PiggyBank },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
];

export function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="bottom-nav">
      <div className="nav-brand"><Wallet size={22} aria-hidden="true" /> Mis Finanzas</div>
      {ITEMS.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `${isActive ? 'active' : i.also?.some((p) => pathname.startsWith(p)) ? 'active also' : ''} ${i.main ? 'main' : ''} ${i.desk ? 'desk' : ''}`}>
          <span className="nav-icon"><i.icon size={i.main ? 26 : 22} strokeWidth={i.main ? 2.5 : 2} aria-hidden="true" /></span>
          <span className="nav-label">{i.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
