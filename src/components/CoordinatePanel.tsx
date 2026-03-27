import { type CoordMode } from './CoordinateInput';

/**
 * 坐标展示面板组件 (CoordinatePanel)
 * 用于在主界面显示当前"我方"和"目标"的坐标数值，并提供快速唤起编辑、GPS导入的入口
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

  // 格式化输出坐标的显示精度：经纬度保留6位小数，直角坐标保留1位小数
  const formatVal = (v: number | null, isLatLon: boolean): string => {
    if (v === null) return '—';
    return isLatLon ? v.toFixed(6) : v.toFixed(1);
  };

  const isLatLon = mode === 'wgs84';

  return (
    <div className="grid grid-cols-2 gap-3 px-4 pb-6">
      {/* 自身 (我方) 坐标卡片 */}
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

      {/* 目标 (对方) 坐标卡片 */}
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
