/**
 * 距离和方位展示组件。
 *
 * distance 在 WGS84 模式下由球面距离计算得到，单位为米；XY 模式下由平面
 * 坐标差计算得到，也按米展示。`unit` 控制展示策略，而不是改变 distance
 * 本身的基础单位。
 */
interface DistanceDisplayProps {
  distance: number | null; // meters or raw units
  bearing: number | null;
  unit: string;
}

export default function DistanceDisplay({ distance, bearing, unit }: DistanceDisplayProps) {
  /**
   * 格式化距离主数值。
   *
   * 经纬度模式在超过 1000 米时切换为 km，低于 1000 米保持整数米；XY 模式
   * 保留一位小数，方便用户核对平面坐标差。
   */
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
