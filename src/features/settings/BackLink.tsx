import { Link } from 'react-router-dom';

export function BackLink({ to = '/ajustes', label = 'Ajustes' }: { to?: string; label?: string }) {
  return <Link to={to} className="back-link">‹ {label}</Link>;
}
