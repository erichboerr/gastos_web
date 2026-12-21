// "Más": lo que no entra en la barra inferior del celular (en pantallas grandes está en la columna lateral).
import { ChartPie, DatabaseBackup, KeyRound, LogOut, PiggyBank, Scale, Tags, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Encabezado } from '../components/ui.jsx';
import { useAuth } from '../context/useAuth.js';

const fila = 'flex min-h-14 w-full items-center gap-3 border-b border-linea px-1 text-left text-base';

export default function Mas() {
  const { usuario, cerrarSesion } = useAuth();
  const navegar = useNavigate();

  const salir = async () => {
    navegar('/login', { replace: true, state: { desde: '/' } });
    await cerrarSesion();
  };

  return (
    <>
      <Encabezado titulo="Más" />
      <p className="mb-2 text-sm text-tinta-suave">Sesión de {usuario.nombre}</p>
      <nav aria-label="Más opciones">
        <Link to="/ahorro" className={fila}><PiggyBank className="size-5 text-primario" aria-hidden="true" />Caja de ahorro</Link>
        <Link to="/estadisticas" className={fila}><ChartPie className="size-5 text-primario" aria-hidden="true" />Estadísticas</Link>
        <Link to="/etiquetas" className={fila}><Scale className="size-5 text-primario" aria-hidden="true" />Cuentas por etiqueta</Link>
        {usuario.rol === 'ADMIN' && (
          <>
            <Link to="/catalogo" className={fila}><Tags className="size-5 text-primario" aria-hidden="true" />Catálogo</Link>
            <Link to="/usuarios" className={fila}><Users className="size-5 text-primario" aria-hidden="true" />Usuarios</Link>
            <Link to="/respaldos" className={fila}><DatabaseBackup className="size-5 text-primario" aria-hidden="true" />Respaldos</Link>
          </>
        )}
        <Link to="/cambiar-password" className={fila}><KeyRound className="size-5 text-primario" aria-hidden="true" />Cambiar contraseña</Link>
        <button type="button" onClick={salir} className={fila}><LogOut className="size-5 text-primario" aria-hidden="true" />Salir</button>
      </nav>
    </>
  );
}
