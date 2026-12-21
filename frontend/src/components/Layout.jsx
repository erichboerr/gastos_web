// Marco de la app: barra inferior en el celular y columna lateral en pantallas grandes.
// Se piensa primero para el celular: la barra inferior queda al alcance del pulgar y la columna lateral
// aparece desde `md`. "Más" reúne lo que no entra en la barra (estadísticas, usuarios, cuenta).
// La columna lateral se puede contraer a una tira de íconos (útil con dos ventanas lado a lado); la
// elección se recuerda en este navegador.
import {
  Banknote, ChartPie, CreditCard, DatabaseBackup, Ellipsis, HandCoins, House, KeyRound, LogOut, PanelLeftClose,
  PanelLeftOpen, PiggyBank, Scale, Tags, Users,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { BotonTema } from './BotonTema.jsx';

// Secciones principales (van en la barra del celular)
const PRINCIPALES = [
  { a: '/', texto: 'Inicio', Icono: House, fin: true },
  { a: '/contado', texto: 'Débito/Efectivo', corto: 'Efectivo', Icono: Banknote },
  { a: '/tarjetas', texto: 'Tarjetas', Icono: CreditCard },
  { a: '/ingresos', texto: 'Ingresos', Icono: HandCoins },
];
// Secciones secundarias (en pantallas grandes van en la columna; en el celular, dentro de "Más")
const SECUNDARIAS = [
  { a: '/ahorro', texto: 'Caja de ahorro', corto: 'Ahorro', Icono: PiggyBank },
  { a: '/estadisticas', texto: 'Estadísticas', Icono: ChartPie },
  { a: '/etiquetas', texto: 'Cuentas por etiqueta', corto: 'Cuentas', Icono: Scale },
  { a: '/catalogo', texto: 'Catálogo', Icono: Tags, soloAdmin: true },
  { a: '/usuarios', texto: 'Usuarios', Icono: Users, soloAdmin: true },
  { a: '/respaldos', texto: 'Respaldos', Icono: DatabaseBackup, soloAdmin: true },
];

// Clave donde se recuerda si la columna lateral está contraída ('si' | 'no')
const CLAVE_CONTRAIDA = 'gastos.menuContraido';
// Ancho (px) por debajo del cual, sin una elección guardada, la columna arranca contraída
const ANCHO_PARA_CONTRAER = 1024;

// Lee la preferencia guardada; si no hay (o el navegador no deja leer), decide por el ancho de la ventana
function leerContraida() {
  try {
    const guardado = localStorage.getItem(CLAVE_CONTRAIDA);
    if (guardado === 'si') return true;
    if (guardado === 'no') return false;
  } catch {
    // Sin almacenamiento (ventana privada o bloqueado): se usa el valor por defecto
  }
  return window.innerWidth < ANCHO_PARA_CONTRAER;
}

// Clases de un enlace de la columna: con la columna contraída queda solo el ícono, centrado
const claseRail = (contraida) => ({ isActive }) =>
  `flex items-center rounded-lg py-2.5 text-[0.95rem] font-medium transition-colors ${
    contraida ? 'justify-center px-0' : 'gap-3 px-3'
  } ${isActive ? 'bg-primario/12 text-primario-fuerte' : 'text-tinta-suave hover:bg-linea/40 hover:text-tinta'}`;

const claseBarra = ({ isActive }) =>
  `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
    isActive ? 'text-primario-fuerte' : 'text-tinta-suave'
  }`;

export function Layout() {
  const { usuario, cerrarSesion } = useAuth();
  const navegar = useNavigate();
  // El inicio es más ancho: sus cards van de a dos por fila desde tablet; el resto mantiene su ancho de lectura
  const enInicio = useLocation().pathname === '/';
  const secundarias = SECUNDARIAS.filter((s) => !s.soloAdmin || usuario.rol === 'ADMIN');
  const [contraida, setContraida] = useState(leerContraida);
  const rail = claseRail(contraida);

  // Alterna la columna y guarda la elección (si el navegador no deja guardar, igual funciona en esta sesión)
  const alternar = () => {
    const nueva = !contraida;
    setContraida(nueva);
    try {
      localStorage.setItem(CLAVE_CONTRAIDA, nueva ? 'si' : 'no');
    } catch {
      // Sin almacenamiento: no se recuerda para la próxima vez
    }
  };
  // Con la columna contraída el texto se oculta a la vista pero lo sigue leyendo el lector de pantalla
  const textoDe = (texto) => <span className={contraida ? 'sr-only' : ''}>{texto}</span>;
  // Ayuda emergente con el nombre cuando solo se ven los íconos
  const ayuda = (texto) => (contraida ? texto : undefined);

  const salir = async () => {
    navegar('/login', { replace: true, state: { desde: '/' } });
    await cerrarSesion();
  };

  return (
    <div
      className={`marco-app min-h-dvh md:grid motion-reduce:transition-none md:transition-[grid-template-columns] md:duration-200 ${
        contraida ? 'md:grid-cols-[4.5rem_1fr]' : 'md:grid-cols-[15rem_1fr]'
      }`}
    >
      {/* Columna lateral (pantallas grandes); se puede contraer a solo íconos */}
      <aside
        className={`no-imprimir sticky top-0 hidden h-dvh min-w-0 flex-col overflow-y-auto border-r border-linea bg-superficie md:flex ${
          contraida ? 'p-2' : 'p-4'
        }`}
      >
        <div className={`flex items-center pb-4 pt-1 ${contraida ? 'justify-center' : 'justify-between pl-3'}`}>
          {!contraida && <p className="font-display text-2xl font-semibold tracking-tight">gastos</p>}
          <button
            type="button"
            onClick={alternar}
            aria-expanded={!contraida}
            aria-label={contraida ? 'Expandir el menú lateral' : 'Contraer el menú lateral'}
            title={contraida ? 'Expandir el menú' : 'Contraer el menú'}
            className="grid size-10 place-items-center rounded-lg text-tinta-suave transition-colors hover:bg-linea/40 hover:text-tinta"
          >
            {contraida
              ? <PanelLeftOpen className="size-5" aria-hidden="true" />
              : <PanelLeftClose className="size-5" aria-hidden="true" />}
          </button>
        </div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {[...PRINCIPALES, ...secundarias].map(({ a, texto, Icono, fin }) => (
            <NavLink key={a} to={a} end={fin} className={rail} title={ayuda(texto)}>
              <Icono className="size-5 shrink-0" aria-hidden="true" />{textoDe(texto)}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-linea pt-3">
          {!contraida && <p className="truncate px-3 pb-1 text-sm text-tinta-suave">{usuario.nombre}</p>}
          <NavLink to="/cambiar-password" className={rail} title={ayuda('Cambiar contraseña')}>
            <KeyRound className="size-5 shrink-0" aria-hidden="true" />{textoDe('Cambiar contraseña')}
          </NavLink>
          <button type="button" onClick={salir} title={ayuda('Salir')} className={`${rail({ isActive: false })} w-full`}>
            <LogOut className="size-5 shrink-0" aria-hidden="true" />{textoDe('Salir')}
          </button>
        </div>
      </aside>

      <main className={`mx-auto w-full px-4 pb-28 pt-6 md:px-8 md:pb-10 md:pt-10 ${enInicio ? 'max-w-6xl' : 'max-w-4xl'}`}>
        {/* Interruptor de tema, arriba a la derecha */}
        <div className="no-imprimir -mt-2 mb-2 flex justify-end md:-mt-4">
          <BotonTema />
        </div>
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
