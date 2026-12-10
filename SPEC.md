# SPEC — Control de Gastos (referencia funcional de la app JavaFX)

> Borrador generado leyendo el código de la app Java (`ar.com.gastos`).
> Objetivo: servir de **guía** de lo que el sistema debe hacer. `gastos_web` es un diseño nuevo y limpio: Java se retira cuando la web esté funcional, y no hay obligación de replicar su comportamiento ni su base.
> Cada regla marcada con **[CONFIRMAR]** es algo que el código hace pero que parece un bug o una limitación. En `gastos_web` se corrige según la propuesta de la sección 12, salvo que se indique lo contrario.

---

## 1. Modelo de datos de la app Java (referencia; `gastos_web` usa un esquema nuevo, ver `SCHEMA.md`)

| Tabla | Notas clave |
| --- | --- |
| `tarjeta` | `tipo = 'DEBITO'` es un valor mágico: cualquier otro tipo se trata como crédito. `habilitado=false` = baja soft. |
| `comercio` | `nombre` UNIQUE. `categoria` opcional. Baja soft con `habilitado`. |
| `movimiento` | `categoria` ∈ {`EGRESO`, `PAGO`}. `comercio_id` es NULL para pagos y para egresos de débito/recurrentes. `cuotas` ≥ 1. `pagado` solo se usa en débito. `comentario` opcional. |
| `cuota` | Una fila por cuota (solo si `cuotas > 1`). `fecha_vencimiento` es NOT NULL aunque el modelo Java no la expone. `estado` = `'pendiente'` / `'pagada'`. |
| `ingreso` | Independiente de tarjetas. `tipo` es etiqueta libre. |
| `cierres_tarjeta` | **La FK a tarjeta se llama `id`** (no `tarjeta_id`). PK = `id_cierre`. UNIQUE (`id`, `mes`). |
| `gastos_recurrentes` | Plantilla sin monto. `medio_pago` ∈ {DEBITO, CREDITO, EFECTIVO}. |

Moneda: siempre `'ARS'` (la columna existe pero la UI no ofrece otra).
Formato de presentación: moneda `es-AR`, fechas `dd/MM/yyyy`.

### Glosario: cómo se usan realmente los campos

- **Crédito:** todo lo que se compra con tarjeta de crédito, en un pago o en cuotas.
- **Débito/Efectivo** (tarjeta `tipo = 'DEBITO'`, mostrada como "DEBITO/EFECTIVO"): gastos que se pagan dentro del mes en efectivo (ABSA, ARBA, CLYFEMA, patente, peluquería...). **Nunca tienen cuotas.** Es una tarjeta ficticia creada para poder discriminarlos; no es una tarjeta real.
- `movimiento.categoria` **no es el rubro**: es el tipo de movimiento (`EGRESO` / `PAGO`). El rubro para estadística vive en `comercio.categoria` (y en `gastos_recurrentes.categoria`).
- `comercio_id` = **en qué se gastó** (MERCADO LIBRE, COTO). Solo crédito.
- `descripcion` = **nombre del gasto de contado** (ABSA). En crédito queda NULL. En los `PAGO` es "PAGO ...".
- `comentario` = **nota opcional de referencia**, en crédito y en contado. Ej.: compra en MERCADO LIBRE con comentario "VENTILADOR"; compra en COTO con comentario "CARNICERIA".
- En contado, `fecha` es la **fecha en que hay que abonar** el gasto.

---

## 2. Reglas transversales

1. **Dinero:** `NUMERIC(12,2)`. En Java el alta usa `BigDecimal.setScale(2)`. En `gastos_web` no usar `float` en ningún punto.
2. **Mayúsculas:** se normalizan a MAYÚSCULAS y `trim()`: nombre y tipo de tarjeta, nombre y categoría de comercio, descripción y comentario de movimiento, tipo de ingreso, descripción y categoría de recurrente.
   - **[CONFIRMAR]** La categoría del recurrente se guarda en mayúsculas en el DAO aunque la UI muestre "Ej: Servicios".
3. **Bajas:** tarjetas y comercios son baja soft (no se borran). Movimientos, ingresos, cierres y recurrentes se borran de verdad.
4. **Transacciones:** eliminar y editar un movimiento (con regeneración de cuotas) se hacen en una sola transacción.

---

## 3. Cuotas

**Generación** (al crear un movimiento con `cuotas > 1`, o al editarlo):

