// Cambio de contraseña. Es obligatorio la primera vez (contraseña temporal) y voluntario después.
// Es una pantalla suelta, sin la navegación de la app: mientras la contraseña sea temporal no hay otra cosa
// disponible.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Aviso, Boton, Campo } from '../components/ui.jsx';
import { useAuth } from '../context/useAuth.js';
import { mensajeDeError } from '../utils/errores.js';

const MINIMO = 8;

export default function CambiarPassword() {
  const { usuario, cambiarPassword, cerrarSesion } = useAuth();
  const navegar = useNavigate();
  const obligatorio = usuario.debeCambiarPassword;
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Validaciones que no necesitan al servidor, para avisar mientras se escribe
  const errorNueva = nueva && nueva.length < MINIMO ? `Tiene que tener al menos ${MINIMO} caracteres` : null;
  const errorIgual = nueva && nueva === actual ? 'Tiene que ser distinta de la actual' : null;
  const errorRepetida = repetida && repetida !== nueva ? 'No coincide con la contraseña nueva' : null;
  const valido = actual && nueva.length >= MINIMO && !errorIgual && repetida === nueva;

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await cambiarPassword(actual, nueva);
      navegar('/', { replace: true });
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cambiar la contraseña. Probá de nuevo.'));
      setEnviando(false);
    }
  };

  const salir = async () => {
    navegar('/login', { replace: true, state: { desde: '/' } });
    await cerrarSesion();
  };

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-sm content-center gap-6 px-5 py-10">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          {obligatorio ? 'Elegí tu contraseña' : 'Cambiar contraseña'}
        </h1>
        <p className="mt-2 text-tinta-suave">
          {obligatorio
            ? 'La que tenés es temporal. Elegí una nueva para empezar a usar la app.'
            : 'Al cambiarla se cierran las demás sesiones abiertas.'}
        </p>
      </div>

      <form onSubmit={enviar} className="space-y-4" noValidate>
        {error && <Aviso>{error}</Aviso>}
        <Campo
          etiqueta={obligatorio ? 'Contraseña temporal' : 'Contraseña actual'}
          type="password"
          autoComplete="current-password"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
          required
        />
        <Campo
          etiqueta="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          error={errorNueva || errorIgual}
          ayuda={`Mínimo ${MINIMO} caracteres.`}
          required
        />
        <Campo
          etiqueta="Repetí la contraseña nueva"
          type="password"
          autoComplete="new-password"
          value={repetida}
          onChange={(e) => setRepetida(e.target.value)}
          error={errorRepetida}
          required
        />
        <Boton type="submit" cargando={enviando} disabled={!valido} className="w-full">
          Guardar contraseña
        </Boton>
      </form>

      {obligatorio ? (
        <button type="button" onClick={salir} className="justify-self-start text-sm text-tinta-suave underline underline-offset-4">
          Salir
        </button>
      ) : (
        <Link to="/" className="justify-self-start text-sm text-tinta-suave underline underline-offset-4">
          Volver
        </Link>
      )}
    </main>
  );
}
