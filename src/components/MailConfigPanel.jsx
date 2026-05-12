export default function MailConfigPanel({
  mailConfig,
  setMailConfig,
  saveMailConfig,
  serverOnline,
  savingMailCfg,
  reportHistory = []
}) {
  return (
    <div className="bg-white border border-neutral-200 p-6 space-y-5">
      <div>
        <p className="text-sm font-medium text-neutral-900">Configuracion de correo SMTP</p>
        <p className="text-xs text-neutral-500 mt-1">Se guarda en <code className="bg-neutral-100 px-1 rounded">server/data/mail-config.json</code></p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-neutral-700 block mb-1">SMTP Host</label>
          <input
            type="text"
            value={mailConfig.smtpHost}
            onChange={e => setMailConfig(p => ({ ...p, smtpHost: e.target.value }))}
            className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm focus:border-blue-600 outline-none"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-neutral-700 block mb-1">SMTP Port</label>
          <input
            type="number"
            value={mailConfig.smtpPort}
            onChange={e => setMailConfig(p => ({ ...p, smtpPort: parseInt(e.target.value) || 587 }))}
            className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm focus:border-blue-600 outline-none"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-neutral-700 block mb-1">SMTP User</label>
          <input
            type="text"
            value={mailConfig.smtpUser}
            onChange={e => setMailConfig(p => ({ ...p, smtpUser: e.target.value }))}
            className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm focus:border-blue-600 outline-none"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-neutral-700 block mb-1">SMTP Pass</label>
          <input
            type="password"
            value={mailConfig.smtpPass}
            onChange={e => setMailConfig(p => ({ ...p, smtpPass: e.target.value }))}
            className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm focus:border-blue-600 outline-none"
          />
        </div>
        <div className="md:col-span-2">
          <label className="text-xs font-medium text-neutral-700 block mb-1">From (remitente)</label>
          <input
            type="text"
            value={mailConfig.smtpFrom}
            onChange={e => setMailConfig(p => ({ ...p, smtpFrom: e.target.value }))}
            placeholder="Bitacora <correo@dominio.com>"
            className="w-full bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm focus:border-blue-600 outline-none"
          />
        </div>
        <div className="md:col-span-2">
          <label className="inline-flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              checked={mailConfig.smtpSecure}
              onChange={e => setMailConfig(p => ({ ...p, smtpSecure: e.target.checked }))}
            />
            Usar conexion segura (SSL/TLS)
          </label>
        </div>
      </div>

      <div className="pt-2 border-t border-neutral-200">
        <button
          onClick={saveMailConfig}
          disabled={!serverOnline || savingMailCfg}
          className={`px-5 py-2 text-sm font-medium transition ${
            !serverOnline || savingMailCfg
              ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          {savingMailCfg ? 'Guardando...' : 'Guardar configuracion'}
        </button>
      </div>

      <div className="pt-4 border-t border-neutral-200">
        <p className="text-sm font-medium text-neutral-900 mb-2">Historial de envios</p>
        <div className="border border-neutral-200 overflow-auto">
          {reportHistory.length === 0 ? (
            <p className="text-xs text-neutral-500 px-3 py-2">Sin historial por ahora.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-neutral-600">
                <tr>
                  <th className="text-left font-medium px-3 py-2">Fecha</th>
                  <th className="text-left font-medium px-3 py-2">Mes</th>
                  <th className="text-left font-medium px-3 py-2">Horas</th>
                  <th className="text-left font-medium px-3 py-2">Monto</th>
                  <th className="text-left font-medium px-3 py-2">Destinatarios</th>
                  <th className="text-left font-medium px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {reportHistory.map(item => (
                  <tr key={item.id} className="border-t border-neutral-200">
                    <td className="px-3 py-2 text-neutral-700 whitespace-nowrap">{new Date(item.createdAt).toLocaleString('es-CR')}</td>
                    <td className="px-3 py-2 text-neutral-700">{item.month}</td>
                    <td className="px-3 py-2 text-neutral-700">{item.totalHours}h</td>
                    <td className="px-3 py-2 text-emerald-700 font-medium">CRC {item.totalAmount}</td>
                    <td className="px-3 py-2 text-neutral-700">{Array.isArray(item.recipients) ? item.recipients.length : 0}</td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-1 rounded ${item.status === 'ok' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {item.status === 'ok' ? 'ok' : 'error'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