- `montoPorCuota = monto / cuotas`, 2 decimales, redondeo `HALF_UP`.
- `residuo = monto − (montoPorCuota × cuotas)`; **la última cuota absorbe el residuo**. Ej.: 100.00 / 3 → 33.33, 33.33, 33.34. *(En `gastos_web` cambia: el residuo va en la primera cuota, ver sección 12.)*
- `fecha_vencimiento` de cada cuota: la cuota 1 = fecha de compra; las siguientes = día 1 del mes (`fecha compra + (i−1)` meses).
- `estado` inicial = `'pendiente'`.

**Edición:** se actualizan fecha, comercio, descripción, monto, cuotas y comentario; se borran todas las cuotas viejas y se regeneran si `cuotas > 1`.

- **[CONFIRMAR]** El `UPDATE` no modifica `tarjeta_id`, `categoria` ni `moneda` (no se pueden cambiar al editar). Además no aplica `setScale(2)` al monto (el alta sí).

**Borrado:** se borran las cuotas y luego el movimiento.

---

## 4. Períodos de una tarjeta (regla central)

Un **cierre** (`cierres_tarjeta`) define un período:

- `hasta` = `fecha_cierre` del cierre.
- `desde` = `fecha_cierre` del cierre anterior (el de mayor `fecha_cierre` menor a la actual) **+ 1 día**. Si no hay cierre anterior: `desde` = `cierre.mes`.

**Búsqueda de cierres:**

- *Por mes de cierre:* el cierre cuya `fecha_cierre` cae en el mes (año+mes).
- *Por vencimiento:* el cierre cuya `fecha_vencimiento` cae en el mes (año+mes).
- Ambas devuelven el primero encontrado (`LIMIT 1`).

**Movimientos candidatos de un período** (`findByTarjetaEnRangoPeriodo`):

- `cuotas = 1` y `fecha` entre `desde` y `hasta` (inclusive).
- `cuotas > 1` y `fecha <= hasta` (se filtran después con el número de cuota).

**Número de cuota de un movimiento en un período** (`calcularNroCuota`):

1. Se toman todos los cierres de la tarjeta ordenados por `fecha_cierre` ASC y se arman sus períodos (misma regla de `desde`/`hasta`).
2. `indiceCuota1` = período que contiene la fecha de compra.
3. `indicePeriodoActual` = período cuyo `desde`/`hasta` coinciden exactamente con el pedido.
4. `nroCuota = indicePeriodoActual − indiceCuota1 + 1`. Si falta alguno de los dos → `-1`.
5. El movimiento aparece en el período solo si `1 ≤ nroCuota ≤ cuotas`, con el **monto de esa cuota** (tomado de la tabla `cuota`).

> **[CONFIRMAR] Riesgo conocido:** el número de cuota cuenta *cierres registrados*, no meses calendario. Si falta cargar el cierre de un mes, las cuotas posteriores se corren un lugar. Y una compra anterior al primer cierre o posterior al último da `-1` (no aparece en ningún lado).

---

## 5. Dashboard (mes visible = M)

Para cada **tarjeta activa**:

- `cierreAnterior` = cierre cuyo **vencimiento** cae en M (lo que se abona este mes).
- `cierreActual` = cierre cuyo **cierre** cae en M (lo que se está consumiendo este mes).
- Si no hay `cierreAnterior` → la card muestra "⚠ Sin cierre definido para este mes" (aunque exista `cierreActual`), solo con botones Detalle y Editar.
- Si hay `cierreAnterior`, se calcula sobre su período:
  - **Gastos** = suma de EGRESOS (cuota única: monto completo; en cuotas: monto de la cuota correspondiente).
  - **Pagos** = suma de movimientos `PAGO` del período.
  - **Resta** = gastos − pagos (rojo si > 0, verde si ≤ 0).
- **Columna "mes actual":** gastos del período de `cierreActual` (solo egresos); si no hay `cierreActual` muestra "Sin cierre".
- Fechas mostradas en la card: cierre y vencimiento del `cierreAnterior`.
- Etiquetas de columnas: mes de `cierreAnterior.fecha_cierre` y mes visible M.

**Totales del encabezado:**

- **Ingresos** = suma de ingresos cuya fecha cae en M.
- **Egresos** = suma de los gastos de los períodos "anteriores" (los que se abonan en M) de **todas** las tarjetas activas, débito incluido.
- **Balance** = ingresos − egresos.
- (Los pagos se calculan pero no se muestran en el encabezado.)

