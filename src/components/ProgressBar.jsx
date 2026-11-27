export default function ProgressBar({
  printed = 0,
  required = 1,
  waste = 0,
  showWaste = true,
  showWasteSegment = true,
  thin = false,
  className = '',
}) {
  const safeRequired = required > 0 ? required : 1;
  const goodPct = Math.min((printed / safeRequired) * 100, 100);
  const wastePct =
    showWasteSegment && waste > 0 && printed > required
      ? Math.min(((printed - required) / safeRequired) * 100, 100 - goodPct)
      : showWasteSegment && waste > 0
        ? Math.min((waste / (safeRequired + waste)) * 100, 20)
        : 0;

  return (
    <div className={className}>
      <div
        className={`w-full overflow-hidden rounded-full bg-gray-100 ${
          thin ? 'h-1' : 'h-1.5'
        }`}
      >
        <div className="flex h-full w-full">
          <div
            className="h-full rounded-full bg-brand-600 transition-all"
            style={{ width: `${goodPct}%` }}
          />
          {wastePct > 0 && (
            <div className="h-full bg-red-500" style={{ width: `${wastePct}%` }} />
          )}
        </div>
      </div>
      {showWaste && (
        <p className={`mt-1 text-xs font-medium ${waste > 0 ? 'text-red-600' : 'text-gray-500'}`}>
          {waste > 0 ? `${waste.toLocaleString()} waste` : '0 waste'}
        </p>
      )}
    </div>
  );
}
