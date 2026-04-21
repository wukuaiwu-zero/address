import { type CoordMode } from './CoordinateInput';
import { formatDms } from '@/lib/geo';

/**
 * 坐标展示面板组件 (CoordinatePanel)
 *
 * 用于在主界面显示当前"我方"和"目标"的坐标数值，并提供快速唤起编辑、GPS导入的入口
 * 本组件只负责展示和用户入口，坐标计算、GPS 导入和持久化都由页面层处理。
 */
interface CoordinatePanelProps {
  mode: CoordMode;             // 当前的坐标体系模式 (wgs84 或是 cartesian)
  myA: number | null;          // 我方位置 纬度或X
  myB: number | null;          // 我方位置 经度或Y
  targetA: number | null;      // 目标位置 纬度或X
  targetB: number | null;      // 目标位置 经度或Y
  onMyTap: () => void;         // 点击我方坐标卡片触发的回调 (通常用于打开输入弹窗)
  onTargetTap: () => void;     // 点击目标坐标卡片触发的回调
  onGpsImport: () => void;     // 点击"GPS导入"按钮触发的回调
}

export default function CoordinatePanel({
  mode, myA, myB, targetA, targetB, onMyTap, onTargetTap, onGpsImport
}: CoordinatePanelProps) {
  // 根据不同的模式决定坐标前缀标签文本
  const labelA = mode === 'wgs84' ? '纬度 LAT' : 'X (北)';
  const labelB = mode === 'wgs84' ? '经度 LON' : 'Y (东)';

  /**
   * 格式化坐标值。
   *
   * WGS84 使用度分秒展示，和手动输入方式保持一致；XY 坐标保留一位小数，
   * 兼顾米级坐标读数和移动端卡片宽度。
   */
  const formatVal = (v: number | null, isLatLon: boolean): string => {
    if (v === null) return '—';
    return isLatLon ? formatDms(v) : v.toFixed(1);
  };

  const isLatLon = mode === 'wgs84';

  return (
    <div className="grid grid-cols-2 gap-2 px-4 pb-3">
      {/* 自身 (我方) 坐标卡片 */}
      <div
        className="bg-secondary rounded-lg p-3 shadow-instrument cursor-pointer active:bg-muted transition-colors duration-150"
        onClick={onMyTap}
      >
        <div className="flex items-center justify-between mb-1.5">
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
        <div className="space-y-2">
          <CoordinateValue label={labelA} value={formatVal(myA, isLatLon)} />
          <CoordinateValue label={labelB} value={formatVal(myB, isLatLon)} />
        </div>
      </div>

      {/* 目标 (对方) 坐标卡片 */}
      <div
        className="bg-secondary rounded-lg p-3 shadow-instrument cursor-pointer active:bg-muted transition-colors duration-150"
        onClick={onTargetTap}
      >
        <span className="font-label text-accent block mb-1.5">目标 TARGET</span>
        <div className="space-y-2">
          <CoordinateValue label={labelA} value={formatVal(targetA, isLatLon)} />
          <CoordinateValue label={labelB} value={formatVal(targetB, isLatLon)} />
        </div>
      </div>
    </div>
  );
}

/**
 * 展示单个坐标维度。
 *
 * 使用 `break-all` 是为了防止高斯-克吕格全值坐标或 DMS 文本在窄屏上溢出。
 */
function CoordinateValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <span className="font-label text-muted-foreground text-[10px] block mb-0.5">{label}</span>
      <span className="font-coord text-foreground block leading-snug break-all">{value}</span>
    </div>
  );
}
