import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Trophy, Calendar, Users, X, ChevronRight, ChevronLeft, Clock, MapPin, Check, FileText, Award, Tag, Wallet } from 'lucide-react'
import { getEquipos } from '../../services/equipos.service'
import {
  createTemporada,
  createTorneo,
  addTorneoEquipos,
  getTorneos,
  deleteTorneo,
  getTorneoGameStats,
  uploadReglamento,
  regenerateCalendar,
} from '../../services/torneos.service'
import { createPagos } from '../../services/pagos.service'
import {
  calculateTournamentStats,
  calculateMultiCategoryStats,
} from '../../utils/tournamentScheduler'
import { DIAS_SEMANA, FASES_TORNEO, CATEGORIAS_PREDEFINIDAS, GENEROS_CATEGORIA } from '../../utils/constants'
import { createCategoriasBulk } from '../../services/categorias.service'
import { puedeJugarRegular } from '../../utils/pagos'
import { formatMoney } from '../../utils/formatters'
import ConfirmModal from '../../components/ConfirmModal'
import PagosCheckboxes from '../../components/admin/PagosCheckboxes'
import toast from 'react-hot-toast'

const STEPS_MANUAL = [
  { label: 'Info y Premios', icon: Trophy },
  { label: 'Horarios', icon: Clock },
  { label: 'Equipos', icon: Users },
  { label: 'Confirmar', icon: Check },
]

const STEPS_INSCRIPCION = [
  { label: 'Info y Premios', icon: Trophy },
  { label: 'Horarios', icon: Clock },
  { label: 'Confirmar', icon: Check },
]

export default function AdminTorneoPage() {
  const [torneos, setTorneos] = useState([])
  const [torneoStats, setTorneoStats] = useState({})
  const [loading, setLoading] = useState(true)
  const [showWizard, setShowWizard] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)

  useEffect(() => {
    fetchTorneos()
  }, [])

  const fetchTorneos = async () => {
    try {
      const data = await getTorneos()
      setTorneos(data)
      const stats = {}
      await Promise.all(
        data.map(async (t) => {
          try {
            stats[t.id] = await getTorneoGameStats(t.id)
          } catch {
            stats[t.id] = { total: 0, finalizados: 0 }
          }
        })
      )
      setTorneoStats(stats)
    } catch (error) {
      toast.error('Error al cargar torneos')
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteTorneo = async () => {
    if (!confirmDelete) return
    try {
      await deleteTorneo(confirmDelete.id)
      toast.success('Torneo eliminado')
      setConfirmDelete(null)
      fetchTorneos()
    } catch (error) {
      toast.error('Error al eliminar torneo')
    }
  }

  const handleWizardComplete = () => {
    setShowWizard(false)
    fetchTorneos()
  }

  const getFaseBadge = (fase) => {
    const config = FASES_TORNEO.find(f => f.value === fase) || FASES_TORNEO[0]
    const colorMap = {
      gray: 'bg-gray-100 text-gray-600',
      yellow: 'bg-yellow-100 text-yellow-700',
      blue: 'bg-blue-100 text-blue-700',
      orange: 'bg-orange-100 text-orange-700',
      green: 'bg-green-100 text-green-700',
    }
    return (
      <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${colorMap[config.color] || colorMap.gray}`}>
        {config.label}
      </span>
    )
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="spinner w-8 h-8"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Torneos</h1>
          <p className="text-gray-500 text-sm mt-1">Gestion de torneos y calendarios</p>
        </div>
        <button onClick={() => setShowWizard(true)} className="btn-primary flex items-center gap-2">
          <Plus size={18} />
          Nuevo Torneo
        </button>
      </div>

      {/* Torneo Cards */}
      {torneos.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {torneos.map(torneo => {
            const stats = torneoStats[torneo.id] || {}
            const progress = stats.total > 0 ? Math.round((stats.finalizados / stats.total) * 100) : 0
            return (
              <div key={torneo.id} className="card overflow-hidden">
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-gray-900 truncate">{torneo.nombre}</h3>
                      <p className="text-sm text-gray-500 mt-0.5">
                        {torneo.temporada?.nombre || 'Sin temporada'}
                      </p>
                    </div>
                    {getFaseBadge(torneo.fase)}
                  </div>

                  {/* Stats */}
                  <div className="flex items-center gap-4 text-sm text-gray-500 mb-3">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} />
                      {new Date(torneo.fecha_inicio + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    {torneo.lugar && (
                      <span className="flex items-center gap-1">
                        <MapPin size={14} />
                        {torneo.lugar}
                      </span>
                    )}
                  </div>

                  {/* Progress bar */}
                  {torneo.fase !== 'inscripcion' && (
                    <div className="mb-3">
                      <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>{stats.finalizados || 0} / {stats.total || 0} juegos</span>
                        <span>{progress}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-primary-500 h-2 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {torneo.fase === 'inscripcion' && torneo.fecha_inscripcion_fin && (
                    <div className="mb-3 text-xs text-yellow-700 bg-yellow-50 rounded-lg p-2">
                      Inscripciones hasta: {new Date(torneo.fecha_inscripcion_fin + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/admin/torneos/${torneo.id}`}
                      className="flex-1 text-center text-sm font-medium text-primary-600 hover:text-primary-700 py-2 rounded-lg hover:bg-primary-50 transition-colors"
                    >
                      Ver detalle
                    </Link>
                    <button
                      onClick={() => setConfirmDelete(torneo)}
                      className="text-sm text-red-500 hover:text-red-600 py-2 px-3 rounded-lg hover:bg-red-50 transition-colors"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card p-12 text-center">
          <Trophy size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="font-bold text-gray-900 mb-1">No hay torneos</h3>
          <p className="text-gray-500 text-sm">Crea tu primer torneo para generar el calendario automaticamente</p>
          <button onClick={() => setShowWizard(true)} className="btn-primary mt-4">
            <Plus size={18} className="inline mr-1" />
            Crear Torneo
          </button>
        </div>
      )}

      {/* Wizard Modal */}
      {showWizard && (
        <TorneoWizard
          onClose={() => setShowWizard(false)}
          onComplete={handleWizardComplete}
        />
      )}

      {/* Confirm delete */}
      <ConfirmModal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleDeleteTorneo}
        title="Eliminar torneo"
        message={`¿Estas seguro de eliminar "${confirmDelete?.nombre}"? Se eliminaran todos los juegos asociados.`}
      />
    </div>
  )
}

