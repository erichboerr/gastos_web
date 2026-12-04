// Pantalla de ingreso. El mensaje de error es siempre el que manda el backend: credenciales inválidas
// responde igual para usuario inexistente, inactivo o contraseña mala (no revela cuál es).
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Aviso, Boton, Campo } from '../components/ui.jsx';
import { useAuth } from '../context/useAuth.js';
import { mensajeDeError } from '../utils/errores.js';

export default function Login() {
  const { usuario, cargando, errorRed, iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Si ya hay sesión, el login no tiene sentido
  if (!cargando && usuario) return <Navigate to={ubicacion.state?.desde ?? '/'} replace />;

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await iniciarSesion(username.trim(), password);
      navegar(ubicacion.state?.desde ?? '/', { replace: true });
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo iniciar sesión. Probá de nuevo.'));
      setEnviando(false);
    }
  };

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-sm content-center gap-8 px-5 py-10">
      <div>
        <h1 className="font-display text-5xl font-semibold tracking-tight">gastos</h1>
        <div className="regla-doble mt-3 w-16" />
        <p className="mt-4 text-tinta-suave">Las cuentas de la casa, en un solo lugar.</p>
      </div>

      <form onSubmit={enviar} className="space-y-4" noValidate>
        {(error || errorRed) && <Aviso>{error || errorRed}</Aviso>}
        <Campo
          etiqueta="Usuario"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <Campo
          etiqueta="Contraseña"
          name="password"
          type={verPassword ? 'text' : 'password'}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          derecha={(
            <button
              type="button"
              onClick={() => setVerPassword((v) => !v)}
              aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              className="grid size-10 place-items-center rounded-lg text-tinta-suave"
            >
              {verPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
            </button>
          )}
        />
        <Boton type="submit" cargando={enviando} className="w-full" disabled={!username.trim() || !password}>
          Entrar
        </Boton>
      </form>
    </main>
  );
}
