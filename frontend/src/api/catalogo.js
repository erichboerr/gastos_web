// Llamadas al catálogo compartido: categorías y comercios.
// Leer y crear comercios puede cualquier usuario; el resto es solo del ADMIN (el backend lo exige).
import { cliente } from './cliente.js';

export const listarCategorias = async () => (await cliente.get('/categorias')).data.categorias;
export const crearCategoria = async (nombre) => (await cliente.post('/categorias', { nombre })).data.categoria;
export const renombrarCategoria = async (id, nombre) =>
  (await cliente.patch(`/categorias/${id}`, { nombre })).data.categoria;
export const eliminarCategoria = async (id) => { await cliente.delete(`/categorias/${id}`); };

// `incluirBajas` solo tiene efecto para el ADMIN
export const listarComercios = async ({ q = '', incluirBajas = false } = {}) => {
  const params = {};
  if (q) params.q = q;
  if (incluirBajas) params.incluirBajas = true;
  return (await cliente.get('/comercios', { params })).data.comercios;
};

// Devuelve { comercio, creado }: si el nombre ya existía, `creado` es false y viene el existente
// `categoriaId` es opcional (null = «Sin categoría»; el ADMIN la asigna después)
export const crearComercio = async (nombre, categoriaId = null) =>
  (await cliente.post('/comercios', { nombre, categoriaId })).data;
export const modificarComercio = async (id, cambios) => (await cliente.patch(`/comercios/${id}`, cambios)).data.comercio;
export const darDeBajaComercio = async (id) => (await cliente.post(`/comercios/${id}/baja`)).data.comercio;
export const reactivarComercio = async (id) => (await cliente.post(`/comercios/${id}/reactivar`)).data.comercio;
export const eliminarComercio = async (id) => { await cliente.delete(`/comercios/${id}`); };
