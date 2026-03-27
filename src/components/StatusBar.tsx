/**
 * 顶部状态栏组件 (StatusBar)
 * 用于显示当前的 GPS 定位精度、信号强度以及最后获取定位的时间戳等信息。
 */
interface StatusBarProps {
  accuracy: number | null;    // GPS 精度值 (以米为单位)
  timestamp: number | null;   // 最后一次更新的时间戳
  gpsError: string | null;    // 获取 GPS 信息时抛出的错误提示
  action?: React.ReactNode;   // 侧边预留操作槽位 (如"更多"菜单按钮)
}

export default function StatusBar({ accuracy, timestamp, gpsError, action }: StatusBarProps) {
  // 根据不同的定位精度值返回对应的信号等级、颜色与状态文字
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

  return (
    <div className="flex items-center justify-between px-4 py-3">
      <div className="flex items-center gap-2">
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