function TorneoWizard({ onClose, onComplete }) {
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [equiposDisponibles, setEquiposDisponibles] = useState([])
  const [loadingEquipos, setLoadingEquipos] = useState(true)

  // Modo de creacion
  const [modoCreacion, setModoCreacion] = useState('manual')

  // Step 1 - Info
  const [nombre, setNombre] = useState('')
  const [fechaInicio, setFechaInicio] = useState('')
  const [lugar, setLugar] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [premio1, setPremio1] = useState('')
  const [premio2, setPremio2] = useState('')
  const [premio3, setPremio3] = useState('')
  const [costoInscripcion, setCostoInscripcion] = useState('')
  const [costoFianza, setCostoFianza] = useState('')
  const [reglamentoFile, setReglamentoFile] = useState(null)
  const [fechaInscInicio, setFechaInscInicio] = useState('')
  const [fechaInscFin, setFechaInscFin] = useState('')

  // Step 2 - Horarios
  const [diasJuego, setDiasJuego] = useState([])
  const [horarios, setHorarios] = useState(['20:00'])
  const [nuevoHorario, setNuevoHorario] = useState('21:00')

  // Categorias
  const [usaCategorias, setUsaCategorias] = useState(false)
  const [categorias, setCategorias] = useState([])
  const [nuevaCategoria, setNuevaCategoria] = useState('')

  // Step 3 - Equipos (solo modo manual)
  const [equiposSeleccionados, setEquiposSeleccionados] = useState([])
  const [equiposPorCategoria, setEquiposPorCategoria] = useState({})
  const [categoriaActiva, setCategoriaActiva] = useState(null)
  const [pagosEquipos, setPagosEquipos] = useState({})

  const costos = {
    costo_inscripcion: Number(costoInscripcion) || 0,
    costo_fianza: Number(costoFianza) || 0,
  }
  const entraAlRol = (eqId) => puedeJugarRegular(costos, pagosEquipos[eqId])

  const wizardSteps = modoCreacion === 'inscripcion' ? STEPS_INSCRIPCION : STEPS_MANUAL
  const lastStep = wizardSteps.length - 1

  useEffect(() => {
    const fetchEquipos = async () => {
      try {
        const data = await getEquipos(true)
        setEquiposDisponibles(data)
      } catch {
        toast.error('Error al cargar equipos')
      } finally {
        setLoadingEquipos(false)
      }
    }
    fetchEquipos()
  }, [])

  const addCategoria = (catObjOrName) => {
    let catObj
    if (typeof catObjOrName === 'object' && catObjOrName !== null) {
      catObj = catObjOrName
    } else {
      const name = (catObjOrName || nuevaCategoria).trim()
      if (!name) return
      catObj = { nombre: name, descripcion: '', genero: 'cualquiera', anio_min: null, anio_max: null, min_mujeres: 0 }
    }
    if (categorias.find(c => c.nombre === catObj.nombre)) return
    setCategorias(prev => [...prev, catObj])
    setNuevaCategoria('')
    if (!categoriaActiva) setCategoriaActiva(catObj.nombre)
  }

  const removeCategoria = (nombre) => {
    setCategorias(prev => prev.filter(c => c.nombre !== nombre))
    setEquiposPorCategoria(prev => {
      const next = { ...prev }
      delete next[nombre]
      return next
    })
    if (categoriaActiva === nombre) {
      setCategoriaActiva(categorias.find(c => c.nombre !== nombre)?.nombre || null)
    }
  }

  const updateCategoriaField = (nombre, field, value) => {
    setCategorias(prev => prev.map(c => c.nombre === nombre ? { ...c, [field]: value } : c))
  }

  const toggleEquipoCategoria = (eqId) => {
    if (!categoriaActiva) return
    setEquiposPorCategoria(prev => {
      const current = prev[categoriaActiva] || []
      const updated = current.includes(eqId) ? current.filter(id => id !== eqId) : [...current, eqId]
      return { ...prev, [categoriaActiva]: updated }
    })
  }

  const getTotalEquiposPorCategoria = () => {
    return Object.values(equiposPorCategoria).reduce((sum, arr) => sum + arr.length, 0)
  }

  const getEquiposAsignados = () => {
    return new Set(Object.values(equiposPorCategoria).flat())
  }

  const canNext = () => {
    if (step === 0) {
      const baseValid = nombre.trim() && fechaInicio && costos.costo_inscripcion >= 0 && costos.costo_fianza >= 0
      if (usaCategorias && categorias.length === 0) return false
      if (modoCreacion === 'inscripcion') {
        return baseValid && fechaInscInicio && fechaInscFin && fechaInscFin >= fechaInscInicio
      }
      return baseValid
    }
    if (step === 1) return diasJuego.length > 0 && horarios.length > 0
    if (modoCreacion === 'manual' && step === 2) {
      if (usaCategorias) {
        return categorias.every(cat => (equiposPorCategoria[cat.nombre] || []).length >= 2) && getTotalEquiposPorCategoria() >= 3
      }
      return equiposSeleccionados.length >= 3
    }
    return true
  }

  const toggleDia = (value) => {
    setDiasJuego(prev =>
      prev.includes(value) ? prev.filter(d => d !== value) : [...prev, value].sort((a, b) => a - b)
    )
  }

  const addHorario = () => {
    if (nuevoHorario && !horarios.includes(nuevoHorario)) {
      setHorarios(prev => [...prev, nuevoHorario].sort())
    }
  }

  const removeHorario = (h) => {
    setHorarios(prev => prev.filter(x => x !== h))
  }

  const toggleEquipo = (id) => {
    setEquiposSeleccionados(prev =>
      prev.includes(id) ? prev.filter(e => e !== id) : [...prev, id]
    )
  }

  const previewStats = (modoCreacion === 'manual' && step === lastStep)
    ? usaCategorias
      ? calculateMultiCategoryStats(
          Object.fromEntries(categorias.map(c => [c.nombre, (equiposPorCategoria[c.nombre] || []).filter(entraAlRol).length])),
          diasJuego, horarios, fechaInicio
        )
      : calculateTournamentStats(equiposSeleccionados.filter(entraAlRol).length, diasJuego, horarios, fechaInicio)
    : null

  const handleGenerate = async () => {
    setSaving(true)
    try {
      // 1. Crear temporada
      const temporada = await createTemporada({
        nombre: nombre,
        fecha_inicio: fechaInicio,
        activa: true,
      })

      const torneoData = {
        temporada_id: temporada.id,
        nombre,
        fecha_inicio: fechaInicio,
        dias_juego: diasJuego,
        horarios: horarios,
        lugar: lugar || null,
        descripcion: descripcion || null,
        premio_1er_lugar: premio1 || null,
        premio_2do_lugar: premio2 || null,
        premio_3er_lugar: premio3 || null,
        ...costos,
      }

      if (modoCreacion === 'inscripcion') {
        // Modo inscripcion: crear torneo sin calendario
        torneoData.fase = 'inscripcion'
        torneoData.fecha_inscripcion_inicio = fechaInscInicio
        torneoData.fecha_inscripcion_fin = fechaInscFin

        const torneo = await createTorneo(torneoData)

        if (reglamentoFile) {
          await uploadReglamento(torneo.id, reglamentoFile)
        }

        // Crear categorias si aplica
        if (usaCategorias && categorias.length > 0) {
          const categoriasData = categorias.map((cat, i) => ({
            torneo_id: torneo.id,
            nombre: cat.nombre,
            orden: i,
            descripcion: cat.descripcion || null,
            genero: cat.genero || 'cualquiera',
            anio_nacimiento_min: cat.anio_min || null,
            anio_nacimiento_max: cat.anio_max || null,
            min_mujeres: cat.min_mujeres || 0,
          }))
          await createCategoriasBulk(categoriasData)
        }

        toast.success('Torneo creado. Las inscripciones estan abiertas.')
        onComplete()
      } else {
        // Modo manual
        torneoData.fase = 'regular'

        const torneo = await createTorneo(torneoData)

        if (reglamentoFile) {
          await uploadReglamento(torneo.id, reglamentoFile)
        }

        if (usaCategorias && categorias.length > 0) {
          // Crear categorias en BD
          const categoriasData = categorias.map((cat, i) => ({
            torneo_id: torneo.id,
            nombre: cat.nombre,
            orden: i,
            descripcion: cat.descripcion || null,
            genero: cat.genero || 'cualquiera',
            anio_nacimiento_min: cat.anio_min || null,
            anio_nacimiento_max: cat.anio_max || null,
            min_mujeres: cat.min_mujeres || 0,
          }))
          const createdCats = await createCategoriasBulk(categoriasData)
          const catMap = {}
          createdCats.forEach(c => { catMap[c.nombre] = c.id })

          // Agregar equipos con categoria
          const equiposConCat = []
          for (const cat of categorias) {
            const ids = equiposPorCategoria[cat.nombre] || []
            ids.forEach(eqId => {
              equiposConCat.push({ id: eqId, categoriaId: catMap[cat.nombre] })
            })
          }
          await addTorneoEquipos(torneo.id, equiposConCat)
        } else {
          await addTorneoEquipos(torneo.id, equiposSeleccionados)
        }

        // Registrar pagos y generar el rol de juegos con los equipos habilitados
        const equipoIds = usaCategorias ? [...getEquiposAsignados()] : equiposSeleccionados
        await createPagos(equipoIds.map(eqId => ({
          torneo_id: torneo.id,
          equipo_id: eqId,
          inscripcion_pagada: !!pagosEquipos[eqId]?.inscripcion_pagada,
          fianza_pagada: !!pagosEquipos[eqId]?.fianza_pagada,
        })))
        const { newGames } = await regenerateCalendar(torneo.id)
        toast.success(`Torneo creado con ${newGames} juegos${usaCategorias ? ` en ${categorias.length} categorias` : ''}`)

        onComplete()
      }
    } catch (error) {
      console.error(error)
      toast.error('Error al generar torneo: ' + (error.message || ''))
    } finally {
      setSaving(false)
    }
  }

  // Determinar que step de contenido mostrar
  const getContentStep = () => {
    if (modoCreacion === 'manual') return step
    // En modo inscripcion: step 0=info, step 1=horarios, step 2=preview
    if (step === 0) return 0
    if (step === 1) return 1
    if (step === 2) return 'preview-inscripcion'
    return step
  }

  const contentStep = getContentStep()

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-gray-600 bg-opacity-75" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">Nuevo Torneo</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center justify-between">
            {wizardSteps.map((s, i) => {
              const Icon = s.icon
              const isActive = i === step
              const isCompleted = i < step
              return (
                <div key={i} className="flex items-center gap-2">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                    isActive ? 'bg-primary-500 text-white' :
                    isCompleted ? 'bg-green-500 text-white' :
                    'bg-gray-200 text-gray-500'
                  }`}>
                    {isCompleted ? <Check size={16} /> : <Icon size={16} />}
                  </div>
                  <span className={`text-sm font-medium hidden sm:inline ${
                    isActive ? 'text-primary-600' : isCompleted ? 'text-green-600' : 'text-gray-400'
                  }`}>
                    {s.label}
                  </span>
                  {i < wizardSteps.length - 1 && (
                    <ChevronRight size={16} className="text-gray-300 mx-1" />
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {contentStep === 0 && (
            <StepInfo
              nombre={nombre} setNombre={setNombre}
              fechaInicio={fechaInicio} setFechaInicio={setFechaInicio}
              lugar={lugar} setLugar={setLugar}
              descripcion={descripcion} setDescripcion={setDescripcion}
              premio1={premio1} setPremio1={setPremio1}
              premio2={premio2} setPremio2={setPremio2}
              premio3={premio3} setPremio3={setPremio3}
              costoInscripcion={costoInscripcion} setCostoInscripcion={setCostoInscripcion}
              costoFianza={costoFianza} setCostoFianza={setCostoFianza}
              reglamentoFile={reglamentoFile} setReglamentoFile={setReglamentoFile}
              modoCreacion={modoCreacion} setModoCreacion={setModoCreacion}
              fechaInscInicio={fechaInscInicio} setFechaInscInicio={setFechaInscInicio}
              fechaInscFin={fechaInscFin} setFechaInscFin={setFechaInscFin}
              usaCategorias={usaCategorias} setUsaCategorias={setUsaCategorias}
              categorias={categorias} addCategoria={addCategoria} removeCategoria={removeCategoria} updateCategoriaField={updateCategoriaField}
              nuevaCategoria={nuevaCategoria} setNuevaCategoria={setNuevaCategoria}
            />
          )}
          {contentStep === 1 && (
            <StepHorarios
              diasJuego={diasJuego} toggleDia={toggleDia}
              horarios={horarios} addHorario={addHorario} removeHorario={removeHorario}
              nuevoHorario={nuevoHorario} setNuevoHorario={setNuevoHorario}
            />
          )}
          {contentStep === 2 && modoCreacion === 'manual' && (
            <StepEquipos
              equipos={equiposDisponibles}
              loading={loadingEquipos}
              seleccionados={equiposSeleccionados}
              toggle={toggleEquipo}
              usaCategorias={usaCategorias}
              categorias={categorias}
              equiposPorCategoria={equiposPorCategoria}
              toggleEquipoCategoria={toggleEquipoCategoria}
              categoriaActiva={categoriaActiva}
              setCategoriaActiva={setCategoriaActiva}
              equiposAsignados={getEquiposAsignados()}
            />
          )}
          {contentStep === 2 && modoCreacion === 'manual' && (
            <PagosSeleccionados
              equipos={equiposDisponibles.filter(e =>
                usaCategorias ? getEquiposAsignados().has(e.id) : equiposSeleccionados.includes(e.id)
              )}
              pagos={pagosEquipos}
              setPagos={setPagosEquipos}
              entraAlRol={entraAlRol}
            />
          )}
          {((contentStep === 3 && modoCreacion === 'manual') || contentStep === 'preview-inscripcion') && (
            <StepPreview
              nombre={nombre}
              fechaInicio={fechaInicio}
              lugar={lugar}
              descripcion={descripcion}
              premio1={premio1} premio2={premio2} premio3={premio3}
              costos={costos}
              entraAlRol={entraAlRol}
              diasJuego={diasJuego}
              horarios={horarios}
              equipos={modoCreacion === 'manual'
                ? usaCategorias
                  ? equiposDisponibles.filter(e => getEquiposAsignados().has(e.id))
                  : equiposDisponibles.filter(e => equiposSeleccionados.includes(e.id))
                : []}
              stats={previewStats}
              modoCreacion={modoCreacion}
              fechaInscInicio={fechaInscInicio}
              fechaInscFin={fechaInscFin}
              reglamentoFile={reglamentoFile}
              usaCategorias={usaCategorias}
              categorias={categorias}
              equiposPorCategoria={equiposPorCategoria}
              equiposDisponibles={equiposDisponibles}
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 bg-gray-50">
          <button
            onClick={() => step > 0 ? setStep(step - 1) : onClose()}
            className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-800"
            disabled={saving}
          >
            <ChevronLeft size={18} />
            {step > 0 ? 'Anterior' : 'Cancelar'}
          </button>

          {step < lastStep ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={!canNext()}
              className="btn-primary flex items-center gap-1"
            >
              Siguiente
              <ChevronRight size={18} />
            </button>
          ) : (
            <button
              onClick={handleGenerate}
              disabled={saving}
              className="btn-primary flex items-center gap-2"
            >
              {saving ? (
                <>
                  <div className="spinner w-4 h-4 border-white border-t-transparent"></div>
                  Generando...
                </>
              ) : modoCreacion === 'inscripcion' ? (
                <>
                  <Trophy size={18} />
                  Crear Torneo
                </>
              ) : (
                <>
                  <Trophy size={18} />
                  Generar Calendario
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function StepInfo({
  nombre, setNombre, fechaInicio, setFechaInicio, lugar, setLugar,
  descripcion, setDescripcion,
  premio1, setPremio1, premio2, setPremio2, premio3, setPremio3,
  costoInscripcion, setCostoInscripcion, costoFianza, setCostoFianza,
  reglamentoFile, setReglamentoFile,
  modoCreacion, setModoCreacion,
  fechaInscInicio, setFechaInscInicio, fechaInscFin, setFechaInscFin,
  usaCategorias, setUsaCategorias,
  categorias, addCategoria, removeCategoria, updateCategoriaField,
  nuevaCategoria, setNuevaCategoria,
}) {
  return (
    <div className="space-y-4">
      {/* Modo de creacion */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Modo de creacion</label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setModoCreacion('manual')}
            className={`p-3 rounded-xl border-2 text-left transition-colors ${
              modoCreacion === 'manual' ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <p className="font-medium text-sm text-gray-900">Seleccion Manual</p>
            <p className="text-xs text-gray-500">Elegir equipos existentes</p>
          </button>
          <button
            type="button"
            onClick={() => setModoCreacion('inscripcion')}
            className={`p-3 rounded-xl border-2 text-left transition-colors ${
              modoCreacion === 'inscripcion' ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <p className="font-medium text-sm text-gray-900">Inscripcion Publica</p>
            <p className="text-xs text-gray-500">Los equipos se inscriben online</p>
          </button>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Nombre del torneo *</label>
        <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej: Torneo Verano 2026" className="input" />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Descripcion (opcional)</label>
        <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
          className="input" rows={2} placeholder="Descripcion del torneo..." />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de inicio del torneo *</label>
          <input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="input" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Lugar (opcional)</label>
          <input type="text" value={lugar} onChange={(e) => setLugar(e.target.value)}
            placeholder="Ej: Gimnasio Municipal" className="input" />
        </div>
      </div>

      {/* Fechas de inscripcion (solo modo inscripcion) */}
      {modoCreacion === 'inscripcion' && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Inicio inscripciones *</label>
            <input type="date" value={fechaInscInicio} onChange={(e) => setFechaInscInicio(e.target.value)} className="input" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fin inscripciones *</label>
            <input type="date" value={fechaInscFin} onChange={(e) => setFechaInscFin(e.target.value)} className="input" />
          </div>
        </div>
      )}

      {/* Categorias */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          <Tag size={14} className="inline mr-1" />
          Categorias
        </label>
        <div className="flex items-center gap-3 mb-3">
          <button
            type="button"
            onClick={() => setUsaCategorias(false)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              !usaCategorias ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Sin categorias
          </button>
          <button
            type="button"
            onClick={() => setUsaCategorias(true)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              usaCategorias ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Con categorias
          </button>
        </div>
        {usaCategorias && (
          <div className="space-y-3 bg-gray-50 rounded-xl p-4">
            {/* Chips de categorias agregadas */}
            {categorias.length > 0 && (
              <div className="space-y-3">
                {categorias.map(cat => (
                  <div key={cat.nombre} className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm text-gray-900">{cat.nombre}</span>
                      <button type="button" onClick={() => removeCategoria(cat.nombre)} className="text-red-400 hover:text-red-600">
                        <X size={16} />
                      </button>
                    </div>
                    {/* Descripcion */}
                    <input
                      type="text"
                      value={cat.descripcion || ''}
                      onChange={(e) => updateCategoriaField(cat.nombre, 'descripcion', e.target.value)}
                      placeholder="Descripcion (opcional)"
                      className="input text-xs w-full"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      {/* Genero */}
                      <div>
                        <label className="block text-xs text-gray-500 mb-0.5">Genero</label>
                        <select
                          value={cat.genero || 'cualquiera'}
                          onChange={(e) => updateCategoriaField(cat.nombre, 'genero', e.target.value)}
                          className="input text-xs w-full"
                        >
                          {GENEROS_CATEGORIA.map(g => (
                            <option key={g.value} value={g.value}>{g.label}</option>
                          ))}
                        </select>
                      </div>
                      {/* Min mujeres (solo si mixto) */}
                      {cat.genero === 'mixto' && (
                        <div>
                          <label className="block text-xs text-gray-500 mb-0.5">Min. mujeres</label>
                          <input
                            type="number"
                            min="0"
                            value={cat.min_mujeres || 0}
                            onChange={(e) => updateCategoriaField(cat.nombre, 'min_mujeres', parseInt(e.target.value) || 0)}
                            className="input text-xs w-full"
                          />
                        </div>
                      )}
                    </div>
                    {/* Rango de edad */}
                    <div>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!cat.anio_min && !cat.anio_max}
                          onChange={(e) => {
                            if (e.target.checked) {
                              updateCategoriaField(cat.nombre, 'anio_min', null)
                              updateCategoriaField(cat.nombre, 'anio_max', null)
                            } else {
                              updateCategoriaField(cat.nombre, 'anio_min', 2008)
                              updateCategoriaField(cat.nombre, 'anio_max', 2010)
                            }
                          }}
                          className="rounded border-gray-300 text-primary-500 focus:ring-primary-500"
                        />
                        <span className="text-xs text-gray-600">Libre (todas las edades)</span>
                      </label>
                      {(cat.anio_min || cat.anio_max) && (
                        <div className="grid grid-cols-2 gap-2 mt-2">
                          <div>
                            <label className="block text-xs text-gray-500 mb-0.5">Año nacimiento desde</label>
                            <input
                              type="number"
                              min="1950"
                              max="2030"
                              value={cat.anio_min || ''}
                              onChange={(e) => updateCategoriaField(cat.nombre, 'anio_min', e.target.value ? parseInt(e.target.value) : null)}
                              placeholder="Ej: 2008"
                              className="input text-xs w-full"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-500 mb-0.5">Año nacimiento hasta</label>
                            <input
                              type="number"
                              min="1950"
                              max="2030"
                              value={cat.anio_max || ''}
                              onChange={(e) => updateCategoriaField(cat.nombre, 'anio_max', e.target.value ? parseInt(e.target.value) : null)}
                              placeholder="Ej: 2010"
                              className="input text-xs w-full"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {/* Input + boton para agregar */}
            <div className="flex gap-2">
              <input
                type="text"
                value={nuevaCategoria}
                onChange={(e) => setNuevaCategoria(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategoria() } }}
                placeholder="Nombre de categoria"
                className="input flex-1 text-sm"
              />
              <button type="button" onClick={addCategoria} className="btn-primary px-3" disabled={!nuevaCategoria.trim()}>
                <Plus size={16} />
              </button>
            </div>
            {/* Sugerencias */}
            <div>
              <p className="text-xs text-gray-500 mb-1">Sugerencias:</p>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIAS_PREDEFINIDAS.filter(c => !categorias.find(cat => cat.nombre === c.nombre)).map(sug => (
                  <button
                    key={sug.nombre}
                    type="button"
                    onClick={() => addCategoria(sug)}
                    className="text-xs px-2 py-1 rounded-md bg-white border border-gray-200 text-gray-600 hover:border-primary-300 hover:text-primary-600 transition-colors"
                  >
                    + {sug.nombre}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Costos */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          <Wallet size={14} className="inline mr-1" />
          Costos por equipo
        </label>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="costo-inscripcion" className="block text-xs text-gray-500 mb-1">Pago de inscripción ($)</label>
            <input id="costo-inscripcion" type="number" min="0" step="0.01" value={costoInscripcion}
              onChange={(e) => setCostoInscripcion(e.target.value)} className="input text-sm" placeholder="Ej: 1500" />
          </div>
          <div>
            <label htmlFor="costo-fianza" className="block text-xs text-gray-500 mb-1">Pago de fianza ($)</label>
            <input id="costo-fianza" type="number" min="0" step="0.01" value={costoFianza}
              onChange={(e) => setCostoFianza(e.target.value)} className="input text-sm" placeholder="Ej: 500" />
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-1">Deja en blanco o en 0 lo que no se cobre en este torneo.</p>
      </div>

      {/* Premios */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          <Award size={14} className="inline mr-1" />
          Premiacion (opcional)
        </label>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">1er lugar</label>
            <input type="text" value={premio1} onChange={(e) => setPremio1(e.target.value)}
              className="input text-sm" placeholder="Ej: Trofeo + $5000" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">2do lugar</label>
            <input type="text" value={premio2} onChange={(e) => setPremio2(e.target.value)}
              className="input text-sm" placeholder="Ej: $3000" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">3er lugar</label>
            <input type="text" value={premio3} onChange={(e) => setPremio3(e.target.value)}
              className="input text-sm" placeholder="Ej: $1000" />
          </div>
        </div>
      </div>

      {/* Reglamento PDF */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          <FileText size={14} className="inline mr-1" />
          Reglamento PDF (opcional)
        </label>
        <input
          type="file"
          accept=".pdf"
          onChange={(e) => {
            const file = e.target.files[0]
            if (file && file.size > 10 * 1024 * 1024) {
              toast.error('El archivo no debe superar 10MB')
              return
            }
            setReglamentoFile(file || null)
          }}
          className="input text-sm"
        />
        {reglamentoFile && (
          <p className="text-xs text-gray-500 mt-1">{reglamentoFile.name} ({(reglamentoFile.size / 1024 / 1024).toFixed(1)}MB)</p>
        )}
      </div>
    </div>
  )
}

function StepHorarios({ diasJuego, toggleDia, horarios, addHorario, removeHorario, nuevoHorario, setNuevoHorario }) {
  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Dias de juego *</label>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {DIAS_SEMANA.map(dia => (
            <button
              key={dia.value}
              type="button"
              onClick={() => toggleDia(dia.value)}
              className={`py-2.5 px-2 rounded-lg text-sm font-medium text-center transition-colors ${
                diasJuego.includes(dia.value)
                  ? 'bg-primary-500 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {dia.abbr}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Horarios de juego *</label>
        <div className="flex flex-wrap gap-2 mb-3">
          {horarios.map(h => (
            <span key={h} className="inline-flex items-center gap-1 bg-primary-50 text-primary-700 px-3 py-1.5 rounded-lg text-sm font-medium">
              <Clock size={14} />
              {h}
              <button onClick={() => removeHorario(h)} className="ml-1 text-primary-400 hover:text-primary-600">
                <X size={14} />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input type="time" value={nuevoHorario} onChange={(e) => setNuevoHorario(e.target.value)} className="input flex-1" />
          <button type="button" onClick={addHorario} className="btn-primary px-4">
            <Plus size={18} />
          </button>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Cada horario es un slot de juego. Si tienes 2 horarios, se juegan 2 partidos por dia de juego.
        </p>
      </div>
    </div>
  )
}

function StepEquipos({ equipos, loading, seleccionados, toggle, usaCategorias, categorias, equiposPorCategoria, toggleEquipoCategoria, categoriaActiva, setCategoriaActiva, equiposAsignados }) {
  if (loading) {
    return <div className="flex justify-center py-8"><div className="spinner w-8 h-8"></div></div>
  }

  if (usaCategorias && categorias.length > 0) {
    const currentCatEquipos = equiposPorCategoria[categoriaActiva] || []
    // Equipos asignados a OTRAS categorias
    const asignadosOtras = new Set()
    Object.entries(equiposPorCategoria).forEach(([cat, ids]) => {
      if (cat !== categoriaActiva) ids.forEach(id => asignadosOtras.add(id))
    })

    return (
      <div>
        {/* Category tabs */}
        <div className="flex flex-wrap gap-2 mb-4">
          {categorias.map(cat => {
            const count = (equiposPorCategoria[cat.nombre] || []).length
            const isActive = cat.nombre === categoriaActiva
            return (
              <button
                key={cat.nombre}
                type="button"
                onClick={() => setCategoriaActiva(cat.nombre)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {cat.nombre} ({count})
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between mb-3">
          <label className="text-sm font-medium text-gray-700">
            Equipos para <span className="text-primary-600">{categoriaActiva}</span> (min. 2)
          </label>
          <span className={`text-sm font-bold ${currentCatEquipos.length >= 2 ? 'text-green-600' : 'text-gray-400'}`}>
            {currentCatEquipos.length} seleccionados
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto">
          {equipos.map(equipo => {
            const selected = currentCatEquipos.includes(equipo.id)
            const disabledByOther = asignadosOtras.has(equipo.id)
            return (
              <button
                key={equipo.id}
                type="button"
                onClick={() => !disabledByOther && toggleEquipoCategoria(equipo.id)}
                disabled={disabledByOther}
                className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${
                  selected ? 'border-primary-500 bg-primary-50'
                  : disabledByOther ? 'border-gray-100 bg-gray-50 opacity-50 cursor-not-allowed'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                {equipo.logo_url ? (
                  <img src={equipo.logo_url} alt={equipo.nombre} className="w-10 h-10 rounded-full object-contain" />
                ) : (
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold"
                    style={{ backgroundColor: equipo.color_primario || '#6B7280' }}
                  >
                    {(equipo.nombre_corto || equipo.nombre || '').substring(0, 3).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 text-sm truncate">{equipo.nombre}</p>
                  <p className="text-xs text-gray-500">
                    {disabledByOther
                      ? `Asignado a otra categoria`
                      : equipo.nombre_corto}
                  </p>
                </div>
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  selected ? 'border-primary-500 bg-primary-500' : 'border-gray-300'
                }`}>
                  {selected && <Check size={12} className="text-white" />}
                </div>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // Modo sin categorias
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <label className="text-sm font-medium text-gray-700">Selecciona equipos (minimo 3)</label>
        <span className={`text-sm font-bold ${seleccionados.length >= 3 ? 'text-green-600' : 'text-gray-400'}`}>
          {seleccionados.length} seleccionados
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto">
        {equipos.map(equipo => {
          const selected = seleccionados.includes(equipo.id)
          return (
            <button
              key={equipo.id}
              type="button"
              onClick={() => toggle(equipo.id)}
              className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${
                selected
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              {equipo.logo_url ? (
                <img src={equipo.logo_url} alt={equipo.nombre} className="w-10 h-10 rounded-full object-contain" />
              ) : (
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold"
                  style={{ backgroundColor: equipo.color_primario || '#6B7280' }}
                >
                  {(equipo.nombre_corto || equipo.nombre || '').substring(0, 3).toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 text-sm truncate">{equipo.nombre}</p>
                <p className="text-xs text-gray-500">{equipo.nombre_corto}</p>
              </div>
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                selected ? 'border-primary-500 bg-primary-500' : 'border-gray-300'
              }`}>
                {selected && <Check size={12} className="text-white" />}
              </div>
            </button>
          )
        })}
      </div>
      {equipos.length === 0 && (
        <p className="text-center text-gray-400 py-8">No hay equipos activos</p>
      )}
    </div>
  )
}

function PagosSeleccionados({ equipos, pagos, setPagos, entraAlRol }) {
  if (equipos.length === 0) return null
  const fuera = equipos.filter(e => !entraAlRol(e.id)).length

  return (
    <div className="mt-5">
      <h4 className="text-sm font-medium text-gray-700 mb-2">Pagos de los equipos seleccionados</h4>
      <div className="border border-gray-200 rounded-xl divide-y divide-gray-100">
        {equipos.map(equipo => (
          <div key={equipo.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span className="text-sm font-medium text-gray-900">{equipo.nombre}</span>
            <PagosCheckboxes
              value={pagos[equipo.id]}
              onChange={(value) => setPagos(prev => ({ ...prev, [equipo.id]: value }))}
            />
          </div>
        ))}
      </div>
      {fuera > 0 && (
        <p className="text-xs text-yellow-700 mt-2">
          {fuera} equipo(s) sin inscripción pagada no aparecerán en el rol de juegos hasta que confirmes su pago.
        </p>
      )}
    </div>
  )
}

function StepPreview({
  costos, entraAlRol,
  nombre, fechaInicio, lugar, descripcion,
  premio1, premio2, premio3,
  diasJuego, horarios, equipos, stats,
  modoCreacion, fechaInscInicio, fechaInscFin, reglamentoFile,
  usaCategorias, categorias, equiposPorCategoria, equiposDisponibles,
}) {
  const diasLabels = diasJuego.map(d => DIAS_SEMANA.find(dia => dia.value === d)?.abbr).join(', ')

  return (
    <div className="space-y-5">
      <div className="bg-gray-50 rounded-xl p-4">
        <h3 className="font-bold text-gray-900 text-lg mb-1">{nombre}</h3>
        {descripcion && <p className="text-sm text-gray-600 mb-2">{descripcion}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500">
          <span>Inicio: {new Date(fechaInicio + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          {lugar && <span>Lugar: {lugar}</span>}
        </div>
      </div>

      {/* Premios */}
      {(premio1 || premio2 || premio3) && (
        <div>
          <h4 className="text-sm font-medium text-gray-700 mb-2">Premiacion</h4>
          <div className="grid grid-cols-3 gap-2">
            {premio1 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-2 text-center">
                <p className="text-xs text-yellow-600 font-medium">1er lugar</p>
                <p className="text-sm font-bold text-yellow-800">{premio1}</p>
              </div>
            )}
            {premio2 && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-2 text-center">
                <p className="text-xs text-gray-500 font-medium">2do lugar</p>
                <p className="text-sm font-bold text-gray-700">{premio2}</p>
              </div>
            )}
            {premio3 && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-2 text-center">
                <p className="text-xs text-orange-600 font-medium">3er lugar</p>
                <p className="text-sm font-bold text-orange-700">{premio3}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="bg-gray-50 rounded-lg p-3 space-y-1 text-sm text-gray-600">
        <p><span className="font-medium">Inscripción por equipo:</span> {costos.costo_inscripcion > 0 ? formatMoney(costos.costo_inscripcion) : 'No se cobra'}</p>
        <p><span className="font-medium">Fianza por equipo:</span> {costos.costo_fianza > 0 ? formatMoney(costos.costo_fianza) : 'No se cobra'}</p>
      </div>

      {reglamentoFile && (
        <div className="flex items-center gap-2 text-sm text-gray-600 bg-blue-50 rounded-lg p-3">
          <FileText size={16} className="text-blue-500" />
          Reglamento: {reglamentoFile.name}
        </div>
      )}

      {modoCreacion === 'inscripcion' ? (
        <>
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
            <h4 className="text-sm font-medium text-yellow-800 mb-2">Periodo de inscripcion</h4>
            <div className="flex gap-4 text-sm text-yellow-700">
              <span>Desde: {new Date(fechaInscInicio + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
              <span>Hasta: {new Date(fechaInscFin + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Configuracion de horarios</h4>
            <div className="bg-gray-50 rounded-lg p-3 space-y-1 text-sm text-gray-600">
              <p><span className="font-medium">Dias:</span> {diasLabels}</p>
              <p><span className="font-medium">Horarios:</span> {horarios.join(', ')}</p>
            </div>
          </div>

          {/* Categorias en modo inscripcion */}
          {usaCategorias && categorias?.length > 0 && (
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-2">Categorías ({categorias.length})</h4>
              <div className="space-y-2">
                {categorias.map(cat => (
                  <div key={cat.nombre} className="bg-gray-50 rounded-lg p-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-700">{cat.nombre}</span>
                      {cat.genero && cat.genero !== 'cualquiera' && (
                        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${cat.genero === 'varonil' ? 'bg-blue-100 text-blue-700' : cat.genero === 'femenil' ? 'bg-pink-100 text-pink-700' : 'bg-purple-100 text-purple-700'}`}>
                          {cat.genero === 'varonil' ? 'Solo Hombres' : cat.genero === 'femenil' ? 'Solo Mujeres' : `Mixto (min. ${cat.min_mujeres || 0} mujeres)`}
                        </span>
                      )}
                      {(cat.anio_min || cat.anio_max) && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                          {cat.anio_min && cat.anio_max ? `Nacidos ${cat.anio_min}–${cat.anio_max}` : cat.anio_min ? `Desde ${cat.anio_min}` : `Hasta ${cat.anio_max}`}
                        </span>
                      )}
                    </div>
                    {cat.descripcion && <p className="text-xs text-gray-500 mt-1">{cat.descripcion}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-800">
              Se creara el torneo en fase de <strong>inscripcion</strong>. Los equipos podran inscribirse en la pagina publica. Una vez cerradas las inscripciones, podras revisar, aprobar equipos e iniciar el torneo desde el detalle del torneo.
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-blue-50 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-blue-700">{stats?.totalGames || 0}</p>
              <p className="text-xs text-blue-600 font-medium">Juegos totales</p>
            </div>
            <div className="bg-green-50 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-green-700">{stats?.totalRounds || stats?.perCategory?.[0]?.stats?.totalRounds || 0}</p>
              <p className="text-xs text-green-600 font-medium">Jornadas</p>
            </div>
            <div className="bg-orange-50 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-orange-700">{stats?.estimatedWeeks || 0}</p>
              <p className="text-xs text-orange-600 font-medium">Semanas aprox.</p>
            </div>
            <div className="bg-purple-50 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-purple-700">
                {stats?.estimatedEndDate
                  ? new Date(stats.estimatedEndDate + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })
                  : '-'}
              </p>
              <p className="text-xs text-purple-600 font-medium">Fecha estimada fin</p>
            </div>
          </div>

          {/* Desglose por categoria */}
          {usaCategorias && stats?.perCategory && (
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-2">Desglose por categoria</h4>
              <div className="space-y-2">
                {stats.perCategory.map(pc => {
                  const cat = categorias.find(c => c.nombre === pc.name)
                  return (
                    <div key={pc.name} className="bg-gray-50 rounded-lg p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-gray-700">{pc.name}</span>
                          {cat?.genero && cat.genero !== 'cualquiera' && (
                            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${cat.genero === 'varonil' ? 'bg-blue-100 text-blue-700' : cat.genero === 'femenil' ? 'bg-pink-100 text-pink-700' : 'bg-purple-100 text-purple-700'}`}>
                              {cat.genero === 'varonil' ? 'Solo Hombres' : cat.genero === 'femenil' ? 'Solo Mujeres' : `Mixto (min. ${cat.min_mujeres || 0} mujeres)`}
                            </span>
                          )}
                          {(cat?.anio_min || cat?.anio_max) && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                              {cat.anio_min && cat.anio_max ? `Nacidos ${cat.anio_min}–${cat.anio_max}` : cat.anio_min ? `Desde ${cat.anio_min}` : `Hasta ${cat.anio_max}`}
                            </span>
                          )}
                        </div>
                        <span className="text-sm text-gray-500">
                          {(equiposPorCategoria?.[pc.name] || []).length} equipos · {pc.stats.totalGames} juegos
                        </span>
                      </div>
                      {cat?.descripcion && <p className="text-xs text-gray-500 mt-1">{cat.descripcion}</p>}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Configuracion</h4>
            <div className="bg-gray-50 rounded-lg p-3 space-y-1 text-sm text-gray-600">
              <p><span className="font-medium">Dias:</span> {diasLabels}</p>
              <p><span className="font-medium">Horarios:</span> {horarios.join(', ')}</p>
              <p><span className="font-medium">Slots por dia:</span> {horarios.length} juego{horarios.length > 1 ? 's' : ''}</p>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">
              Equipos ({equipos.length})
              {usaCategorias && categorias?.length > 0 && ` en ${categorias.length} categorias`}
            </h4>
            {usaCategorias && categorias?.length > 0 ? (
              <div className="space-y-3">
                {categorias.map(cat => {
                  const catEquipoIds = equiposPorCategoria?.[cat.nombre] || []
                  const catEquipos = (equiposDisponibles || []).filter(e => catEquipoIds.includes(e.id))
                  return (
                    <div key={cat.nombre}>
                      <div className="mb-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium text-primary-600">{cat.nombre}</span>
                          {cat.genero && cat.genero !== 'cualquiera' && (
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${cat.genero === 'varonil' ? 'bg-blue-100 text-blue-700' : cat.genero === 'femenil' ? 'bg-pink-100 text-pink-700' : 'bg-purple-100 text-purple-700'}`}>
                              {cat.genero === 'varonil' ? 'Hombres' : cat.genero === 'femenil' ? 'Mujeres' : `Mixto (${cat.min_mujeres || 0}F)`}
                            </span>
                          )}
                          {(cat.anio_min || cat.anio_max) && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">
                              {cat.anio_min && cat.anio_max ? `${cat.anio_min}–${cat.anio_max}` : cat.anio_min ? `Desde ${cat.anio_min}` : `Hasta ${cat.anio_max}`}
                            </span>
                          )}
                        </div>
                        {cat.descripcion && <p className="text-[11px] text-gray-400 mt-0.5">{cat.descripcion}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {catEquipos.map(eq => (
                          <span key={eq.id} className="inline-flex items-center gap-1.5 bg-gray-100 px-3 py-1.5 rounded-lg text-sm">
                            {eq.logo_url ? (
                              <img src={eq.logo_url} alt="" className="w-5 h-5 rounded-full object-contain" />
                            ) : (
                              <span
                                className="w-5 h-5 rounded-full inline-flex items-center justify-center text-white text-[10px] font-bold"
                                style={{ backgroundColor: eq.color_primario || '#6B7280' }}
                              >
                                {(eq.nombre_corto || '').substring(0, 2).toUpperCase()}
                              </span>
                            )}
                            {eq.nombre_corto || eq.nombre}
                          </span>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {equipos.map(eq => (
                  <span key={eq.id} className="inline-flex items-center gap-1.5 bg-gray-100 px-3 py-1.5 rounded-lg text-sm">
                    {eq.logo_url ? (
                      <img src={eq.logo_url} alt="" className="w-5 h-5 rounded-full object-contain" />
                    ) : (
                      <span
                        className="w-5 h-5 rounded-full inline-flex items-center justify-center text-white text-[10px] font-bold"
                        style={{ backgroundColor: eq.color_primario || '#6B7280' }}
                      >
                        {(eq.nombre_corto || '').substring(0, 2).toUpperCase()}
                      </span>
                    )}
                    {eq.nombre_corto || eq.nombre}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <p className="text-sm text-yellow-800">
              Al confirmar se creara la temporada, el torneo y se generaran <strong>{stats?.totalGames || 0} juegos</strong> automaticamente en el calendario.
              {usaCategorias && categorias?.length > 0 && ` Los partidos se generaran por categoria, sin cruces entre ellas.`}
              {equipos.some(e => !entraAlRol(e.id)) && ` ${equipos.filter(e => !entraAlRol(e.id)).length} equipo(s) sin inscripción pagada quedarán fuera del rol de juegos por ahora.`}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
