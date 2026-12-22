/**
 * Casillas de inscripcion y fianza para equipos dados de alta por el administrador
 */
export default function PagosCheckboxes({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {[
        { campo: 'inscripcion_pagada', label: 'Inscripción pagada' },
        { campo: 'fianza_pagada', label: 'Fianza pagada' },
      ].map(({ campo, label }) => (
        <label key={campo} className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={!!value?.[campo]}
            onChange={(e) => onChange({ ...value, [campo]: e.target.checked })}
            className="w-4 h-4 rounded border-gray-300 accent-primary-500"
          />
          {label}
        </label>
      ))}
    </div>
  )
}
