// Administración de usuarios (solo ADMIN): lista, alta, desactivar/reactivar y blanqueo de contraseña.
// El servidor genera la contraseña temporal y la devuelve UNA sola vez: se muestra en un diálogo para
// copiarla y entregársela a la persona. Después no hay forma de volver a verla (solo blanquear otra).
import { Check, Copy, KeyRound, Plus, UserCheck, UserX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/usuarios.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import { Aviso, Boton, Campo, Encabezado, Marca } from '../components/ui.jsx';
import { useAuth } from '../context/useAuth.js';
import { mensajeDeError } from '../utils/errores.js';
import { copiarTexto } from '../utils/portapapeles.js';

const PATRON_USUARIO = /^[a-zA-Z0-9._-]{3,30}$/;

// Formulario de alta
function FormularioNuevo({ onCerrar, onCreado }) {
  const [username, setUsername] = useState('');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const errorUsuario = username && !PATRON_USUARIO.test(username)
    ? '3 a 30 caracteres: letras, números, punto, guion o guion bajo' : null;

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      onCreado(await api.crearUsuario({ username: username.trim(), nombre: nombre.trim() }));
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo
        etiqueta="Nombre"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        autoComplete="off"
        required
      />
      <Campo
        etiqueta="Usuario"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        error={errorUsuario}
        ayuda="Con este nombre va a entrar a la app."
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        required
      />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando} disabled={!nombre.trim() || !PATRON_USUARIO.test(username)}>
          Crear usuario
        </Boton>
      </div>
    </form>
  );
}

// Muestra la contraseña temporal una sola vez
function ContrasenaTemporal({ datos, onCerrar }) {
  const [copiada, setCopiada] = useState(false);
  const copiar = async () => setCopiada(await copiarTexto(datos.passwordTemporal));

  return (
    <>
      <p className="text-tinta-suave">
        Contraseña temporal de <strong className="text-tinta">{datos.usuario.nombre}</strong> (usuario{' '}
        <strong className="text-tinta">{datos.usuario.username}</strong>). Tiene que cambiarla en su primer ingreso.
      </p>
      <div className="flex items-center gap-2 rounded-lg border border-linea bg-papel p-3">
        <code className="flex-1 select-all break-all font-mono text-lg tracking-wide" data-testid="password-temporal">
          {datos.passwordTemporal}
        </code>
        <Boton variante="secundario" chico onClick={copiar} aria-label="Copiar contraseña">
          {copiada ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copiada ? 'Copiada' : 'Copiar'}
        </Boton>
      </div>
      <Aviso tipo="info">Se muestra una sola vez. Anotala o copiala ahora: después no se puede volver a ver.</Aviso>
      <div className="flex justify-end">
        <Boton onClick={onCerrar}>Listo</Boton>
      </div>
    </>
  );
}

export default function Usuarios() {
  const { usuario: yo } = useAuth();
  const [usuarios, setUsuarios] = useState(null);
  const [error, setError] = useState(null);
  const [nuevo, setNuevo] = useState(false);
  const [temporal, setTemporal] = useState(null);   // { usuario, passwordTemporal }
  const [confirmar, setConfirmar] = useState(null); // { tipo: 'desactivar' | 'blanquear', usuario }

  const cargar = useCallback(async () => {
    try {
      setUsuarios(await api.listarUsuarios());
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  // Reemplaza un usuario de la lista por su versión actualizada
  const actualizar = (u) => setUsuarios((lista) => lista.map((x) => (x.id === u.id ? u : x)));

  const reactivar = async (u) => {
    try {
      actualizar(await api.reactivarUsuario(u.id));
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  const alCrear = (resultado) => {
    setNuevo(false);
    setTemporal(resultado);
    cargar();
  };

  const desactivar = async () => actualizar(await api.desactivarUsuario(confirmar.usuario.id));
  const blanquear = async () => {
    const resultado = await api.blanquearPassword(confirmar.usuario.id);
    actualizar(resultado.usuario);
    setTemporal(resultado);
  };

  return (
    <>
      <Encabezado titulo="Usuarios">
        <Boton chico onClick={() => setNuevo(true)}><Plus className="size-4" aria-hidden="true" />Nuevo usuario</Boton>
      </Encabezado>

      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      {!usuarios && !error && <p role="status" className="text-tinta-suave">Cargando usuarios…</p>}

      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie">
        {usuarios?.map((u) => {
          const esYo = u.id === yo.id;
          return (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={`font-semibold ${u.activo ? '' : 'text-tinta-suave line-through'}`}>{u.nombre}</span>
                  {u.rol === 'ADMIN' && <Marca tono="primario">Administrador</Marca>}
                  {!u.activo && <Marca tono="alerta">Inactivo</Marca>}
                  {u.activo && u.debeCambiarPassword && <Marca tono="aviso">Contraseña por cambiar</Marca>}
                </p>
                <p className="text-sm text-tinta-suave">{u.username}</p>
              </div>
              {!esYo && (
                <div className="flex gap-2">
                  {u.activo ? (
                    <>
                      <Boton variante="secundario" chico onClick={() => setConfirmar({ tipo: 'blanquear', usuario: u })}>
                        <KeyRound className="size-4" aria-hidden="true" />Blanquear contraseña
                      </Boton>
                      <Boton variante="secundario" chico onClick={() => setConfirmar({ tipo: 'desactivar', usuario: u })}>
                        <UserX className="size-4" aria-hidden="true" />Desactivar
                      </Boton>
                    </>
                  ) : (
                    <Boton variante="secundario" chico onClick={() => reactivar(u)}>
                      <UserCheck className="size-4" aria-hidden="true" />Reactivar
                    </Boton>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {usuarios?.length === 0 && <p className="text-tinta-suave">Todavía no hay usuarios.</p>}

      <Dialogo abierto={nuevo} onCerrar={() => setNuevo(false)} titulo="Nuevo usuario">
        <FormularioNuevo onCerrar={() => setNuevo(false)} onCreado={alCrear} />
      </Dialogo>

      <Dialogo abierto={!!temporal} onCerrar={() => setTemporal(null)} titulo="Contraseña temporal">
        {temporal && <ContrasenaTemporal datos={temporal} onCerrar={() => setTemporal(null)} />}
      </Dialogo>

      <Confirmar
        abierto={confirmar?.tipo === 'desactivar'}
        titulo="Desactivar usuario"
        texto={`${confirmar?.usuario.nombre} no va a poder entrar y se cierran sus sesiones abiertas. Sus datos se conservan y lo podés reactivar cuando quieras.`}
        etiqueta="Desactivar"
        peligro
        alConfirmar={desactivar}
        onCerrar={() => setConfirmar(null)}
        mensajeError={mensajeDeError}
      />
      <Confirmar
        abierto={confirmar?.tipo === 'blanquear'}
        titulo="Blanquear contraseña"
        texto={`Se genera una contraseña temporal nueva para ${confirmar?.usuario.nombre}, que tendrá que cambiarla al entrar. Se cierran sus sesiones abiertas.`}
        etiqueta="Blanquear"
        alConfirmar={blanquear}
        onCerrar={() => setConfirmar(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
