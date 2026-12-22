/**
 * Reglas de participacion segun los pagos de cada equipo.
 * Un costo de 0 significa que el torneo no cobra ese concepto.
 */

// Se guarda en juegos.notas para distinguir los juegos detenidos por un equipo
// congelado de los suspendidos por otra causa. La tabla es publica: no menciona pagos.
export const MOTIVO_SUSPENSION = 'Pendiente de habilitacion administrativa'

export const ESTADOS_PAGO_EQUIPO = {
  sin_inscripcion: { label: 'Sin inscripción', badge: 'badge-warning' },
  congelado: { label: 'Congelado', badge: 'badge-danger' },
  habilitado: { label: 'Habilitado', badge: 'badge-success' },
  no_clasificado: { label: 'No clasificó', badge: 'badge-gray' },
}

export const cobraInscripcion = (torneo) => Number(torneo?.costo_inscripcion) > 0
export const cobraFianza = (torneo) => Number(torneo?.costo_fianza) > 0

/** Puede estar en el rol de juegos (ida y vuelta). La fianza no influye aqui. */
export const puedeJugarRegular = (torneo, pago) =>
  !cobraInscripcion(torneo) || !!pago?.inscripcion_pagada

/** Puede jugar la etapa clasificatoria. */
export const puedeJugarPlayoffs = (torneo, pago) =>
  puedeJugarRegular(torneo, pago) && (!cobraFianza(torneo) || !!pago?.fianza_pagada)

export const getEstadoPagoEquipo = (torneo, pago, clasificado = false) => {
  if (!puedeJugarRegular(torneo, pago)) return 'sin_inscripcion'
  if (torneo.fase === 'playoffs' && !clasificado) return 'no_clasificado'
  if (clasificado && !puedeJugarPlayoffs(torneo, pago)) return 'congelado'
  return 'habilitado'
}

/** { [equipo_id]: pago } */
export const pagosPorEquipo = (pagos) =>
  Object.fromEntries(pagos.filter(p => p.equipo_id).map(p => [p.equipo_id, p]))

/**
 * Juegos de playoff que deben suspenderse o reactivarse segun los pagos actuales.
 * @param {Array<{id, estado, notas, fase_juego, local_id, visitante_id}>} juegos
 */
export const planificarPlayoffs = (torneo, juegos, pagos) => {
  const porEquipo = pagosPorEquipo(pagos)
  const suspender = []
  const reactivar = []

  juegos.filter(j => j.fase_juego === 'playoff').forEach(j => {
    const permitido = [j.local_id, j.visitante_id].every(eq => puedeJugarPlayoffs(torneo, porEquipo[eq]))
    if (!permitido && j.estado === 'programado') suspender.push(j.id)
    if (permitido && j.estado === 'suspendido' && j.notas === MOTIVO_SUSPENSION) reactivar.push(j.id)
  })

  return { suspender, reactivar }
}

/**
 * Indica si el rol de juegos regular no corresponde a los equipos habilitados.
 * @param {Array<{equipo_id, categoria_id}>} torneoEquipos
 * @param {Array<{estado, fase_juego, local_id, visitante_id}>} juegos
 */
export const calendarioDesfasado = (torneo, torneoEquipos, juegos, pagos) => {
  const porEquipo = pagosPorEquipo(pagos)
  const regulares = juegos.filter(j => j.fase_juego !== 'playoff')
  const cruces = new Set(regulares.map(j => `${j.local_id}_${j.visitante_id}`))
  const conPendientes = new Set(
    regulares.filter(j => j.estado !== 'finalizado').flatMap(j => [j.local_id, j.visitante_id])
  )
  const habilitados = torneoEquipos.filter(te => puedeJugarRegular(torneo, porEquipo[te.equipo_id]))
  const idsHabilitados = new Set(habilitados.map(te => te.equipo_id))

  // Un equipo sin derecho a jugar sigue teniendo juegos por disputar
  if ([...conPendientes].some(id => !idsHabilitados.has(id))) return true

  // Un equipo habilitado no tiene juegos por disputar, pero le faltan rivales
  return habilitados.some(te =>
    !conPendientes.has(te.equipo_id) &&
    habilitados.some(rival =>
      rival.equipo_id !== te.equipo_id &&
      (rival.categoria_id || null) === (te.categoria_id || null) &&
      !(cruces.has(`${te.equipo_id}_${rival.equipo_id}`) && cruces.has(`${rival.equipo_id}_${te.equipo_id}`))
    )
  )
}
