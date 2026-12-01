// Llamadas a /api/usuarios (solo ADMIN). Devuelven datos; el estado lo maneja la pantalla.
import { cliente } from './cliente.js';

export const listarUsuarios = async () => (await cliente.get('/usuarios')).data.usuarios;

// Devuelve { usuario, passwordTemporal }: la contraseña se muestra UNA sola vez
export const crearUsuario = async (datos) => (await cliente.post('/usuarios', datos)).data;

export const desactivarUsuario = async (id) => (await cliente.post(`/usuarios/${id}/desactivar`)).data.usuario;

export const reactivarUsuario = async (id) => (await cliente.post(`/usuarios/${id}/reactivar`)).data.usuario;

// Devuelve { usuario, passwordTemporal }
export const blanquearPassword = async (id) => (await cliente.post(`/usuarios/${id}/blanquear-password`)).data;
