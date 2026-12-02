// Marco de la app: barra inferior en el celular y columna lateral en pantallas grandes.
// Se piensa primero para el celular: la barra inferior queda al alcance del pulgar y la columna lateral
// aparece desde `md`. "Más" reúne lo que no entra en la barra (estadísticas, usuarios, cuenta).
import {
  Banknote, ChartPie, CreditCard, DatabaseBackup, Ellipsis, HandCoins, House, KeyRound, LogOut, Tags, Users,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';

// Secciones principales (van en la barra del celular)
const PRINCIPALES = [
  { a: '/', texto: 'Inicio', Icono: House, fin: true },
  { a: '/contado', texto: 'Débito/Efectivo', corto: 'Efectivo', Icono: Banknote },
  { a: '/tarjetas', texto: 'Tarjetas', Icono: CreditCard },
  { a: '/ingresos', texto: 'Ingresos', Icono: HandCoins },
];
// Secciones secundarias (en pantallas grandes van en la columna; en el celular, dentro de "Más")
const SECUNDARIAS = [
  { a: '/estadisticas', texto: 'Estadísticas', Icono: ChartPie },
  { a: '/catalogo', texto: 'Catálogo', Icono: Tags, soloAdmin: true },
  { a: '/usuarios', texto: 'Usuarios', Icono: Users, soloAdmin: true },
  { a: '/respaldos', texto: 'Respaldos', Icono: DatabaseBackup, soloAdmin: true },
];

const claseRail = ({ isActive }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[0.95rem] font-medium transition-colors ${
    isActive ? 'bg-primario/12 text-primario-fuerte' : 'text-tinta-suave hover:bg-linea/40 hover:text-tinta'
  }`;

const claseBarra = ({ isActive }) =>
  `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
    isActive ? 'text-primario-fuerte' : 'text-tinta-suave'
  }`;

export function Layout() {
  const { usuario, cerrarSesion } = useAuth();
  const navegar = useNavigate();
  const secundarias = SECUNDARIAS.filter((s) => !s.soloAdmin || usuario.rol === 'ADMIN');

  const salir = async () => {
    await cerrarSesion();
    navegar('/login', { replace: true });
  };

  return (
    <div className="marco-app min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      {/* Columna lateral (pantallas grandes) */}
      <aside className="no-imprimir sticky top-0 hidden h-dvh flex-col border-r border-linea bg-superficie p-4 md:flex">
        <p className="px-3 pb-5 pt-2 font-display text-2xl font-semibold tracking-tight">gastos</p>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {[...PRINCIPALES, ...secundarias].map(({ a, texto, Icono, fin }) => (
            <NavLink key={a} to={a} end={fin} className={claseRail}>
              <Icono className="size-5" aria-hidden="true" />{texto}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-linea pt-3">
          <p className="truncate px-3 pb-1 text-sm text-tinta-suave">{usuario.nombre}</p>
          <NavLink to="/cambiar-password" className={claseRail}>
            <KeyRound className="size-5" aria-hidden="true" />Cambiar contraseña
          </NavLink>
          <button type="button" onClick={salir} className={`${claseRail({ isActive: false })} w-full`}>
            <LogOut className="size-5" aria-hidden="true" />Salir
          </button>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-4xl px-4 pb-28 pt-6 md:px-8 md:pb-10 md:pt-10">
        <Outlet />
      </main>

      {/* Barra inferior (celular) */}
      <nav
        aria-label="Principal"
        className="no-imprimir fixed inset-x-0 bottom-0 z-10 flex border-t border-linea bg-superficie pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {PRINCIPALES.map(({ a, texto, corto, Icono, fin }) => (
          <NavLink key={a} to={a} end={fin} className={claseBarra}>
            <Icono className="size-6" aria-hidden="true" />{corto ?? texto}
          </NavLink>
        ))}
        <NavLink to="/mas" className={claseBarra}>
          <Ellipsis className="size-6" aria-hidden="true" />Más
        </NavLink>
      </nav>
    </div>
  );
}
