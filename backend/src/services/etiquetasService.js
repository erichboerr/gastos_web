// Etiquetas: marcas propias de cada usuario para egresos e ingresos de una persona (ej.: «LUCÍA»).
// Sirven para resaltar en pantalla y para la CUENTA CORRIENTE con esa persona:
//   gastos (lo que se gastó con la tarjeta/efectivo del usuario) − ingresos (lo que la persona ya le dio)
//   saldo > 0  → la persona le debe al usuario;  saldo < 0 → hay saldo a favor de la persona.
// Toda consulta se filtra por el usuario de la sesión: una etiqueta ajena responde 404.
import { QueryTypes, UniqueConstraintError, col, fn } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { Etiqueta } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { conflicto, noEncontrado } from '../utils/errores.js';
import { mesDeFecha, sumarMeses } from '../utils/fechas.js';
import { normalizarNombre } from '../utils/texto.js';

const vista = (e) => ({ id: e.id, nombre: e.nombre, color: e.color, habilitado: e.habilitado });

// Busca una etiqueta del usuario o responde 404. La usan también los servicios de egresos e ingresos.
export async function buscarPropia(id, usuarioId) {
  const etiqueta = await Etiqueta.findOne({ where: { id, usuarioId } });
  if (!etiqueta) throw noEncontrado('Etiqueta no encontrada');
  return etiqueta;
}

// Para asignar una etiqueta a un movimiento: tiene que ser del usuario y no estar dada de baja.
// `null` o `undefined` significan «sin etiqueta» y no se valida nada.
export async function exigirUsable(etiquetaId, usuarioId) {
  if (etiquetaId === null || etiquetaId === undefined) return;
  const etiqueta = await buscarPropia(etiquetaId, usuarioId);
  if (!etiqueta.habilitado) {
    throw conflicto('La etiqueta está dada de baja: reactivala para usarla', 'ETIQUETA_DE_BAJA');
  }
}

// El nombre es único por usuario. Si choca con una dada de baja, se avisa que puede reactivarla.
async function errorDeNombreRepetido(usuarioId, nombre) {
  const existente = await Etiqueta.findOne({ where: { usuarioId, nombre } });
  if (existente && !existente.habilitado) {
    return conflicto('Ya tenés una etiqueta con ese nombre dada de baja: podés reactivarla', 'ETIQUETA_DE_BAJA');
  }
  return conflicto('Ya tenés una etiqueta con ese nombre', 'ETIQUETA_EXISTENTE');
}

export async function listar(usuarioId, { incluirBajas } = {}) {
  const where = { usuarioId };
  if (!incluirBajas) where.habilitado = true;
  const etiquetas = await Etiqueta.findAll({ where, order: [[fn('lower', col('nombre')), 'ASC'], ['id', 'ASC']] });
  return etiquetas.map(vista);
}

export async function obtener(id, usuarioId) {
  return vista(await buscarPropia(id, usuarioId));
}

export async function crear(usuarioId, { nombre, color }) {
  const nombreNormal = normalizarNombre(nombre);
  try {
    const etiqueta = await Etiqueta.create({ usuarioId, nombre: nombreNormal, ...(color && { color }) });
    return vista(await etiqueta.reload());
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw await errorDeNombreRepetido(usuarioId, nombreNormal);
    throw err;
  }
}

export async function modificar(id, usuarioId, { nombre, color }) {
  const etiqueta = await buscarPropia(id, usuarioId);
  const cambios = {};
  if (nombre !== undefined) cambios.nombre = normalizarNombre(nombre);
  if (color !== undefined) cambios.color = color;
  try {
    await etiqueta.update(cambios);
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw await errorDeNombreRepetido(usuarioId, cambios.nombre);
    throw err;
  }
  return vista(etiqueta);
}

// Baja y reactivación son idempotentes. La baja no toca los movimientos ya etiquetados.
export async function cambiarHabilitada(id, usuarioId, habilitado) {
  const etiqueta = await buscarPropia(id, usuarioId);
  await etiqueta.update({ habilitado });
  return vista(etiqueta);
}

// ---------------------------------------------------------------- Cuenta corriente por etiqueta
const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

// numeric de Postgres (o null) → centavos
const centavos = (valor) => aCentavos(valor ?? 0);

