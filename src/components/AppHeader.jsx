import { Settings, Cloud, CloudOff } from 'lucide-react'

export default function AppHeader({ serverOnline, syncing, onToggleSettings }) {
  return (
    <header className="bg-white border-b border-neutral-200 sticky top-0 z-40">
      <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-2 h-8 bg-blue-600" />
          <h1 className="text-xl font-light tracking-tight text-blue-600">BIT&Aacute;CORA</h1>
          <span className={`ml-2 flex items-center gap-1 text-xs px-2 py-1 rounded ${serverOnline ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
            {serverOnline ? <><Cloud size={12}/> Online</> : <><CloudOff size={12}/> Offline</>}
          </span>
          {syncing && <span className="text-xs text-blue-500 animate-pulse">Guardando...</span>}
        </div>
        <button onClick={onToggleSettings} className="p-2 hover:bg-neutral-100 rounded transition">
          <Settings size={20} className="text-neutral-600" />
        </button>
      </div>
    </header>
  )
}

