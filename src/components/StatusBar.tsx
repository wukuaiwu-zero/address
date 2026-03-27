interface StatusBarProps {
  accuracy: number | null;
  timestamp: number | null;
  gpsError: string | null;
  action?: React.ReactNode;
}

export default function StatusBar({ accuracy, timestamp, gpsError, action }: StatusBarProps) {
  const getSignalLevel = (acc: number | null): { label: string; color: string; bars: number } => {
    if (acc === null) return { label: '无信号', color: 'text-destructive', bars: 0 };
    if (acc <= 5) return { label: `${Math.round(acc)}m`, color: 'text-primary', bars: 4 };
    if (acc <= 15) return { label: `${Math.round(acc)}m`, color: 'text-primary', bars: 3 };
    if (acc <= 30) return { label: `${Math.round(acc)}m`, color: 'text-accent', bars: 2 };
    return { label: `${Math.round(acc)}m`, color: 'text-accent', bars: 1 };
  };

  const signal = getSignalLevel(accuracy);

  const staleSeconds = timestamp ? Math.round((Date.now() - timestamp) / 1000) : null;

  return (
    <div className="flex items-center justify-between px-4 py-3">
      <div className="flex items-center gap-2">
        {/* Signal bars */}
        <div className="flex items-end gap-0.5 h-4">
          {[1, 2, 3, 4].map(i => (
            <div
              key={i}
              className={`w-1 rounded-sm transition-colors duration-150 ${
                i <= signal.bars ? 'bg-primary' : 'bg-muted'
              }`}
              style={{ height: `${i * 25}%` }}
            />
          ))}
        </div>
        <span className={`font-label ${signal.color}`}>
          GPS {gpsError ? '错误' : signal.label}
        </span>
      </div>

      <div className="flex items-center gap-4">
        {staleSeconds !== null && staleSeconds > 5 && (
          <span className="font-label text-accent">
            {staleSeconds}s 前
          </span>
        )}
        {action}
      </div>
    </div>
  );
}