// Arma el bloque de un período a partir de los componentes en centavos
function bloque({ credito, contado, ingresos }) {
  const gastos = credito + contado;
  return {
    credito: deCentavos(credito),
    contado: deCentavos(contado),
    gastos: deCentavos(gastos),
    ingresos: deCentavos(ingresos),
    saldo: deCentavos(gastos - ingresos),
  };
}

// Saldos de todas las etiquetas del usuario para el mes M. Cantidad FIJA de consultas (4), sin importar
// cuántas etiquetas haya. Criterios:
//   · crédito:  cada cuota cuenta en el mes (`resumen.mes`) del resumen al que está imputada, es decir
//               cuando se CONSUMIÓ (igual que la estadística por categoría), no cuando se paga el resumen:
//               lo que una persona le debe al usuario nace al comprar, y el vencimiento solo mueve el efectivo
//   · contado:  por su fecha
//   · ingresos: por su fecha
// `mes` es solo lo de M; `acumulado` suma todo hasta el fin de M (es la deuda real, arrastra meses anteriores).
// Las cuotas que todavía no tienen resumen no suman a ningún mes: se informan en `cuotasSinResumen`.
export async function saldos(usuarioId, { mes }) {
  const desde = `${mesDeFecha(mes)}-01`;
  const hasta = `${sumarMeses(mesDeFecha(mes), 1)}-01`; // exclusivo
  const p = { usuarioId, desde, hasta };

  const [etiquetas, credito, contado, ingresos] = await Promise.all([
    Etiqueta.findAll({ where: { usuarioId }, order: [[fn('lower', col('nombre')), 'ASC'], ['id', 'ASC']] }),
    consultar(
      `SELECT e.etiqueta_id,
              SUM(c.monto) FILTER (WHERE r.mes < :hasta) AS acumulado,
              SUM(c.monto) FILTER (WHERE r.mes >= :desde AND r.mes < :hasta) AS mes,
              COUNT(*) FILTER (WHERE c.resumen_id IS NULL) AS sin_resumen
         FROM egreso e
         JOIN cuota c ON c.egreso_id = e.id
         LEFT JOIN resumen r ON r.id = c.resumen_id
        WHERE e.usuario_id = :usuarioId AND e.etiqueta_id IS NOT NULL
        GROUP BY e.etiqueta_id`, p),
    consultar(
      `SELECT etiqueta_id,
              SUM(monto) FILTER (WHERE fecha < :hasta) AS acumulado,
              SUM(monto) FILTER (WHERE fecha >= :desde AND fecha < :hasta) AS mes
         FROM egreso
        WHERE usuario_id = :usuarioId AND medio = 'CONTADO' AND etiqueta_id IS NOT NULL
        GROUP BY etiqueta_id`, p),
    consultar(
      `SELECT etiqueta_id,
              SUM(monto) FILTER (WHERE fecha < :hasta) AS acumulado,
              SUM(monto) FILTER (WHERE fecha >= :desde AND fecha < :hasta) AS mes
         FROM ingreso
        WHERE usuario_id = :usuarioId AND etiqueta_id IS NOT NULL
        GROUP BY etiqueta_id`, p),
  ]);

  const porId = (filas) => new Map(filas.map((f) => [f.etiqueta_id, f]));
  const creditoDe = porId(credito);
  const contadoDe = porId(contado);
  const ingresosDe = porId(ingresos);

  const lista = [];
  for (const e of etiquetas) {
    const cr = creditoDe.get(e.id);
    const co = contadoDe.get(e.id);
    const ing = ingresosDe.get(e.id);
    const delMes = { credito: centavos(cr?.mes), contado: centavos(co?.mes), ingresos: centavos(ing?.mes) };
    const acumulado = {
      credito: centavos(cr?.acumulado), contado: centavos(co?.acumulado), ingresos: centavos(ing?.acumulado),
    };
    const sinResumen = Number(cr?.sin_resumen ?? 0);
    const hayMovimiento = Object.values(delMes).some((v) => v !== 0n)
      || Object.values(acumulado).some((v) => v !== 0n) || sinResumen > 0;
    // Una etiqueta dada de baja solo aparece mientras tenga algo que mostrar
    if (!e.habilitado && !hayMovimiento) continue;
    lista.push({
      id: e.id, nombre: e.nombre, color: e.color, habilitado: e.habilitado,
      mes: bloque(delMes), acumulado: bloque(acumulado), cuotasSinResumen: sinResumen,
    });
  }
  return { mes: desde, etiquetas: lista };
}
