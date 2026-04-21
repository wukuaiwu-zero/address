import { useState, useEffect, useCallback } from 'react';
import CompassDial from '@/components/CompassDial';
import GridView from '@/components/GridView';
import DistanceDisplay from '@/components/DistanceDisplay';
import CoordinatePanel from '@/components/CoordinatePanel';
import CoordinateInput, { type CoordMode } from '@/components/CoordinateInput';
import PointsCacheDrawer, { type CachedPoint } from '@/components/PointsCacheDrawer';
import CoordinateConverterDrawer from '@/components/CoordinateConverterDrawer';
import StatusBar from '@/components/StatusBar';
import { toast } from '@/components/ui/use-toast';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useDeviceOrientation } from '@/hooks/useDeviceOrientation';
import {
  haversineDistance, bearing as calcBearing,
  cartesianDistance, cartesianBearing,
  wgs84ToGaussKruger, gaussKrugerToWgs84,
  validateCoordinatePair,
} from '@/lib/geo';

// 本地存储的键名，用于持久化页面状态
const STORAGE_KEY = 'wayfinder_state';

// 定义需要保存的状态接口
interface SavedState {
  mode: CoordMode;        // 坐标模式：wgs84 或 cartesian
  cachedPoints?: CachedPoint[]; // 本地缓存的坐标点
}

/**
 * 从 localStorage 恢复页面可持久化状态。
 *
 * 这里只恢复坐标模式和缓存点，不恢复实时定位、当前目标或我方坐标。定位类
 * 数据具有明显时效性，跨会话复用可能导致导航方向错误；缓存点则属于用户
 * 主动维护的数据，适合长期保留。
 */
function loadState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedState>;
      return {
        mode: parsed.mode === 'cartesian' ? 'cartesian' : 'wgs84',
        cachedPoints: Array.isArray(parsed.cachedPoints) ? parsed.cachedPoints : [],
      };
    }
  } catch {
    // 如果加载失败，返回默认初始状态
    return { mode: 'wgs84', cachedPoints: [] };
  }
  return { mode: 'wgs84', cachedPoints: [] };
}

/**
 * 持久化页面状态。
 *
 * 保存内容保持最小化，避免把 GPS 坐标、传感器状态或临时弹窗状态写入本地
 * 存储，减少下次启动时出现过期上下文的概率。
 */
