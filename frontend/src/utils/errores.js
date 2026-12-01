// Convierte un error de Axios en un mensaje para mostrar al usuario.
// El backend responde { error, codigo, detalles }: los `detalles` (uno por campo inválido) son lo más útil.
export function mensajeDeError(err, porDefecto = 'No se pudo completar la operación. Probá de nuevo.') {
  // Sin respuesta: el servidor no está accesible
  if (err?.isAxiosError && !err.response) {
    return 'No se pudo conectar con el servidor. Revisá que estés en la red de tu casa.';
  }
  const datos = err?.response?.data;
  if (Array.isArray(datos?.detalles) && datos.detalles.length) return datos.detalles.join('. ');
  return datos?.error || porDefecto;
}

export const codigoDeError = (err) => err?.response?.data?.codigo ?? null;
