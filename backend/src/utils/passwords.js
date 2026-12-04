// Contraseñas temporales: las genera el servidor cuando el ADMIN crea o blanquea un usuario.
import { randomInt } from 'node:crypto';

// Sin caracteres que se confunden al leerlos o dictarlos (0/O, 1/l/I)
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// 12 caracteres con randomInt (criptográficamente seguro): ~68 bits de entropía
export function generarPasswordTemporal(largo = 12) {
  let resultado = '';
  for (let i = 0; i < largo; i++) resultado += ALFABETO[randomInt(ALFABETO.length)];
  return resultado;
}
