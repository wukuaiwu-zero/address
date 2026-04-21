/**
 * 指南针表盘组件 (CompassDial) 属性接口
 *
 * 表盘自身不读取传感器，只消费首页传入的目标方位和设备朝向。这样传感器权限、
 * 平滑动画和导航判断都集中在 Hook/页面层，组件只负责可视化。
 */
interface CompassDialProps {
  targetBearing: number; // 目标点相对于正北的方向角（度数）
  deviceHeading: number; // 设备陀螺仪当前指向的方向角（度数）
  onTrack: boolean;      // 是否目前已经精确对准目标 (±5° 范围内)
}

export default function CompassDial({ targetBearing, deviceHeading, onTrack }: CompassDialProps) {
  /**
   * 目标相对手机正前方的角度。
   *
   * targetBearing 是相对正北的绝对方位，deviceHeading 是手机当前朝向；
   * 二者相减后即可得到目标指针在屏幕中的旋转角。
   */
  const relativeBearing = targetBearing - deviceHeading;

  // 生成每隔 30° 一个刻度的数组
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30);
  const cardinals: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

  return (
    <div className="relative flex items-center justify-center" style={{ width: '300px', height: '300px' }}>
      {/* 外部圆环边框 */}
      <div className="absolute inset-0 rounded-full border-2 border-border shadow-instrument" />

      {/* 随设备陀螺仪旋转的带有刻度的表盘 */}
      <div
        className="absolute inset-3"
        style={{ transform: `rotate(${-deviceHeading}deg)`, willChange: 'transform' }}
      >
        {ticks.map((deg) => (
          <div
            key={deg}
            className="absolute inset-0 flex justify-center"
            style={{ transform: `rotate(${deg}deg)` }}
          >
            <div
              className={`w-0.5 ${cardinals[deg] ? 'h-5' : 'h-3'} ${
                deg === 0 ? 'bg-destructive' : 'bg-muted-foreground'
              }`}
            />
            {cardinals[deg] && (
              <span
                className="absolute top-6 font-label text-muted-foreground"
                style={{ transform: `rotate(${-deg + deviceHeading}deg)` }}
              >
                {cardinals[deg]}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* 顶部固定的参照指针 (位于12点钟方向)，代表用户手机正前方 */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10">
        <div className={`w-1 h-8 rounded-full transition-colors duration-150 ${
          onTrack ? 'bg-primary' : 'bg-foreground'
        }`} />
      </div>

      {/* 目标点方向指针 (采用经典红白相间的物理指南针样式) */}
      <div
        className="absolute inset-6 flex justify-center"
        style={{ transform: `rotate(${relativeBearing}deg)`, willChange: 'transform' }}
      >
        <div className="flex flex-col items-center justify-center h-full relative">
          {/* 指向目标的一端 (红色，对准时变为绿色) */}
          <div className="absolute top-0 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[60px]"
            style={{ borderBottomColor: onTrack ? 'hsl(142, 70%, 45%)' : '#ef4444' }}
          />
          {/* 指南针的尾端 (白色/前景色) */}
          <div className="absolute bottom-0 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[60px] border-t-foreground"
          />
        </div>
      </div>

      {/* 表盘的中心圆点 */}
      <div className={`w-4 h-4 rounded-full z-20 transition-colors duration-150 ${
        onTrack ? 'bg-primary' : 'bg-accent'
      }`} />
    </div>
  );
}
