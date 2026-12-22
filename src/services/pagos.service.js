import { supabase } from '../config/supabase'

const TABLE = 'torneo_pagos'

const conFechas = (cambios) => {
  const now = new Date().toISOString()
  const datos = { ...cambios, updated_at: now }
  if ('inscripcion_pagada' in cambios) datos.inscripcion_pagada_en = cambios.inscripcion_pagada ? now : null
  if ('fianza_pagada' in cambios) datos.fianza_pagada_en = cambios.fianza_pagada ? now : null
  return datos
}

export const getPagosByTorneo = async (torneoId) => {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('torneo_id', torneoId)
  if (error) throw error
  return data
}

/**
 * Registra los pagos iniciales de equipos dados de alta por el administrador
 * @param {Array<{torneo_id, equipo_id, inscripcion_pagada, fianza_pagada}>} pagos
 */
export const createPagos = async (pagos) => {
  const { data, error } = await supabase
    .from(TABLE)
    .insert(pagos.map(conFechas))
    .select()
  if (error) throw error
  return data
}

/**
 * Actualiza el pago de un equipo, o lo crea si aun no tiene registro
 * @param {{id?, torneo_id, equipo_id?, inscripcion_id?}} pago
 * @param {{inscripcion_pagada?: boolean, fianza_pagada?: boolean}} cambios
 */
export const guardarPago = async (pago, cambios) => {
  if (!pago.id) {
    const [creado] = await createPagos([{
      torneo_id: pago.torneo_id,
      equipo_id: pago.equipo_id || null,
      inscripcion_id: pago.inscripcion_id || null,
      ...cambios,
    }])
    return creado
  }

  const { data, error } = await supabase
    .from(TABLE)
    .update(conFechas(cambios))
    .eq('id', pago.id)
    .select()
    .single()
  if (error) throw error
  return data
}

/**
 * Asocia el pago registrado en la inscripcion con el equipo ya creado
 */
export const vincularPagoConEquipo = async (inscripcionId, equipoId) => {
  const { error } = await supabase
    .from(TABLE)
    .update({ equipo_id: equipoId })
    .eq('inscripcion_id', inscripcionId)
  if (error) throw error
}