**Botón Pagar** (solo tarjetas que no son DEBITO): abre un modal con el monto, prellenado con la resta si es > 0. Crea un `PAGO` con descripción `"PAGO " + NOMBRE_TARJETA`, moneda ARS, y **fecha = `fecha_cierre` del `cierreAnterior`** para que caiga dentro de ese período.

---

## 6. Detalle de tarjeta (mes visible = M)

- Se busca el cierre cuyo **cierre** cae en M (período "que se está consumiendo", distinto del que usa la card para "a abonar").
- Si hay cierre: período real. Si no: mes calendario completo (`1` a fin de mes); en ese caso los movimientos en cuotas no aparecen (`nroCuota = -1`).
- Columna "Tipo": `Pago` (PAGO), `Pago único` (cuotas = 1), `n de N` (en cuotas, con el monto de la cuota).
- Resumen: Consumos (suma de egresos), Pagos, Saldo = consumos − pagos (rojo si > 0).
- Acciones por fila: Editar, Eliminar y **Pagar** (solo si la tarjeta es DEBITO, el movimiento es EGRESO y `pagado = false`).
- **Pagar en débito:** modal con fecha (default hoy) y monto (default monto del egreso). Crea un `PAGO` con descripción `"PAGO " + descripción del egreso`, y marca el egreso original `pagado = true`.
- **Confirmado:** los pagos de contado se hacen **siempre completos**; se aprieta Pagar cuando se abona el gasto. El monto editable del modal no se usa para pagos parciales.
- **Exportar PDF:** título, mes, resumen y tabla (fecha, descripción, monto, cuota, comentario). Descripción truncada a 35 caracteres y comentario a 25.

---

## 7. Resumen anual (año Y)

**Pestaña "Resumen Anual"** (filtro por tarjeta o "Todas"). Para cada mes se usa el período cuyo **cierre** cae en ese mes:

- Tarjeta débito: columna única "Gasto" (suma de egresos).
- Tarjeta crédito: Consumo, Pago, Deuda = consumo − pago.
- "Todas": columnas Débito, Crédito Consumo, Crédito Pago, Crédito Deuda, más totales anuales. Mes sin cierre = 0.

**Pestaña "Por Categoría"** (filtro por tarjeta o "Todas"):

- Suma `movimiento.monto` de EGRESOS del año (por `fecha` del movimiento), agrupado por la categoría del **comercio** (`'Sin categoría'` si es NULL), con porcentaje sobre el total.
- "Todas" excluye tarjetas DEBITO.

> **[CONFIRMAR] Inconsistencia:** esta pestaña usa el monto **total** de la compra en el año de la compra y hace `JOIN` con comercio, así que excluye egresos sin comercio. No coincide con la lógica de cuotas/períodos de la otra pestaña. Decidir si en la web se alinea con los períodos o se mantiene tal cual.

---

## 8. Resto de pantallas

**Tarjetas:**

- Alta: nombre + tipo (combo con tipos existentes, editable). Si el nombre ya existe (activa o dada de baja): elegir *Crear nueva*, *Activar existente* o *Cancelar*.
- Edición: nombre y tipo. Baja soft con confirmación.
- **[CONFIRMAR]** `findByNombre` (usado en egreso, pago y cierres) no filtra por `habilitado`, y como se permite crear tarjetas con nombre duplicado, puede devolver la equivocada.

**Egresos:**

- Tarjeta DEBITO: descripción libre, cuota única, sin comercio.
- Tarjeta crédito: comercio obligatorio (se puede crear al vuelo), cuotas (vacío = 1).
- Comentario opcional en ambos.

**Pagos manuales:** tarjeta + fecha + descripción libre + monto → `PAGO`, cuota única.

**Edición de movimiento:** EGRESO con comercio → comercio + cuotas; el resto → descripción libre. Comentario siempre editable.

**Comercios:** alta/edición con categoría (combo con las existentes), baja soft y reactivación. No se permiten nombres duplicados.

**Ingresos:** alta/edición/borrado; tipos sugeridos `Sueldo Erich`, `Sueldo Lorena`, `Lucía`, `Frasco` (editable). Listado navegable por mes según la fecha.

**Cierres de tarjeta** — validaciones al guardar:

