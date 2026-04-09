import { useState, useEffect, useCallback } from 'react';
import CompassDial from '@/components/CompassDial';
import GridView from '@/components/GridView';
import DistanceDisplay from '@/components/DistanceDisplay';
import CoordinatePanel from '@/components/CoordinatePanel';
import CoordinateInput, { type CoordMode } from '@/components/CoordinateInput';
import PointsCacheDrawer, { type CachedPoint } from '@/components/PointsCacheDrawer';
import StatusBar from '@/components/StatusBar';
import { toast } from '@/components/ui/use-toast';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useDeviceOrientation } from '@/hooks/useDeviceOrientation';
import {
  haversineDistance, bearing as calcBearing,
  cartesianDistance, cartesianBearing,
  wgs84ToGaussKruger, gaussKrugerToWgs84
} from '@/lib/geo';

// 本地存储的键名，用于持久化页面状态
const STORAGE_KEY = 'wayfinder_state';

// 定义需要保存的状态接口
interface SavedState {
  mode: CoordMode;        // 坐标模式：wgs84 或 cartesian
  myA: number | null;     // 我方坐标 A (纬度或 X)
  myB: number | null;     // 我方坐标 B (经度或 Y)
  targetA: number | null; // 目标坐标 A (纬度或 X)
  targetB: number | null; // 目标坐标 B (经度或 Y)
  cachedPoints?: CachedPoint[]; // 本地缓存的坐标点
}

/**
 * 从 localStorage 加载保存的状态
 * 如果加载失败或不存在，则返回默认初始状态
 */
function loadState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // 如果加载失败，返回默认初始状态
    return { mode: 'wgs84', myA: null, myB: null, targetA: null, targetB: null, cachedPoints: [] };
  }
  return { mode: 'wgs84', myA: null, myB: null, targetA: null, targetB: null, cachedPoints: [] };
}

/**
 * 将当前状态保存到 localStorage
 */
function saveState(s: SavedState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

export default function Index() {
  // 初始化状态，尝试从本地存储恢复
  const saved = loadState();
  const [mode, setMode] = useState<CoordMode>(saved.mode);
  const [myA, setMyA] = useState<number | null>(saved.myA);
  const [myB, setMyB] = useState<number | null>(saved.myB);
  const [targetA, setTargetA] = useState<number | null>(saved.targetA);
  const [targetB, setTargetB] = useState<number | null>(saved.targetB);
  
  // 缓存点的状态
  const [cachedPoints, setCachedPoints] = useState<CachedPoint[]>(saved.cachedPoints || []);
  const [cacheDrawerOpen, setCacheDrawerOpen] = useState(false);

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

  // 每当核心状态发生变化时，持久化到本地存储
  useEffect(() => {
    saveState({ mode, myA, myB, targetA, targetB, cachedPoints });
  }, [mode, myA, myB, targetA, targetB, cachedPoints]);

  /**
   * 切换模式，并在 WGS84 和笛卡尔坐标系之间转换当期的定位点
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
      if (myA !== null && myB !== null) {
        const wgs = gaussKrugerToWgs84(myA, myB); // myA 为南北轴 X, myB 为东西轴 Y
        newMyA = wgs.lat; newMyB = wgs.lon;
      }
      if (targetA !== null && targetB !== null) {
        const wgs = gaussKrugerToWgs84(targetA, targetB);
        newTargetA = wgs.lat; newTargetB = wgs.lon;
      }
      setMyA(newMyA); setMyB(newMyB); setTargetA(newTargetA); setTargetB(newTargetB);
    }
    
    setMode(newMode);
  };

  /**
   * 处理 GPS 导入逻辑
   * 如果当前在 WGS84，则直接赋值；如果在直角系，则进行投影后再赋值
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

  // 计算距离和方位角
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
   * 判断是否 "对准目标"
   * 计算目标方位角与当前设备朝向的差值，如果绝对值在 5 度以内，则视为对准
   */
  const onTrack = targetBearingDeg !== null && Math.abs(((targetBearingDeg - heading + 540) % 360) - 180) <= 5;

  /**
   * 当对准目标时，触发设备震动反馈 (如果浏览器支持)
   */
  useEffect(() => {
    if (onTrack && navigator.vibrate) {
      navigator.vibrate(50);
    }
  }, [onTrack]);

  // 处理传感器权限申请（主要针对 iOS）
  const handleStartSensors = () => {
    if (!permissionGranted) requestPermission();
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-background"
      style={{ gridTemplateRows: 'auto 1fr auto' }}
      onClick={!permissionGranted ? handleStartSensors : undefined}
    >
      {/* 顶部状态栏：显示定位精度、时间戳和错误信息 */}
      <StatusBar
        accuracy={geo.accuracy}
        timestamp={geo.timestamp}
        gpsError={geo.error}
        action={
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
        }
      />

      {/* 模式切换器：在 wgs84 和 cartesian 之间切换 */}
      <div className="flex flex-col items-center px-4 pb-2">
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
        {mode === 'cartesian' && (
          <span className="font-label text-[10px] text-accent mt-1.5 opacity-80 mb-2">
            仅限高斯-克吕格全值坐标 (X:7位, Y:8位)
          </span>
        )}
        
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
        <div className="text-center px-4 py-2">
          <span className="font-label text-accent text-xs">点击屏幕启用罗盘传感器</span>
        </div>
      )}

      {/* 中心显示区域：
          - 平面模式且坐标完整时展示网格视图 (GridView)
          - 其他情况下展示罗盘刻度盘 (CompassDial) */}
      <div className="flex-1 flex items-center justify-center">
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
