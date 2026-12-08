import { NavLink } from 'react-router-dom';

const ITEMS = [
  { to: '/', label: 'Inicio', icon: '🏠', end: true },
  { to: '/historial', label: 'Historial', icon: '📋' },
  { to: '/registrar', label: 'Registrar', icon: '+', main: true },
  { to: '/ahorro', label: 'Ahorro', icon: '🐷' },
  { to: '/ajustes', label: 'Ajustes', icon: '⚙️' },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav">
      {ITEMS.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `${isActive ? 'active' : ''} ${i.main ? 'main' : ''}`}>
          <span className="nav-icon">{i.icon}</span>
          <span className="nav-label">{i.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
