interface DistanceDisplayProps {
  distance: number | null; // meters or raw units
  bearing: number | null;
  unit: string;
}

export default function DistanceDisplay({ distance, bearing, unit }: DistanceDisplayProps) {
  const formatDist = (d: number): string => {
    if (unit === 'km') {
      if (d >= 1000) return (d / 1000).toFixed(2);
      return d.toFixed(0);
    }
    return d.toFixed(1);
  };

  const displayUnit = distance !== null && unit === 'km'
    ? (distance >= 1000 ? 'km' : 'm')
    : unit;

  return (
    <div className="flex flex-col items-center gap-1 py-4">
      <span className="font-label text-muted-foreground">距离 DISTANCE</span>
      <div className="flex items-baseline gap-2">
        <span
          className="font-mono-tabular text-foreground font-bold leading-none"
          style={{ fontSize: 'clamp(3rem, 10vw, 5rem)' }}
        >
          {distance !== null ? formatDist(distance) : '—'}
        </span>
        <span className="font-label text-muted-foreground text-lg">
          {distance !== null ? displayUnit : ''}
        </span>
      </div>
      {bearing !== null && (
        <span className="font-coord text-muted-foreground">
          方位 {bearing.toFixed(1)}°
        </span>
      )}
    </div>
  );
}