1. Todos los campos completos.
2. `fecha_cierre` no anterior a `mes`.
3. `fecha_vencimiento` posterior a `fecha_cierre`.
4. `fecha_vencimiento` en un mes distinto (siguiente) al del cierre. *(Los datos reales la contradicen: Mercado Pago cierra el 5 y vence el 10 del mismo mes. En `gastos_web` el vencimiento puede caer en el mes del cierre o en el siguiente.)*

- **[CONFIRMAR]** `mes` debería ser el día 1 del mes, pero la UI deja elegir cualquier fecha sin normalizarla. *(Confirmado con datos reales: `mes` es una etiqueta que puede ser el mes del cierre o el anterior, según la tarjeta. En `gastos_web` es opcional, se normaliza al día 1 y se valida contra el cierre.)*

**Recurrentes:** plantilla (descripción + categoría); el medio de pago se fija en DEBITO desde la UI.

**Generar mes:** lista los recurrentes con `medio_pago` DEBITO o EFECTIVO; por cada ítem tildado se carga fecha y monto y se crea un EGRESO en la **primera tarjeta activa de tipo DEBITO** (`LIMIT 1` sin orden definido). Si no hay tarjeta DEBITO, aborta.

---

## 9. Fuera de alcance de la web (no se porta)

- **Restaurar backup desde la UI:** en la web se hace por SSH.
- **Backup desde la UI:** pasa a cron en el servidor (`pg_dump` diario).
- `EventBus`, `Toast` y ventanas modales: los reemplaza el estado de React y los refetch.
- **Gastos Recurrentes y Generar Mes:** no se portan (decisión). Los gastos de contado se cargan mes a mes. La tabla `gastos_recurrentes` no existe en el esquema nuevo; no se migra.
- `existeRecurrenteEnMes` y `findUltimoPorTarjeta`/`findProximoPorTarjeta`/`findCierrePorMes`: no se usan.

---

## 10. Casos de caracterización (completar desde la app Java corriendo)

Para cada caso, anotar lo que muestra hoy la app Java. Sirven para validar el cálculo nuevo (resúmenes, cuotas, saldos) y como pruebas de los tests: en el crédito los números de la web tienen que coincidir con Java; en el contado pueden diferir de forma esperada (ver la verificación de abajo).

**Verificación previa — cierres de la tarjeta DEBITO.** La web pasa los gastos de contado a mes calendario (ver sección 11). Si esta consulta devuelve filas, en esos meses el total de contado de la web va a diferir del de Java. Es una diferencia esperada, no un error; sirve para saber qué meses no comparar:

```sql
-- Cierres de DEBITO cuya fecha_cierre NO es el último día de su mes
SELECT c.mes, c.fecha_cierre
FROM cierres_tarjeta c
JOIN tarjeta t ON t.id = c.id
WHERE t.tipo = 'DEBITO'
  AND c.fecha_cierre <> (date_trunc('month', c.fecha_cierre) + interval '1 month - 1 day')::date
ORDER BY c.fecha_cierre;
```

**Casos sugeridos (4 o 5 meses reales):**

1. Tarjeta crédito con una compra en 3+ cuotas que cruza varios períodos.
2. Mes donde conviven pagos parciales y gastos.
3. Tarjeta débito (con y sin movimientos pagados).
4. Mes sin cierre definido.
5. Compra cerca de la fecha de cierre (día de cierre y día siguiente).

**Plantilla (copiar por caso):**

```text
Caso: ______________________
Tarjeta: __________  Tipo: DEBITO / CREDITO
Mes visible (M): ________

Cierre con vencimiento en M:   cierre ____/____/____   vencimiento ____/____/____
Cierre con cierre en M:        cierre ____/____/____   vencimiento ____/____/____

Dashboard (card):
  Gastos: ________   Pagos: ________   Resta: ________
  Mes actual — Gastos: ________  (o "Sin cierre")

Detalle (mes M): Consumos ________  Pagos ________  Saldo ________
  Filas: fecha | descripción | monto | tipo (Pago único / n de N / Pago)

Encabezado: Ingresos ________  Egresos ________  Balance ________
```

### Casos reales del backup del 2026-11-30

Salen del backup de la base Java (6 tarjetas, 629 movimientos, 75 cierres). Los números **no son capturas de pantalla**: se calcularon con una réplica en SQL de las reglas de las secciones 3 a 5. La réplica se validó contra los datos: en los 16 períodos de crédito con pagos, el total pagado coincide al centavo con los gastos calculados. De todos modos conviene que Erich compare 2 o 3 de estos números con lo que muestra la app Java.

