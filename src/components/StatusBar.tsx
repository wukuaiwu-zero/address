/**
 * 顶部状态栏组件 (StatusBar)
 *
 * 用于显示当前的 GPS 定位精度、信号强度以及最后获取定位的时间戳等信息。
 * 定位流程由 `useGeolocation` 管理，本组件只根据传入状态选择展示文案和操作入口。
 */
interface StatusBarProps {
  accuracy: number | null;    // GPS 精度值 (以米为单位)
  timestamp: number | null;   // 最后一次更新的时间戳
  gpsError: string | null;    // 获取 GPS 信息时抛出的错误提示
  locating: boolean;          // 是否正在获取定位
  canRetry: boolean;          // 是否显示重试获取位置入口
  onRetryLocation: () => void;// 点击重试获取位置
  action?: React.ReactNode;   // 侧边预留操作槽位 (如"更多"菜单按钮)
}

export default function StatusBar({
  accuracy,
  timestamp,
  gpsError,
  locating,
  canRetry,
  onRetryLocation,
  action,
}: StatusBarProps) {
  /**
   * 将 GPS 精度转换为用户可读的信号等级。
   *
   * accuracy 是浏览器返回的位置误差半径，值越小越可信。这里用分段柱状图
   * 表达精度等级，避免用户误把“有 GPS 值”理解为“一定足够准确”。
   */
  const getSignalLevel = (acc: number | null): { label: string; color: string; bars: number } => {
    if (acc === null) return { label: '无信号', color: 'text-destructive', bars: 0 };
    if (acc <= 5) return { label: `${Math.round(acc)}m`, color: 'text-primary', bars: 4 };
    if (acc <= 15) return { label: `${Math.round(acc)}m`, color: 'text-primary', bars: 3 };
    if (acc <= 30) return { label: `${Math.round(acc)}m`, color: 'text-accent', bars: 2 };
    return { label: `${Math.round(acc)}m`, color: 'text-accent', bars: 1 };
  };

  const signal = getSignalLevel(accuracy);

  // 计算距离上一次成功定位已经过去的秒数
  const staleSeconds = timestamp ? Math.round((Date.now() - timestamp) / 1000) : null;

  const statusText = locating ? '获取定位中' : gpsError ? 'GPS 错误' : `GPS ${signal.label}`;

  return (
    <div
      className="flex items-center justify-between gap-3 px-4 pb-3"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
    >
      <div className="flex min-w-0 items-center gap-2">
        {/* 信号强度指示条 (梯形或渐增高度柱状图效果) */}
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
        {locating && (
          <span className="h-3 w-3 shrink-0 rounded-full border-2 border-accent/30 border-t-accent animate-spin" />
        )}
        <span className={`font-label truncate ${locating ? 'text-accent' : signal.color}`}>
          {statusText}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {canRetry && (
          <button
            className="font-label text-xs text-accent px-2 py-1 rounded bg-secondary active:bg-muted transition-colors"
            onClick={onRetryLocation}
          >
            重试定位
          </button>
        )}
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
