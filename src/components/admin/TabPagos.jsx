import { useState, useEffect } from 'react'
import { AlertTriangle, Check, Clock, Pencil, RefreshCw, Snowflake, Wallet } from 'lucide-react'
import toast from 'react-hot-toast'
import ConfirmModal from '../ConfirmModal'
import { getInscripcionesByTorneo } from '../../services/inscripciones.service'
import { guardarPago } from '../../services/pagos.service'
import { getJuegosParaPagos, sincronizarJuegosConPagos, updateTorneo } from '../../services/torneos.service'
import {
  ESTADOS_PAGO_EQUIPO,
  calendarioDesfasado,
  cobraFianza,
  cobraInscripcion,
  getEstadoPagoEquipo,
  pagosPorEquipo,
  planificarPlayoffs,
} from '../../utils/pagos'
import { formatDate, formatMoney } from '../../utils/formatters'

const CONCEPTOS = {
  inscripcion_pagada: { label: 'inscripción', cobra: cobraInscripcion },
  fianza_pagada: { label: 'fianza', cobra: cobraFianza },
}

export default function TabPagos({ torneo, equipos, pagos, onRefresh, categorias, selectedCategoriaId }) {
  const [inscripciones, setInscripciones] = useState([])
  const [juegos, setJuegos] = useState([])
  const [loading, setLoading] = useState(true)
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmar, setConfirmar] = useState(null)

  const fetchDatos = async () => {
    try {
      const [inscData, juegosData] = await Promise.all([
        getInscripcionesByTorneo(torneo.id),
        getJuegosParaPagos(torneo.id),
      ])
      setInscripciones(inscData)
      setJuegos(juegosData)
    } catch (error) {
      console.error(error)
      toast.error('Error al cargar pagos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDatos()
  }, [torneo.id])

  if (loading) return <div className="flex justify-center py-8"><div className="spinner w-8 h-8"></div></div>

  const pagoEquipo = pagosPorEquipo(pagos)
  const clasificados = new Set(
    juegos.filter(j => j.fase_juego === 'playoff').flatMap(j => [j.local_id, j.visitante_id])
  )

  const crearFila = ({ equipoId = null, inscripcionId = null, nombre, categoriaId, pago, nota }) => ({
    key: equipoId || inscripcionId,
    equipoId, inscripcionId, nombre, categoriaId, pago, nota,
    clasificado: clasificados.has(equipoId),
    estado: getEstadoPagoEquipo(torneo, pago, clasificados.has(equipoId)),
    debe: Object.entries(CONCEPTOS).some(([campo, c]) => c.cobra(torneo) && !pago?.[campo]),
  })

  // Equipos del torneo, mas las inscripciones por enlace que aun no se convierten en equipo
  const todas = [
    ...equipos.map(te => crearFila({
      equipoId: te.equipo_id,
      nombre: te.equipo?.nombre || 'Equipo',
      categoriaId: te.categoria_id,
      pago: pagoEquipo[te.equipo_id],
    })),
    ...inscripciones.filter(i => !i.equipo_id && i.estado !== 'rechazada').map(i => crearFila({
      inscripcionId: i.id,
      nombre: i.nombre_equipo,
      categoriaId: i.categoria_id,
      pago: pagos.find(p => p.inscripcion_id === i.id),
      nota: i.estado === 'pendiente' ? 'Inscripción por aprobar' : 'Aprobado, aún no agregado al torneo',
    })),
  ].filter(f => !selectedCategoriaId || f.categoriaId === selectedCategoriaId)

  const filas = soloPendientes ? todas.filter(f => f.debe) : todas
  const congelados = todas.filter(f => f.estado === 'congelado').length

  const { suspender, reactivar } = planificarPlayoffs(torneo, juegos, pagos)
  const desfasado =
    (torneo.fase === 'regular' && calendarioDesfasado(torneo, equipos, juegos, pagos)) ||
    (torneo.fase === 'playoffs' && suspender.length + reactivar.length > 0)

  const refrescar = () => Promise.all([onRefresh(), fetchDatos()])

  const sincronizar = async () => {
    setSaving(true)
    try {
      toast.success(await sincronizarJuegosConPagos(torneo))
    } catch (error) {
      console.error(error)
      toast.error('Error al actualizar los juegos: ' + (error.message || ''))
    } finally {
      await refrescar()
      setSaving(false)
    }
  }

  const aplicarPago = async ({ fila, campo, pagado, afectaJuegos }) => {
    setSaving(true)
    try {
      await guardarPago(
        { id: fila.pago?.id, torneo_id: torneo.id, equipo_id: fila.equipoId, inscripcion_id: fila.inscripcionId },
        { [campo]: pagado }
      )
    } catch (error) {
      console.error(error)
      toast.error('Error al guardar el pago')
      setSaving(false)
      return
    }

    if (afectaJuegos) {
      await sincronizar()
      return
    }
    toast.success('Pago actualizado')
    await refrescar()
    setSaving(false)
  }

  const cambiarPago = (fila, campo) => {
    const pagado = !fila.pago?.[campo]
    const cambio = { fila, campo, pagado }
    const concepto = CONCEPTOS[campo].label

    if (torneo.fase === 'regular' && campo === 'inscripcion_pagada' && fila.equipoId) {
      setConfirmar({
        ...cambio,
        afectaJuegos: true,
        title: pagado ? 'Confirmar pago de inscripción' : 'Marcar inscripción como pendiente',
        message: `${fila.nombre} ${pagado ? 'entrará al' : 'saldrá del'} rol de juegos. Los juegos por disputar se generarán de nuevo, con nuevas fechas; los finalizados no cambian.`,
      })
      return
    }

    if (torneo.fase === 'playoffs' && fila.clasificado) {
      setConfirmar({
        ...cambio,
        afectaJuegos: true,
        title: pagado ? `Confirmar pago de ${concepto}` : `Marcar ${concepto} como pendiente`,
        message: pagado
          ? `Se registrará el pago de ${fila.nombre}. Si no debe nada más, quedará habilitado para continuar.`
          : `${fila.nombre} no podrá jugar y sus juegos por disputar quedarán suspendidos.`,
      })
      return
    }

    aplicarPago({ ...cambio, afectaJuegos: false })
  }

  return (
    <div className="space-y-4">
      <CostosTorneo torneo={torneo} onRefresh={refrescar} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Resumen label="Inscripciones pagadas" cobra={cobraInscripcion(torneo)}
          pagados={todas.filter(f => f.pago?.inscripcion_pagada).length} total={todas.length} />
        <Resumen label="Fianzas pagadas" cobra={cobraFianza(torneo)}
          pagados={todas.filter(f => f.pago?.fianza_pagada).length} total={todas.length} />
        <div className="card p-3 text-center">
          <p className="text-2xl font-bold text-yellow-600">{todas.filter(f => f.debe).length}</p>
          <p className="text-xs text-gray-500">Con pagos pendientes</p>
        </div>
        <div className="card p-3 text-center">
          <p className={`text-2xl font-bold ${congelados > 0 ? 'text-red-600' : 'text-gray-900'}`}>{congelados}</p>
          <p className="text-xs text-gray-500">Congelados</p>
        </div>
      </div>

      {desfasado && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <AlertTriangle size={20} className="text-yellow-600 shrink-0" />
          <p className="flex-1 text-sm text-yellow-800">
            Los juegos no corresponden a los pagos registrados.
            {torneo.fase === 'regular' && ' Al actualizarlos, los juegos por disputar se generan de nuevo con nuevas fechas.'}
          </p>
          <button onClick={sincronizar} disabled={saving} className="btn-primary btn-sm shrink-0">
            <RefreshCw size={14} /> Actualizar juegos
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-gray-700">Equipos ({filas.length})</h3>
          <label className="inline-flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => setSoloPendientes(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 accent-primary-500"
            />
            Solo con pagos pendientes
          </label>
        </div>

        {filas.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs uppercase">
                  <th className="px-4 py-3 text-left">Equipo</th>
                  {categorias.length > 0 && <th className="px-4 py-3 text-center">Categoría</th>}
                  <th className="px-4 py-3 text-center">Inscripción</th>
                  <th className="px-4 py-3 text-center">Fianza</th>
                  <th className="px-4 py-3 text-center">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filas.map(fila => (
                  <tr key={fila.key} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{fila.nombre}</p>
                      {fila.nota && <p className="text-xs text-gray-400">{fila.nota}</p>}
                    </td>
                    {categorias.length > 0 && (
                      <td className="px-4 py-3 text-center text-xs text-gray-600">
                        {categorias.find(c => c.id === fila.categoriaId)?.nombre || '-'}
                      </td>
                    )}
                    {Object.entries(CONCEPTOS).map(([campo, concepto]) => (
                      <td key={campo} className="px-4 py-3 text-center">
                        {concepto.cobra(torneo) ? (
                          <BotonPago
                            pagado={!!fila.pago?.[campo]}
                            fecha={fila.pago?.[`${campo}_en`]}
                            etiqueta={`${concepto.label} de ${fila.nombre}`}
                            disabled={saving}
                            onClick={() => cambiarPago(fila, campo)}
                          />
                        ) : (
                          <span className="text-xs text-gray-400">No aplica</span>
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-center">
                      <span className={`${ESTADOS_PAGO_EQUIPO[fila.estado].badge} gap-1`}>
                        {fila.estado === 'congelado' && <Snowflake size={12} />}
                        {ESTADOS_PAGO_EQUIPO[fila.estado].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-8 text-center text-gray-400">
            {soloPendientes ? 'Ningún equipo tiene pagos pendientes' : 'Aún no hay equipos en este torneo'}
          </p>
        )}
      </div>

      <ConfirmModal
        open={!!confirmar}
        onClose={() => setConfirmar(null)}
        onConfirm={() => aplicarPago(confirmar)}
        title={confirmar?.title}
        message={confirmar?.message}
        confirmText="Confirmar"
        variant="warning"
      />
    </div>
  )
}

function Resumen({ label, cobra, pagados, total }) {
  return (
    <div className="card p-3 text-center">
      <p className="text-2xl font-bold text-gray-900">{cobra ? `${pagados} / ${total}` : '-'}</p>
      <p className="text-xs text-gray-500">{cobra ? label : `${label} (no aplica)`}</p>
    </div>
  )
}

function BotonPago({ pagado, fecha, etiqueta, disabled, onClick }) {
  return (
    <div className="inline-flex flex-col items-center gap-0.5">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={pagado ? 'Marcar como pendiente' : 'Marcar como pagado'}
        aria-label={`${etiqueta}: ${pagado ? 'pagado' : 'pendiente'}`}
        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border transition-colors disabled:opacity-50 ${
          pagado
            ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
            : 'bg-yellow-50 text-yellow-700 border-yellow-200 hover:bg-yellow-100'
        }`}
      >
        {pagado ? <Check size={12} /> : <Clock size={12} />}
        {pagado ? 'Pagado' : 'Pendiente'}
      </button>
      {pagado && fecha && <span className="text-[10px] text-gray-400">{formatDate(fecha)}</span>}
    </div>
  )
}

function CostosTorneo({ torneo, onRefresh }) {
  const [editando, setEditando] = useState(false)
  const [saving, setSaving] = useState(false)
  const [costos, setCostos] = useState({ inscripcion: '', fianza: '' })

  const editar = () => {
    setCostos({ inscripcion: String(torneo.costo_inscripcion ?? 0), fianza: String(torneo.costo_fianza ?? 0) })
    setEditando(true)
  }

  const guardar = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await updateTorneo(torneo.id, {
        costo_inscripcion: Number(costos.inscripcion) || 0,
        costo_fianza: Number(costos.fianza) || 0,
      })
      toast.success('Costos actualizados')
      setEditando(false)
      await onRefresh()
    } catch (error) {
      console.error(error)
      toast.error('Error al guardar los costos')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-bold text-gray-700 flex items-center gap-2"><Wallet size={16} /> Costos por equipo</h3>
        <button onClick={() => (editando ? setEditando(false) : editar())}
          className="text-xs text-primary-600 hover:text-primary-700 flex items-center gap-1">
          <Pencil size={12} /> {editando ? 'Cancelar' : 'Editar'}
        </button>
      </div>
      {editando ? (
        <form onSubmit={guardar} className="flex flex-wrap items-end gap-3">
          {[['inscripcion', 'Inscripción'], ['fianza', 'Fianza']].map(([campo, label]) => (
            <label key={campo} className="flex-1 min-w-[8rem] text-xs text-gray-500">
              {label} (0 = no se cobra)
              <input type="number" min="0" step="0.01" value={costos[campo]}
                onChange={(e) => setCostos(prev => ({ ...prev, [campo]: e.target.value }))}
                className="input text-sm" />
            </label>
          ))}
          <button type="submit" disabled={saving} className="btn-primary btn-sm">{saving ? '...' : 'Guardar'}</button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
          <span>Inscripción: <strong>{cobraInscripcion(torneo) ? formatMoney(torneo.costo_inscripcion) : 'No se cobra'}</strong></span>
          <span>Fianza: <strong>{cobraFianza(torneo) ? formatMoney(torneo.costo_fianza) : 'No se cobra'}</strong></span>
        </div>
      )}
    </div>
  )
}
