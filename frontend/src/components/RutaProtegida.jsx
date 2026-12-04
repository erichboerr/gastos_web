// Guarda de rutas. Se usa como ruta "padre": deja pasar a sus hijas solo si hay sesión.
//   · sin sesión                      → /login (recordando a dónde quería ir)
//   · contraseña temporal sin cambiar → /cambiar-password (nada más está disponible hasta cambiarla)
//   · `rol` indicado y no coincide    → aviso de falta de permiso (el backend igual responde 403)
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { Cargando } from './Cargando.jsx';

export function SinPermiso() {
  return (
    <div className="mx-auto max-w-md py-16">
      <h1 className="font-display text-2xl font-semibold">No tenés permiso para ver esto</h1>
      <p className="mt-2 text-tinta-suave">Esta pantalla es solo para administradores.</p>
      <Link to="/" className="mt-6 inline-block font-semibold text-primario underline underline-offset-4">
        Volver al inicio
      </Link>
    </div>
  );
}

export function RutaProtegida({ rol }) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();

  if (cargando) return <Cargando />;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  if (usuario.debeCambiarPassword && ubicacion.pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />;
  }
  if (rol && usuario.rol !== rol) return <SinPermiso />;
  return <Outlet />;
}
