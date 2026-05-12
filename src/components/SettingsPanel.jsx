export default function SettingsPanel({ show, rate, onRateChange }) {
  if (!show) return null

  return (
    <div className="bg-neutral-100 border-b border-neutral-200 px-4 py-5">
      <div className="max-w-5xl mx-auto space-y-2">
        <label className="text-xs font-medium text-neutral-700 tracking-wider block mb-2">TARIFA POR DEFECTO</label>
        <div className="flex items-center gap-2">
          <span className="text-emerald-600">&#8353;</span>
          <input
            type="number"
            value={rate}
            onChange={onRateChange}
            className="w-40 bg-white border border-neutral-300 px-3 py-2 text-sm focus:border-blue-600 outline-none"
          />
        </div>
        <p className="text-xs text-neutral-500 mt-2">
          &#128194; JSON guardados en: <code className="bg-neutral-200 px-1 rounded">server/data/YYYY-MM.json</code>
        </p>
      </div>
    </div>
  )
}