function saveState(s: SavedState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

export default function Index() {
  // 初始化状态，尝试从本地存储恢复
  const saved = loadState();
  const [mode, setMode] = useState<CoordMode>(saved.mode);
  const [myA, setMyA] = useState<number | null>(null);
  const [myB, setMyB] = useState<number | null>(null);
  const [targetA, setTargetA] = useState<number | null>(null);
  const [targetB, setTargetB] = useState<number | null>(null);
  
  // 缓存点的状态
  const [cachedPoints, setCachedPoints] = useState<CachedPoint[]>(saved.cachedPoints || []);
  const [cacheDrawerOpen, setCacheDrawerOpen] = useState(false);
  // 坐标转换工具箱是独立辅助面板，只读取当前 GPS 作为可选填充值，不改写我方/目标点。
  const [converterOpen, setConverterOpen] = useState(false);

  // 控制坐标输入模态框的打开状态 ('my' | 'target' | null)
  const [inputOpen, setInputOpen] = useState<'my' | 'target' | null>(null);

  // 自定义 Hook：获取地理位置 (GPS)
  const geo = useGeolocation();
  // 自定义 Hook：获取设备朝向 (罗盘)
  const { heading, permissionGranted, requestPermission } = useDeviceOrientation();

  // 组件挂载时自动启动 GPS 监听
  useEffect(() => {
    geo.startWatching();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 只持久化模式和手动缓存点；当前我方/目标坐标每次启动都重新输入或导入
  useEffect(() => {
    saveState({ mode, cachedPoints });
  }, [mode, cachedPoints]);

  /**
   * 切换坐标模式，并同步转换当前已输入的我方/目标坐标。
   *
   * 页面状态中的 A/B 字段在两种模式下含义不同：
   * - WGS84: A=纬度, B=经度
   * - cartesian: A=X/北向, B=Y/东向
   *
   * 因此模式切换不能只改 `mode`，必须把已有坐标投影到目标坐标系；缺失任一
   * 分量的点会被清空，避免留下半组无法计算的坐标。
   */
  const handleModeChange = (newMode: CoordMode) => {
    if (newMode === mode) return;

    if (newMode === 'cartesian') {
      // 从经纬度 WGS84 转换为 直角平面 XYZ (高斯-克吕格)
      let newMyA = null, newMyB = null, newTargetA = null, newTargetB = null;
      if (myA !== null && myB !== null) {
        const gk = wgs84ToGaussKruger(myA, myB); // myA 为纬度 (lat), myB 为经度 (lon)
        newMyA = gk.x; newMyB = gk.y;
      }
      if (targetA !== null && targetB !== null) {
        const gk = wgs84ToGaussKruger(targetA, targetB);
        newTargetA = gk.x; newTargetB = gk.y;
      }
      setMyA(newMyA); setMyB(newMyB); setTargetA(newTargetA); setTargetB(newTargetB);
    } else {
      // 从直角平面 XYZ (高斯-克吕格) 转换为 经纬度 WGS84
      let newMyA = null, newMyB = null, newTargetA = null, newTargetB = null;
      let invalidCartesianPoint = false;
      if (myA !== null && myB !== null) {
        const validationError = validateCoordinatePair('cartesian', myA, myB);
        if (validationError) {
          invalidCartesianPoint = true;
        } else {
          const wgs = gaussKrugerToWgs84(myA, myB); // myA 为南北轴 X, myB 为东西轴 Y
          newMyA = wgs.lat; newMyB = wgs.lon;
        }
      }
      if (targetA !== null && targetB !== null) {
        const validationError = validateCoordinatePair('cartesian', targetA, targetB);
        if (validationError) {
          invalidCartesianPoint = true;
        } else {
          const wgs = gaussKrugerToWgs84(targetA, targetB);
          newTargetA = wgs.lat; newTargetB = wgs.lon;
        }
      }
      if (invalidCartesianPoint) {
        toast({
          variant: 'destructive',
          title: '坐标无法转换',
          description: '当前 XY 坐标不是国内高斯-克吕格 6 度带全值坐标，已清空无效点位',
        });
      }
      setMyA(newMyA); setMyB(newMyB); setTargetA(newTargetA); setTargetB(newTargetB);
    }
    
    setMode(newMode);
  };

  /**
   * 将当前 GPS 坐标导入为“我方”坐标。
   *
   * GPS API 固定返回 WGS84 经纬度；当页面处在 XY 模式时，需要先转换为
   * 高斯-克吕格全值坐标，才能和目标 XY 坐标参与距离和方位计算。
   */
  const handleGpsImport = useCallback(() => {
    if (geo.latitude !== null && geo.longitude !== null) {
      if (mode === 'wgs84') {
        setMyA(geo.latitude);
        setMyB(geo.longitude);
      } else {
        const gk = wgs84ToGaussKruger(geo.latitude, geo.longitude);
        setMyA(gk.x);
        setMyB(gk.y);
      }
    }
  }, [mode, geo.latitude, geo.longitude]);

  // 根据当前模式计算距离和方位角；没有完整两点坐标时保持空值，由展示层显示占位符。
  let distance: number | null = null;
  let targetBearingDeg: number | null = null;

  // 只有当两个点的坐标都完整时才进行计算
  if (myA !== null && myB !== null && targetA !== null && targetB !== null) {
    if (mode === 'wgs84') {
      // 地球曲面距离和方位角计算 (Haversine 公式)
      distance = haversineDistance(myA, myB, targetA, targetB);
      targetBearingDeg = calcBearing(myA, myB, targetA, targetB);
    } else {
      // 平面直角坐标系距离和方位角计算 (欧几里得/三角函数)
      distance = cartesianDistance(myA, myB, targetA, targetB);
      targetBearingDeg = cartesianBearing(myA, myB, targetA, targetB);
    }
  }

  /**
   * 判断是否已经对准目标。
   *
   * 角度差同样需要处理 0/360 度回绕，这里把差值折算到 [-180, 180] 附近。
   * 5 度作为触觉反馈阈值，能容忍手机罗盘的自然抖动，同时保持明确的指向感。
   */
  const onTrack = targetBearingDeg !== null && Math.abs(((targetBearingDeg - heading + 540) % 360) - 180) <= 5;

  /**
   * 当对准目标时触发短震动反馈。
   *
   * `navigator.vibrate` 在部分浏览器或桌面环境不可用，因此需要能力检测。
   */
  useEffect(() => {
    if (onTrack && navigator.vibrate) {
      navigator.vibrate(50);
    }
  }, [onTrack]);

  /**
   * 处理传感器权限申请。
   *
   * iOS 要求权限请求发生在用户手势中，所以根容器在未授权时绑定点击事件；
   * 已授权后移除该 handler，避免后续点击页面重复触发权限流程。
   */
  const handleStartSensors = () => {
    if (!permissionGranted) requestPermission();
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-background overflow-y-auto"
      style={{ gridTemplateRows: 'auto 1fr auto' }}
      onClick={!permissionGranted ? handleStartSensors : undefined}
    >
      {/* 顶部状态栏：显示定位精度、时间戳和错误信息 */}
      <StatusBar
        accuracy={geo.accuracy}
        timestamp={geo.timestamp}
        gpsError={geo.error}
        locating={geo.locating}
        canRetry={geo.canRetry}
        onRetryLocation={geo.startWatching}
        action={
          <div className="flex items-center gap-2">
            <button
              className="p-1 rounded-full bg-secondary text-foreground shadow-sm hover:opacity-80 active:scale-95 transition-all"
              onClick={() => setConverterOpen(true)}
              aria-label="坐标转换"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="3" width="16" height="18" rx="2"></rect>
                <line x1="8" y1="7" x2="16" y2="7"></line>
                <line x1="8" y1="11" x2="10" y2="11"></line>
                <line x1="14" y1="11" x2="16" y2="11"></line>
                <line x1="8" y1="15" x2="10" y2="15"></line>
                <line x1="14" y1="15" x2="16" y2="15"></line>
              </svg>
            </button>
            <button 
              className="p-1 rounded-full bg-secondary text-foreground shadow-sm hover:opacity-80 active:scale-95 transition-all"
              onClick={() => setCacheDrawerOpen(true)}
              aria-label="更多"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
          </div>
        }
      />

      {/* 模式切换器：在 wgs84 和 cartesian 之间切换 */}
      <div className="flex flex-col items-center px-4 pb-1">
        <div className="flex bg-secondary rounded-lg p-1 shadow-instrument">
          <button
            className={`px-4 py-2 rounded-md font-label text-xs transition-colors duration-150 ${mode === 'wgs84' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              }`}
            onClick={() => handleModeChange('wgs84')}
          >
            经纬度 WGS84
          </button>
          <button
            className={`px-4 py-2 rounded-md font-label text-xs transition-colors duration-150 ${mode === 'cartesian' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              }`}
            onClick={() => handleModeChange('cartesian')}
          >
            平面直角 XY
          </button>
        </div>
        {/* 当前模式下的快捷标签 (Tags) */}
        {cachedPoints.filter(p => p.mode === mode).length > 0 && (
          <div className="flex gap-2 w-full overflow-x-auto pb-2 mt-2 hide-scrollbar">
            {cachedPoints.filter(p => p.mode === mode).map(p => (
              <div key={p.id} className="flex shrink-0 border border-border rounded-full overflow-hidden text-xs shadow-sm bg-card">
                <span className="px-2 py-1 font-label text-foreground bg-secondary">
                  {p.name}
                </span>
                <button 
                  className="px-2 py-1 border-l border-border hover:bg-muted active:bg-accent/20 transition-colors"
                  onClick={() => { setMyA(p.a); setMyB(p.b); }}
                >
                  设为我方
                </button>
                <button 
                  className="px-2 py-1 border-l border-border hover:bg-muted active:bg-accent/20 transition-colors"
                  onClick={() => { setTargetA(p.a); setTargetB(p.b); }}
                >
                  设为目标
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 权限提示：如果未获得传感器权限，引导用户点击启用 */}
      {!permissionGranted && (
        <div className="text-center px-4 py-1">
          <span className="font-label text-accent text-xs">点击屏幕启用罗盘传感器</span>
        </div>
      )}

      {/* 中心显示区域：
          - 平面模式且坐标完整时展示网格视图 (GridView)
          - 其他情况下展示罗盘刻度盘 (CompassDial) */}
      <div className="flex-1 min-h-0 flex items-center justify-center">
        {mode === 'cartesian' && myA !== null && myB !== null && targetA !== null && targetB !== null ? (
          <GridView myX={myA} myY={myB} targetX={targetA} targetY={targetB} />
        ) : (
          <CompassDial
            targetBearing={targetBearingDeg ?? 0}
            deviceHeading={heading}
            onTrack={onTrack}
          />
        )}
      </div>

      {/* 距离和方位数值展示 */}
      <DistanceDisplay
        distance={distance}
        bearing={targetBearingDeg}
        unit={mode === 'wgs84' ? 'km' : 'm'}
      />

      {/* 坐标面板：展示并触发坐标输入与 GPS 导入 */}
      <CoordinatePanel
        mode={mode}
        myA={myA}
        myB={myB}
        targetA={targetA}
        targetB={targetB}
        onMyTap={() => setInputOpen('my')}
        onTargetTap={() => setInputOpen('target')}
        onGpsImport={handleGpsImport}
      />

      {/* 坐标输入模态框：设置我方坐标 */}
      <CoordinateInput
        open={inputOpen === 'my'}
        onClose={() => setInputOpen(null)}
        onSave={({ a, b }) => { setMyA(a); setMyB(b); }}
        mode={mode}
        title="输入我方坐标"
        initialA={myA ?? undefined}
        initialB={myB ?? undefined}
      />
      {/* 坐标输入模态框：设置目标坐标 */}
      <CoordinateInput
        open={inputOpen === 'target'}
        onClose={() => setInputOpen(null)}
        onSave={({ a, b }) => { setTargetA(a); setTargetB(b); }}
        mode={mode}
        title="输入目标坐标"
        initialA={targetA ?? undefined}
        initialB={targetB ?? undefined}
      />
      
      <CoordinateConverterDrawer
        open={converterOpen}
        onClose={() => setConverterOpen(false)}
        currentLat={geo.latitude}
        currentLon={geo.longitude}
      />

      {/* 缓存点管理抽屉 */}
      <PointsCacheDrawer
        open={cacheDrawerOpen}
        onClose={() => setCacheDrawerOpen(false)}
        points={cachedPoints}
        currentMode={mode}
        onAddPoint={(point) => {
          setCachedPoints([...cachedPoints, { ...point, id: crypto.randomUUID() }]);
        }}
        onDeletePoint={(id) => {
          setCachedPoints(cachedPoints.filter(p => p.id !== id));
        }}
        onSelectPoint={(point) => {
          // 此处预留了处理缓存点选择的功能逻辑，目前点击后将直接更新目标坐标系值
          // 并在赋值后自动关闭选择抽屉
          // 必须保证缓存点模式和当前的展示模式一致：
          if (point.mode === mode) {
            setTargetA(point.a);
            setTargetB(point.b);
            setCacheDrawerOpen(false);
          } else {
            toast({
              variant: 'destructive',
              title: '坐标模式不一致',
              description: `请先切换到 ${point.mode === 'wgs84' ? 'GPS' : 'XY'} 模式再使用该坐标点`,
            });
          }
        }}
      />
    </div>
  );
}
