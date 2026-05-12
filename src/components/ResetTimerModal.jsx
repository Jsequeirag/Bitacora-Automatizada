import { X } from 'lucide-react'

export default function ResetTimerModal({ open, serverOnline, syncing, onClose, onConfirm }) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/40 px-4 flex items-center justify-center">
      <div className="w-full max-w-md bg-white border border-neutral-200 shadow-2xl">
        <div className="px-6 py-5 border-b border-neutral-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-neutral-900">Reiniciar cronometro</p>
            <p className="text-xs text-neutral-500 mt-1">Se guardaran los valores por defecto en el JSON.</p>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-700" aria-label="Cerrar">
            <X size={18}/>
          </button>
        </div>

        <div className="px-6 py-5 space-y-3">
          <p className="text-sm text-neutral-700">
            Esta accion dejara la tarea, subtareas, tiempo acumulado, monto y estado de finalizacion en cero.
          </p>
          {!serverOnline && (
            <div className="bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              El servidor debe estar online para guardar el reinicio.
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex flex-col sm:flex-row gap-2 sm:justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-100 transition">
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            disabled={!serverOnline || syncing}
            className={`px-4 py-2 text-sm font-medium transition ${
              !serverOnline || syncing
                ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                : 'bg-red-600 text-white hover:bg-red-700'
            }`}
          >
            {syncing ? 'Guardando...' : 'Reiniciar y guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}

