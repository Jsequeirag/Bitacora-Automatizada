export default function TabsBar({ view, onSelect }) {
  return (
    <div className="bg-white border-b border-neutral-200">
      <div className="max-w-5xl mx-auto px-4 flex">
        {[['timer','CRONOMETRO'],['dashboard','TIMELINE'],['mail','CORREO']].map(([v, label]) => (
          <button
            key={v}
            onClick={() => onSelect(v)}
            className={`px-6 py-4 text-sm font-medium tracking-wider border-b-2 transition ${
              view === v ? 'text-blue-600 border-blue-600' : 'text-neutral-500 border-transparent hover:text-neutral-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

