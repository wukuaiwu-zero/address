import { useMemo, useState, useRef, useCallback, useEffect } from 'react';

/**
 * 网格视图组件 (GridView)
 *
 * 用于在二维笛卡尔坐标系下绘制用户原点和目标点之间的相对位置关系。
 * 支持触控拖拽平移、双指缩放和双击放大。
 *
 * 组件接收的是高斯-克吕格全值坐标。渲染时把“我方”视为屏幕原点，
 * 只展示目标相对我方的北向/东向偏移，避免全值坐标本身过大导致画布精度
 * 和可读性下降。
 */
interface GridViewProps {
  myX: number;       // 我方横轴坐标 (高斯-克吕格模型下为 X=北向)
  myY: number;       // 我方纵轴坐标 (高斯-克吕格模型下为 Y=东向)
  targetX: number;   // 目标横轴坐标
  targetY: number;   // 目标纵轴坐标
}

export default function GridView({ myX, myY, targetX, targetY }: GridViewProps) {
  const SIZE = 340;
  const PADDING = 36;
  const inner = SIZE - PADDING * 2;

  // 计算目标点相对于原点（我方）的偏差距离
  // 在高斯-克吕格坐标系中，X 代表 Northing (纵向/北)，Y 代表 Easting (横向/东)
  const dNorthing = targetX - myX;
  const dEasting = targetY - myY;

  // 视图的交互状态：缩放比例与拖拽平移偏移量
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const lastTapRef = useRef(0);
  const dragging = useRef(false);
  const lastTouch = useRef<{ x: number; y: number } | null>(null);
  const lastPinchDist = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // 当监测到坐标系数值发生重大变更时，自动复原网格的缩放与平移偏移量
  useEffect(() => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
  }, [myX, myY, targetX, targetY]);

  /**
   * 计算基础缩放比例。
   *
   * 初始视图需要同时容纳我方和目标点，并保留 30% 的视觉边距。后续用户缩放
   * 会乘在该基础比例上，因此任何坐标更新都会先回到适配全局的默认视野。
   */
  const baseScale = useMemo(() => {
    const maxAbs = Math.max(Math.abs(dEasting), Math.abs(dNorthing), 1);
    const range = maxAbs * 1.3;
    return inner / 2 / range;
  }, [dEasting, dNorthing, inner]);

  const scale = baseScale * zoom;

  /**
   * 动态计算网格刻度步进。
   *
   * 目标是让主刻度大致保持在每半屏 3 条左右。步进只取 1/2/5/10 这类
   * 常见刻度，用户缩放时读数更容易理解。
   */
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

  // 计算目标点在 SVG 屏幕直角坐标系中的最终投影落点
  // 屏幕坐标系下：平移向右对应 Easting 增加，向上(即Y变小)对应 Northing 增加
  const tx = cx + dEasting * scale;
  const ty = cy - dNorthing * scale;

  // 预生成背景网格线和刻度标签，渲染阶段只做数组映射，避免 JSX 中混入复杂计算。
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

  /**
   * 处理双击/双触快速放大。
   *
   * 使用时间差判断双击，统一支持鼠标点击和触摸点击；缩放上限为 16 倍，
   * 防止用户连续点击后网格变得不可操作。
   */
  const handleDoubleTap = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      e.preventDefault();
      // 双击手势：每次放大 2 倍，最高限制为 16 倍缩放
      setZoom(z => Math.min(z * 2, 16));
    }
    lastTapRef.current = now;
  }, []);

  /**
   * 记录触摸起点。
   *
   * 单指进入拖拽平移模式；双指进入缩放模式，并记录两指间距作为下一帧
   * 计算缩放比例的基准。
   */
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

  /**
   * 处理触摸移动。
   *
   * 单指移动更新 pan 偏移；双指移动按两帧之间的距离比例更新 zoom。
   * `preventDefault` 用于阻止页面滚动与手势缩放抢占网格操作。
   */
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

  /**
   * 结束当前触摸手势并清理临时引用。
   */
  const handleTouchEnd = useCallback(() => {
    dragging.current = false;
    lastTouch.current = null;
    lastPinchDist.current = null;
  }, []);

  /**
   * 为桌面端提供鼠标滚轮缩放。
   *
   * 触摸设备主要通过双指缩放，桌面调试或浏览器使用时通过滚轮维持同等能力。
   */
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.max(0.5, Math.min(z * factor, 16)));
  }, []);

  // 限制元素的渲染范围边缘计算（确保标签显示在安全视区内）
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
        {/* 设置内部裁剪区域 */}
        <defs>
          <clipPath id="gridClip">
            <rect x={PADDING} y={PADDING} width={inner} height={inner} />
          </clipPath>
          <marker
            id="targetArrow"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
            markerUnits="strokeWidth"
          >
            <path d="M0,0 L8,4 L0,8 Z" fill="hsl(var(--accent))" />
          </marker>
        </defs>

        {/* 绘图区底色背景 */}
        <rect x={PADDING} y={PADDING} width={inner} height={inner} rx={4}
          className="fill-secondary" />

        <g clipPath="url(#gridClip)">
          {/* 次要/辅助 背景网格细线 */}
          {lines.filter(l => l.type === 'sub').map((l, i) => (
            <line key={`s${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
              stroke="hsl(var(--muted))" strokeWidth={0.5} opacity={0.2}
            />
          ))}

          {/* 主要 背景网格粗线 */}
          {lines.filter(l => l.type === 'major').map((l, i) => (
            <line key={`m${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
              stroke="hsl(var(--muted))" strokeWidth={0.5} opacity={0.45}
            />
          ))}

          {/* 直角坐标轴心线 (X轴/Y轴 0边线) */}
          {lines.filter(l => l.type === 'axis').map((l, i) => (
            <line key={`a${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
              stroke="hsl(var(--muted-foreground))" strokeWidth={1.5} opacity={0.7}
            />
          ))}

          {/* 我方与目标之间的距离指示虚线 */}
          <line x1={cx} y1={cy} x2={tx} y2={ty}
            stroke="hsl(var(--accent))" strokeWidth={1.5} strokeDasharray="6 3" opacity={0.7}
            markerEnd="url(#targetArrow)"
          />

          {/* 渲染起点原点：我方位置 */}
          <circle cx={cx} cy={cy} r={6} className="fill-primary" />
          <circle cx={cx} cy={cy} r={3} className="fill-primary-foreground" />
          {myVisible && (
            <text x={cx + 10} y={cy - 10} className="fill-primary"
              fontSize={10} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>我方</text>
          )}

          {/* 渲染坐标终点：目标位置 (加入简单的闪烁动画效果) */}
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

          {/* 在指示线中心绘制总体距离数值标签 */}
          <text x={(cx + tx) / 2} y={(cy + ty) / 2 - 8}
            className="fill-foreground"
            fontSize={10} fontFamily="'IBM Plex Mono', monospace" fontWeight={600}
            textAnchor="middle"
          >
            {dist.toFixed(1)}
          </text>
        </g>

        {/* 绘制贴附在 SVG 侧边画布外部的坐标网格文字标签 (距离刻度) */}
        {labels.map((l, i) => (
          <text key={i} x={l.x} y={l.y}
            className="fill-muted-foreground"
            fontSize={8} fontFamily="'IBM Plex Mono', monospace"
            textAnchor="middle"
          >
            {l.text}
          </text>
        ))}

        {/* 绘制四周的东西南北 (N/S/E/W) 图例标识 */}
        <text x={SIZE - PADDING + 6} y={clampY(cy) + 4} className="fill-accent"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>E</text>
        <text x={PADDING - 14} y={clampY(cy) + 4} className="fill-muted-foreground"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>W</text>
        <text x={clampX(cx)} y={PADDING - 8} className="fill-accent"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700} textAnchor="middle">N</text>
        <text x={clampX(cx)} y={SIZE - PADDING + 26} className="fill-muted-foreground"
          fontSize={11} fontFamily="'IBM Plex Mono', monospace" fontWeight={700} textAnchor="middle">S</text>
      </svg>

      {/* 底部缩放控制按钮及重置视野状态 */}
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

/**
 * 格式化网格刻度文本。
 *
 * 刻度值可能随缩放变成小数，去掉尾随 0 可以让 SVG 边缘标签更短，减少
 * 与坐标轴图例重叠的概率。
 */
function formatNum(v: number): string {
  if (Number.isInteger(v)) return v.toString();
  const s = v.toFixed(2);
  return s.replace(/0+$/, '').replace(/\.$/, '');
}
