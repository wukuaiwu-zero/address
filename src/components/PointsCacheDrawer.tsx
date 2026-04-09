import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { CoordMode } from '@/components/CoordinateInput';
import { validateCoordinatePair } from '@/lib/geo';
import { toast } from '@/components/ui/use-toast';

/**
 * 缓存的坐标点数据结构
 */
export interface CachedPoint {
  id: string;        // 唯一随机标识符
  name: string;      // 坐标点的用户呈现名称，如"基地"
  mode: CoordMode;   // 坐标点所属的模式（wgs84 经纬度 或 cartesian 直角/高斯克吕格）
  a: number;         // 第一坐标值（例如 WGS84 的纬度，或 Cartesian 的 X/北向）
  b: number;         // 第二坐标值（例如 WGS84 的经度，或 Cartesian 的 Y/东向）
}

/**
 * 坐标点缓存抽屉组件 (PointsCacheDrawer) 属性
 */
interface PointsCacheDrawerProps {
  open: boolean;                                     // 抽屉是否展开
  onClose: () => void;                               // 关闭抽屉的回调函数
  points: CachedPoint[];                             // 外部传入的所有缓存坐标点列表
  onAddPoint: (point: Omit<CachedPoint, 'id'>) => void; // 添加新坐标点的回调
  onDeletePoint: (id: string) => void;               // 删除某坐标点的回调
  onSelectPoint: (point: CachedPoint) => void;       // 点击选中某个坐标点时的回调
  currentMode: CoordMode;                            // 当前主页的坐标模式，用于默认选中
}

export default function PointsCacheDrawer({
  open,
  onClose,
  points,
  onAddPoint,
  onDeletePoint,
  onSelectPoint,
  currentMode,
}: PointsCacheDrawerProps) {
  // 控制是否处于添加新点的状态
  const [isAdding, setIsAdding] = useState(false);
  // 新点位的表单状态参数
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<CoordMode>(currentMode);
  const [newA, setNewA] = useState('');
  const [newB, setNewB] = useState('');

  /**
   * 提交保存新坐标点的逻辑处理
   */
  const handleSaveNew = () => {
    // 基础校验
    if (!newName.trim()) {
      toast({
        variant: 'destructive',
        title: '名称不能为空',
        description: '请先填写坐标点名称',
      });
      return;
    }
    const a = parseFloat(newA);
    const b = parseFloat(newB);
    const validationError = validateCoordinatePair(newMode, a, b);
    if (validationError) {
      toast({
        variant: 'destructive',
        title: '坐标无效',
        description: validationError,
      });
      return;
    }

    // 触发外部添加方法，由外部附加随机 ID
    onAddPoint({
      name: newName.trim(),
      mode: newMode,
      a,
      b,
    });
    // 保存成功后重置组件状态
    setIsAdding(false);
    setNewName('');
    setNewA('');
    setNewB('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-background/80 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <motion.div
            className="bg-card rounded-t-[24px] shadow-instrument p-6 pb-8 max-h-[85vh] flex flex-col"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.3, ease: [0.2, 0.0, 0, 1.0] }}
          >
            {/* 抽屉顶部标题栏 (Header) */}
            <div className="flex items-center justify-between mb-4 shrink-0">
              <h2 className="font-label text-foreground text-base">坐标点缓存</h2>
              <button onClick={onClose} className="font-label text-muted-foreground px-3 py-1">
                关闭
              </button>
            </div>

            {isAdding ? (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="flex flex-col gap-4 overflow-y-auto flex-1 px-1">
                  <div className="flex bg-secondary rounded-lg p-1">
                    <button
                      className={`flex-1 py-1.5 rounded-md font-label text-xs transition-colors ${
                        newMode === 'wgs84' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                      }`}
                      onClick={() => setNewMode('wgs84')}
                    >
                      WGS84
                    </button>
                    <button
                      className={`flex-1 py-1.5 rounded-md font-label text-xs transition-colors ${
                        newMode === 'cartesian' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                      }`}
                      onClick={() => setNewMode('cartesian')}
                    >
                      直角 XY
                    </button>
                  </div>
                  
                  <input
                    type="text"
                    placeholder="坐标点名称 (例如: 基地)"
                    className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-label transition-colors"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <input
                    type="number"
                    placeholder={newMode === 'wgs84' ? '纬度 LAT' : 'X (北)'}
                    className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
                    value={newA}
                    onChange={(e) => setNewA(e.target.value)}
                  />
                  <input
                    type="number"
                    placeholder={newMode === 'wgs84' ? '经度 LON' : 'Y (东)'}
                    className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
                    value={newB}
                    onChange={(e) => setNewB(e.target.value)}
                  />
                </div>
                <div className="flex gap-2 pt-4 px-1 shrink-0">
                  <button
                    className="flex-1 py-3 bg-secondary text-accent rounded-lg font-label active:bg-muted"
                    onClick={() => setIsAdding(false)}
                  >
                    取消
                  </button>
                  <button
                    className="flex-1 py-3 bg-primary text-primary-foreground rounded-lg font-label active:opacity-80"
                    onClick={handleSaveNew}
                  >
                    保存
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 overflow-y-auto min-h-0 px-1">
                  {points.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground font-label text-sm">
                      暂无缓存点
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 pb-4">
                      {points.map((p) => (
                        <div key={p.id} className="bg-secondary/50 rounded-lg p-3 flex items-center justify-between border border-border">
                          <div 
                            className="flex flex-col gap-1 flex-1 overflow-hidden cursor-pointer active:opacity-70 transition-opacity" 
                            onClick={() => onSelectPoint(p)}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-label text-foreground text-sm truncate">{p.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground font-label shrink-0">
                                {p.mode === 'wgs84' ? 'GPS' : 'XY'}
                              </span>
                            </div>
                            <span className="font-coord text-muted-foreground text-xs truncate">
                              {p.mode === 'wgs84' ? `${p.a.toFixed(5)}, ${p.b.toFixed(5)}` : `${p.a}, ${p.b}`}
                            </span>
                          </div>
                          <button
                            className="ml-3 p-2 text-destructive opacity-70 hover:opacity-100 active:scale-95 shrink-0 transition-all"
                            onClick={() => onDeletePoint(p.id)}
                            aria-label="删除坐标点"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M3 6h18"></path>
                              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                
                <div className="pt-4 px-1 shrink-0">
                  <button
                    className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-label active:opacity-80 flex items-center justify-center gap-2 shadow-sm transition-opacity"
                    onClick={() => setIsAdding(true)}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="12" y1="5" x2="12" y2="19"></line>
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                    添加坐标点
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
