// Controlador de usuarios: traduce HTTP ↔ servicio y deja la auditoría de cada acción de administración.
import * as servicio from '../services/usuariosService.js';
import { auditar } from '../utils/auditoria.js';

// Las respuestas con una contraseña temporal no deben quedar en ninguna caché del navegador ni de un proxy
const sinCache = (res) => res.set('Cache-Control', 'no-store');

// Datos comunes de la auditoría: quién lo hizo (el ADMIN de la sesión), desde dónde y sobre qué usuario.
// Solo se pasan id y nombre de usuario: nunca la contraseña temporal que trae la respuesta.
const quien = (req, usuario) => ({ actorId: req.usuario.id, ip: req.ip, usuarioId: usuario.id, username: usuario.username });

export async function listar(req, res) {
  res.json({ usuarios: await servicio.listar() });
}

export async function crear(req, res) {
  const resultado = await servicio.crear(req.body);
  auditar('USUARIO_CREADO', quien(req, resultado.usuario));
  sinCache(res);
  res.status(201).json(resultado);
}

export async function desactivar(req, res) {
  const usuario = await servicio.desactivar(req.params.id, req.usuario.id);
  auditar('USUARIO_DESACTIVADO', quien(req, usuario));
  res.json({ usuario });
}

export async function reactivar(req, res) {
  const usuario = await servicio.reactivar(req.params.id);
  auditar('USUARIO_REACTIVADO', quien(req, usuario));
  res.json({ usuario });
}

export async function blanquearPassword(req, res) {
  const resultado = await servicio.blanquearPassword(req.params.id);
  auditar('PASSWORD_BLANQUEADA', quien(req, resultado.usuario));
  sinCache(res);
  res.json(resultado);
}
