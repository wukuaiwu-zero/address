import { useMemo, useState, useRef, useCallback, useEffect } from 'react';

interface GridViewProps {
  myX: number;
  myY: number;
  targetX: number;
  targetY: number;
}

export default function GridView({ myX, myY, targetX, targetY }: GridViewProps) {
  const SIZE = 340;
  const PADDING = 36;
  const inner = SIZE - PADDING * 2;

  // Relative position of target (my = origin)
  // X is Northing (vertical), Y is Easting (horizontal)
  const dNorthing = targetX - myX;
  const dEasting = targetY - myY;

  // Zoom & pan state
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const lastTapRef = useRef(0);
  const dragging = useRef(false);
  const lastTouch = useRef<{ x: number; y: number } | null>(null);
  const lastPinchDist = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Reset zoom/pan when coordinates change significantly
  useEffect(() => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
  }, [myX, myY, targetX, targetY]);

  // Base scale: fit both points with margin
  const baseScale = useMemo(() => {
    const maxAbs = Math.max(Math.abs(dEasting), Math.abs(dNorthing), 1);
    const range = maxAbs * 1.3;
    return inner / 2 / range;
  }, [dEasting, dNorthing, inner]);

  const scale = baseScale * zoom;

  // Nice grid step based on visible range
  const gridStep = useMemo(() => {
    const visibleRange = inner / 2 / scale;
    const rawStep = visibleRange / 3;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const options = [1, 2, 5, 10];
    let best = mag;
    for (const o of options) {
      if (o * mag >= rawStep * 0.8) { best = o * mag; break; }
    }
    return best;
  }, [scale, inner]);

  const cx = SIZE / 2 + panX;
  const cy = SIZE / 2 + panY;

  // Target in screen coords (Easting=horizontal right, Northing=vertical up)
  const tx = cx + dEasting * scale;
  const ty = cy - dNorthing * scale;

  // Grid lines
  type GridLine = { x1: number; y1: number; x2: number; y2: number; type: 'axis' | 'major' | 'sub' };
  const subStep = gridStep / 4;
  const lines: GridLine[] = [];
  const labels: { x: number; y: number; text: string }[] = [];

  const visibleRange = (SIZE / 2) / scale + Math.max(Math.abs(panX), Math.abs(panY)) / scale;
  const maxI = Math.ceil(visibleRange / subStep) + 1;

  for (let i = -maxI; i <= maxI; i++) {
    const val = i * subStep;
    const screenX = cx + val * scale;
    const screenY = cy - val * scale;
    const isMajor = Math.abs(Math.round(val / gridStep) * gridStep - val) < subStep * 0.1;
    const isAxis = Math.abs(val) < subStep * 0.1;

    if (screenX >= PADDING && screenX <= SIZE - PADDING) {
      lines.push({ x1: screenX, y1: PADDING, x2: screenX, y2: SIZE - PADDING, type: isAxis ? 'axis' : isMajor ? 'major' : 'sub' });
      if (isMajor && !isAxis) {
        labels.push({ x: screenX, y: SIZE - PADDING + 14, text: formatNum(val) });
      }
    }

    if (screenY >= PADDING && screenY <= SIZE - PADDING) {
      lines.push({ x1: PADDING, y1: screenY, x2: SIZE - PADDING, y2: screenY, type: isAxis ? 'axis' : isMajor ? 'major' : 'sub' });
      if (isMajor && !isAxis) {
        labels.push({ x: PADDING - 6, y: screenY + 4, text: formatNum(val) });
      }
    }
  }

  const dist = Math.sqrt(dEasting * dEasting + dNorthing * dNorthing);

  // --- Gesture handlers ---
  const handleDoubleTap = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      e.preventDefault();
      // Zoom in 2x, max 16x
      setZoom(z => Math.min(z * 2, 16));
    }
    lastTapRef.current = now;
  }, []);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      dragging.current = true;
      lastTouch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if (e.touches.length === 2) {
      dragging.current = false;
      const d = Math.hypot(
        e.touches[1].clientX - e.touches[0].clientX,
        e.touches[1].clientY - e.touches[0].clientY
      );
      lastPinchDist.current = d;
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    if (e.touches.length === 1 && dragging.current && lastTouch.current) {
      const dxT = e.touches[0].clientX - lastTouch.current.x;
      const dyT = e.touches[0].clientY - lastTouch.current.y;
      setPanX(p => p + dxT);
      setPanY(p => p + dyT);
      lastTouch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if (e.touches.length === 2 && lastPinchDist.current !== null) {
      const d = Math.hypot(
        e.touches[1].clientX - e.touches[0].clientX,
        e.touches[1].clientY - e.touches[0].clientY
      );
      const ratio = d / lastPinchDist.current;
      setZoom(z => Math.max(0.5, Math.min(z * ratio, 16)));
      lastPinchDist.current = d;
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    dragging.current = false;
    lastTouch.current = null;
    lastPinchDist.current = null;
  }, []);

  // Mouse wheel zoom for desktop
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.max(0.5, Math.min(z * factor, 16)));
  }, []);

  // Clamp points for rendering (keep within viewbox for labels)
  const clampX = (v: number) => Math.max(PADDING + 2, Math.min(SIZE - PADDING - 2, v));
  const clampY = (v: number) => Math.max(PADDING + 2, Math.min(SIZE - PADDING - 2, v));
  const myVisible = cx >= PADDING && cx <= SIZE - PADDING && cy >= PADDING && cy <= SIZE - PADDING;
  const tgtVisible = tx >= PADDING && tx <= SIZE - PADDING && ty >= PADDING && ty <= SIZE - PADDING;

  return (
    <div className="flex flex-col items-center justify-center gap-2">
      <svg
        ref={svgRef}
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="overflow-hidden touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleDoubleTap}
        onWheel={handleWheel}
      >
        {/* Clip to inner area */}
        <defs>
          <clipPath id="gridClip">
            <rect x={PADDING} y={PADDING} width={inner} height={inner} />
          </clipPath>
        </defs>

        {/* Background */}
        <rect x={PADDING} y={PADDING} width={inner} height={inner} rx={4}
          className="fill-secondary" />

        <g clipPath="url(#gridClip)">
          {/* Sub grid lines */}
          {lines.filter(l => l.type === 'sub').map((l, i) => (
            <line key={`s${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
              stroke="hsl(var(--muted))" strokeWidth={0.5} opacity={0.2}
            />
          ))}

          {/* Major grid lines */}
          {lines.filter(l => l.type === 'major').map((l, i) => (
            <line key={`m${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
              stroke="hsl(var(--muted))" strokeWidth={0.5} opacity={0.45}
            />
          ))}

          {/* Axis lines */}
          {lines.filter(l => l.type === 'axis').map((l, i) => (
            <line key={`a${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
              stroke="hsl(var(--muted-foreground))" strokeWidth={1.5} opacity={0.7}
            />
          ))}

          {/* Dashed connection line */}
          <line x1={cx} y1={cy} x2={tx} y2={ty}
            stroke="hsl(var(--accent))" strokeWidth={1.5} strokeDasharray="6 3" opacity={0.7}
          />

          {/* My position (origin) */}
          <circle cx={cx} cy={cy} r={6} className="fill-primary" />
          <circle cx={cx} cy={cy} r={3} className="fill-primary-foreground" />
          {myVisible && (
            <text x={cx + 10} y={cy - 10} className="fill-primary"
              fontSize={10} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>我方</text>
          )}

          {/* Target point */}
          <circle cx={tx} cy={ty} r={8} className="fill-accent" opacity={0.2}>
            <animate attributeName="r" values="8;14;8" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.3;0;0.3" dur="2s" repeatCount="indefinite" />
          </circle>
          <polygon
            points={`${tx},${ty - 7} ${tx + 5},${ty} ${tx},${ty + 7} ${tx - 5},${ty}`}
            className="fill-accent"
          />
          {tgtVisible && (
            <text x={tx + 10} y={ty - 10} className="fill-accent"
              fontSize={10} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>目标</text>
          )}

          {/* Distance label on line */}
          <text x={(cx + tx) / 2} y={(cy + ty) / 2 - 8}
            className="fill-foreground"
            fontSize={10} fontFamily="'IBM Plex Mono', monospace" fontWeight={600}
            textAnchor="middle"
          >
            {dist.toFixed(1)}
          </text>
        </g>

        {/* Grid labels (outside clip) */}
        {labels.map((l, i) => (
          <text key={i} x={l.x} y={l.y}
            className="fill-muted-foreground"
            fontSize={8} fontFamily="'IBM Plex Mono', monospace"
            textAnchor="middle"
          >
            {l.text}
          </text>
        ))}

        {/* Direction labels */}
        <text x={SIZE - PADDING + 6} y={clampY(cy) + 4} className="fill-accent"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>E</text>
        <text x={PADDING - 14} y={clampY(cy) + 4} className="fill-muted-foreground"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>W</text>
        <text x={clampX(cx)} y={PADDING - 8} className="fill-accent"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700} textAnchor="middle">N</text>
        <text x={clampX(cx)} y={SIZE - PADDING + 26} className="fill-muted-foreground"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700} textAnchor="middle">S</text>
      </svg>

      {/* Zoom controls */}
      <div className="flex items-center gap-3">
        <button
          className="w-8 h-8 rounded-md bg-secondary text-foreground font-mono text-lg active:bg-muted transition-colors"
          onClick={() => setZoom(z => Math.max(0.5, z / 1.5))}
        >−</button>
        <span className="font-label text-muted-foreground text-xs w-12 text-center">
          {zoom.toFixed(1)}x
        </span>
        <button
          className="w-8 h-8 rounded-md bg-secondary text-foreground font-mono text-lg active:bg-muted transition-colors"
          onClick={() => setZoom(z => Math.min(16, z * 1.5))}
        >+</button>
        {(zoom !== 1 || panX !== 0 || panY !== 0) && (
          <button
            className="px-2 h-8 rounded-md bg-secondary text-accent font-label text-xs active:bg-muted transition-colors"
            onClick={() => { setZoom(1); setPanX(0); setPanY(0); }}
          >重置</button>
        )}
      </div>
    </div>
  );
}

function formatNum(v: number): string {
  if (Number.isInteger(v)) return v.toString();
  const s = v.toFixed(2);
  return s.replace(/0+$/, '').replace(/\.$/, '');
}