Los datos completos, para los tests, están en `backend/tests/fixtures/casosJava.json` (sin descripciones, comentarios ni comercios). Importante: en esos datos Java deja el residuo del redondeo en la **última** cuota y `gastosJava` usa esos montos; `gastos_web` lo deja en la **primera**, así que al comparar los totales por resumen puede haber diferencias de centavos.

| # | Caso | Datos reales | Qué verifica |
| --- | --- | --- | --- |
| 1 | Compra en 3 cuotas que cruza períodos (MC Erich, compra del 04/10/2026, $168.200) | Cuota 1 → cierre 22/10 ($56.066,67); cuota 2 → cierre 19/11 ($56.066,67); cuota 3 → cierre 24/12 ($56.066,66) | Imputación por período; el residuo de −0,01 (en Java, en la última cuota) |
| 2 | Compra en 18 cuotas con casi todos los resúmenes sin cargar (MC Erich, 13/10/2026, $599.999) | Solo 4 cuotas tienen resumen (cierres 22/10, 19/11, 24/12 y 21/01/2027, de $33.333,28 en Java); las otras 14 no aparecen en ningún lado en Java | "Compras sin resumen" de la web; imputación al cargar los resúmenes que faltan |
| 3 | Pagos completos y fechados al cierre | 16 de 16 períodos con pagos están pagados por el total exacto; los 18 movimientos `PAGO` de crédito llevan la fecha del cierre del período | Confirma pagos completos. En la web el pago tiene su fecha real y apunta a un resumen |
| 4 | Compra el día del cierre y el día siguiente (MC Erich, cierre 25/06/2026) | Compra del 25/06 ($7.427) entra en el período que cierra el 25/06; las del 26/06 ($61.098, $7.000 y $17.098,70) entran en el siguiente (cierre 23/07) | Límites inclusivos del período |
| 5 | Dashboard con vencimiento en noviembre y diciembre 2026 (MC Erich) | Vence 04/11 (período 25/09–22/10): gastos $1.489.289,71, pagos $1.489.289,71, resta $0. Vence 03/12 (período 23/10–19/11): gastos $1.379.649,22, pagos $0, resta $1.379.649,22 | Cálculo de "a abonar" y "resta" |
| 6 | Tarjeta que cierra a principio de mes (Mercado Pago) | El resumen "de noviembre" cierra el 05/12 y vence el 10/12 (período 06/11–05/12, gastos $6.489,00). Todos los resúmenes de esa tarjeta tienen el mes un mes antes del cierre | El `mes` puede ser el anterior al del cierre; vencimiento en el mismo mes del cierre |
| 7 | Devoluciones | 3 egresos con monto **negativo**: −$29.238,32 (en 2 cuotas de −$14.619,16), −$25.964,40 y −$20.018,00, todos con el comercio MERCADO LIBRE | La web tiene que admitir montos negativos en crédito |
| 8 | Cierres de DEBITO que no son fin de mes | `2026-05` (cierre 30/05) y `2026-12` (cierre 30/12) | En esos dos meses el contado de la web difiere del de Java (esperado) |

**Otros hallazgos del backup:**

- Hay 20 cuotas de 3 compras de MC Erich ($736.615,08) que hoy quedan fuera de todo período por falta de resúmenes futuros.
- Dos cierres antiguos de MC Erich tienen errores de carga que las validaciones de la web habrían rechazado: el de `2025-04` (cierre 19/03, con el mes posterior al cierre) y el de `2025-05` (vencimiento 04/05, anterior al cierre 22/05). No tienen movimientos asociados.
- Hay tarjetas dadas de baja (CENCOPAY y NARANJA X) con 3 cierres cada una y sin movimientos.

---

## 11. Decisiones para `gastos_web`

**Tomadas:**

