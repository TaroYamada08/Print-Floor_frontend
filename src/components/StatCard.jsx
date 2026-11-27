export default function StatCard({ title, value, subtitle, icon: Icon, accent = false }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white px-5 py-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className="mt-2 text-[1.75rem] font-bold leading-none tracking-tight text-gray-900">
            {value}
          </p>
          <p className="mt-2 text-xs leading-snug text-gray-400">{subtitle}</p>
        </div>
        {Icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
              accent ? 'bg-emerald-50 text-brand-600' : 'bg-gray-50 text-gray-400'
            }`}
          >
            <Icon size={16} strokeWidth={2.25} />
          </div>
        )}
      </div>
    </div>
  );
}
