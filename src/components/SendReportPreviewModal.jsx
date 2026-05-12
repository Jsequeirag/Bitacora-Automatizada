export default function SendReportPreviewModal({
  open,
  onClose,
  onConfirm,
  sendingEmail,
  serverOnline,
  month,
  recipients,
  totalDays,
  totalHours,
  totalAmount
}) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/40 px-4 flex items-center justify-center">
      <div className="w-full max-w-xl bg-white border border-neutral-200 shadow-2xl">
        <div className="px-6 py-4 border-b border-neutral-200">
          <p className="text-sm font-medium text-neutral-900">Confirmar envio de reporte</p>
          <p className="text-xs text-neutral-500 mt-1">Mes seleccionado: {month}</p>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-neutral-50 border border-neutral-200 px-3 py-2">
              <p className="text-xs text-neutral-500">Dias</p>
              <p className="text-sm font-medium text-neutral-900">{totalDays}</p>
            </div>
            <div className="bg-neutral-50 border border-neutral-200 px-3 py-2">
              <p className="text-xs text-neutral-500">Horas</p>
              <p className="text-sm font-medium text-neutral-900">{totalHours}h</p>
            </div>
            <div className="bg-neutral-50 border border-neutral-200 px-3 py-2">
              <p className="text-xs text-neutral-500">Monto</p>
              <p className="text-sm font-medium text-emerald-700">CRC {totalAmount}</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-neutral-700 mb-2">Destinatarios ({recipients.length})</p>
            <div className="max-h-40 overflow-auto border border-neutral-200 bg-neutral-50">
              {recipients.length === 0 ? (
                <p className="text-xs text-neutral-500 px-3 py-2">Sin correos registrados.</p>
              ) : (
                recipients.map((email, idx) => (
                  <div key={`${email}-${idx}`} className="px-3 py-2 text-sm text-neutral-700 border-b border-neutral-200 last:border-b-0">
                    {email}
                  </div>
                ))
              )}
            </div>
          </div>

          {!serverOnline && (
            <div className="bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              El servidor debe estar online para enviar el reporte.
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-100 transition"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            disabled={!serverOnline || sendingEmail || recipients.length === 0}
            className={`px-4 py-2 text-sm font-medium transition ${
              !serverOnline || sendingEmail || recipients.length === 0
                ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {sendingEmail ? 'Enviando...' : 'Confirmar envio'}
          </button>
        </div>
      </div>
    </div>
  )
}