- [x] **Java se retira cuando la web esté funcional.** No hay convivencia: Java es solo una guía de qué debe hacer el sistema. `gastos_web` es un diseño nuevo y limpio, con una base nueva (`gastos_web`), sin obligación de reutilizar tablas ni código de Java.
- [x] **Gastos de contado por mes calendario, sin cierres.** Al elegir el mes, la web lista los gastos cuya `fecha` cae en él. En el alta se carga la fecha a abonar, el comercio y el monto. *(Cambia respecto de Java, que exige cargar un cierre por mes para la tarjeta DEBITO.)*
- [x] **Pagos de contado siempre completos.** Pagar marca el gasto como abonado por su monto total (`fecha_pago`).
- [x] **Estadística completa y por cuota:** incluye contado y crédito. El contado va por el mes calendario de `fecha`; el crédito va **por cuota, mes a mes** (una compra de $120.000 en 12 cuotas pesa $10.000 por mes). Las cuotas sin resumen entran cuando se imputan.
- [x] **Catálogo único y compartido** de comercios/conceptos y de categorías: lo usan todos los usuarios, para crédito y contado (COTO, MERCADO LIBRE, ABSA, ARBA...). Cada comercio tiene su categoría. La nota libre va en un solo campo (`nota`, hoy `comentario`).
- [x] **No se portan Gastos Recurrentes ni Generar Mes.** Los gastos de contado se cargan mes a mes.
- [x] **Multiusuario con datos aislados:** cada usuario (Erich, Lorena, Lucía) tiene sus propias tarjetas, resúmenes, gastos e ingresos. Comercios y categorías son compartidos. No hay registro público.
- [x] **Erich es ADMIN y además usa la app como cualquier usuario;** los demás tienen todo menos la gestión de usuarios. El ADMIN crea usuarios, los desactiva y blanquea contraseñas. **Solo el ADMIN cambia categorías** de comercios y crea o renombra categorías; cualquier usuario puede crear un comercio eligiendo una categoría existente.
- [x] **Usuarios nuevos:** tienen desde el alta las secciones Ingresos y Débito/Efectivo (son fijas, no se crean ni se borran). Todo lo demás lo cargan ellos.
- [x] **Arranca vacío, sin migrar el historial.** Las compras en cuotas vigentes se cargan a mano, indicando la cuota en que están (ver `SCHEMA.md`, sección 5).
- [x] **Hosting:** mini PC con Ubuntu Server solo en la LAN del hogar, sin salida a internet. Una vez por mes se habilita la puerta de enlace para actualizar el sistema. Sin VPS ni dominio público.

**Pendientes:**

- [x] **Cada uno ve solo sus propios gastos, incluido el ADMIN.** Lo único exclusivo del ADMIN es la gestión de usuarios (más el mantenimiento del catálogo).
- [ ] **Seguridad del servidor y backups** (propuesta en la respuesta del chat): firewall, hora sin internet, backup a otro equipo.
- [ ] Revisar la propuesta de la sección 12.

---

## 12. Qué se corrige en `gastos_web` (propuesta a revisar)

| Comportamiento de Java | Propuesta para `gastos_web` |
| --- | --- |
| El número de cuota cuenta los **cierres cargados**; si falta un cierre, las cuotas se corren (sección 4). | La cuota n se imputa al resumen cuyo `mes` es el de la cuota 1 más (n−1) meses. Un resumen faltante no corre nada. |
| Una compra anterior al primer cierre o posterior al último da `-1` y no aparece en ningún lado. | Queda "sin resumen" y se avisa en pantalla; se imputa sola al cargar el resumen que le corresponde. |
| `UPDATE` de movimiento: no cambia tarjeta, categoría ni moneda, y no aplica `setScale(2)` (sección 3). | El egreso se puede editar por completo; el monto se valida a 2 decimales. |
| "Por Categoría" usa el monto total de la compra y exige comercio (sección 7). | Con catálogo único todo egreso tiene comercio y categoría. Con la decisión tomada, el crédito se cuenta por cuota, mes a mes. |
| `findByNombre` no filtra por `habilitado` y se permiten tarjetas con nombre duplicado (sección 8). | `UNIQUE (usuario_id, nombre)` en tarjeta, `UNIQUE (nombre)` en el catálogo compartido, y referencias siempre por `id`, nunca por nombre. |
| `cierres_tarjeta.mes` debería ser el día 1 pero no se normaliza (sección 8). | El resumen se identifica por `mes`, y la base exige que sea el día 1. |
| El residuo del redondeo de cuotas va a la **última** cuota (sección 3). | Va a la **primera** cuota (decisión de Erich): 100,00 en 3 cuotas → 33,34, 33,33, 33,33. |
| Generar Mes carga en la primera tarjeta DEBITO con `LIMIT 1` (sección 8). | Se elimina. |
| La categoría del recurrente se guarda en mayúsculas en el DAO (sección 2). | No aplica: se eliminan los recurrentes. Los nombres usan `CITEXT`. |
| Pagar un gasto de contado crea un `PAGO` aparte y además marca `pagado`. | Un solo dato: `egreso.fecha_pago`. |
