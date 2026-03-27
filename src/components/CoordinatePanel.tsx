import { type CoordMode } from './CoordinateInput';

interface CoordinatePanelProps {
  mode: CoordMode;
  myA: number | null;
  myB: number | null;
  targetA: number | null;
  targetB: number | null;
  onMyTap: () => void;
  onTargetTap: () => void;
  onGpsImport: () => void;
}

export default function CoordinatePanel({
  mode, myA, myB, targetA, targetB, onMyTap, onTargetTap, onGpsImport
}: CoordinatePanelProps) {
  const labelA = mode === 'wgs84' ? 'LAT' : 'X';
  const labelB = mode === 'wgs84' ? 'LON' : 'Y';

  const formatVal = (v: number | null, isLatLon: boolean): string => {
    if (v === null) return '—';
    return isLatLon ? v.toFixed(6) : v.toFixed(1);
  };

  const isLatLon = mode === 'wgs84';

  return (
    <div className="grid grid-cols-2 gap-3 px-4 pb-6">
      {/* My Position */}
      <div
        className="bg-secondary rounded-lg p-4 shadow-instrument cursor-pointer active:bg-muted transition-colors duration-150"
        onClick={onMyTap}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="font-label text-primary">我方 MY</span>
          <button
            className="font-label text-xs text-accent px-2 py-1 rounded bg-background active:bg-muted"
            onClick={(e) => {
              e.stopPropagation();
              onGpsImport();
            }}
          >
            GPS导入
          </button>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="font-label text-muted-foreground text-xs">{labelA}</span>
            <span className="font-coord text-foreground">{formatVal(myA, isLatLon)}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-label text-muted-foreground text-xs">{labelB}</span>
            <span className="font-coord text-foreground">{formatVal(myB, isLatLon)}</span>
          </div>
        </div>
      </div>

      {/* Target Position */}
      <div
        className="bg-secondary rounded-lg p-4 shadow-instrument cursor-pointer active:bg-muted transition-colors duration-150"
        onClick={onTargetTap}
      >
        <span className="font-label text-accent block mb-2">目标 TARGET</span>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="font-label text-muted-foreground text-xs">{labelA}</span>
            <span className="font-coord text-foreground">{formatVal(targetA, isLatLon)}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-label text-muted-foreground text-xs">{labelB}</span>
            <span className="font-coord text-foreground">{formatVal(targetB, isLatLon)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
