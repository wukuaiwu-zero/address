import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { CoordMode } from '@/components/CoordinateInput';
import {
  dmsToDecimal,
  formatDms,
  validateCoordinatePair,
  validateDmsParts,
  type DmsParts,
} from '@/lib/geo';
import { toast } from '@/components/ui/use-toast';

/**
 * 缓存的坐标点数据结构
 *
 * 坐标点保存时带上所属坐标模式，避免把经纬度误当作 XY 坐标使用。首页在
 * 选中缓存点时会再次检查 mode，确保当前计算链路中的坐标含义一致。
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
 *
 * 组件本身不直接持久化数据，只通过回调把新增、删除、选中事件交给首页。
 * 这样 localStorage 的读写集中在页面层，抽屉只关注编辑和展示逻辑。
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
  const [newDmsA, setNewDmsA] = useState<DmsInputState>({ deg: '', min: '', sec: '' });
  const [newDmsB, setNewDmsB] = useState<DmsInputState>({ deg: '', min: '', sec: '' });

  /**
   * 提交保存新坐标点。
   *
   * 保存流程包含三步：
   * 1. 校验名称，避免列表中出现无法识别的空白条目。
   * 2. 按当前模式解析坐标，WGS84 先从 DMS 转十进制度，XY 直接解析数值。
   * 3. 调用外部 `onAddPoint`，由页面层补充 ID 并持久化。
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
    const a = newMode === 'wgs84' ? dmsToDecimal(fieldsToDms(newDmsA)) : parseFloat(newA);
    const b = newMode === 'wgs84' ? dmsToDecimal(fieldsToDms(newDmsB)) : parseFloat(newB);
    const validationError = newMode === 'wgs84'
      ? validateDmsParts('lat', fieldsToDms(newDmsA)) ?? validateDmsParts('lon', fieldsToDms(newDmsB))
      : validateCoordinatePair(newMode, a, b);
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
    setNewDmsA({ deg: '', min: '', sec: '' });
    setNewDmsB({ deg: '', min: '', sec: '' });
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
                  {newMode === 'wgs84' ? (
                    <>
                      <DmsInputs label="纬度 LAT" value={newDmsA} onChange={setNewDmsA} />
                      <DmsInputs label="经度 LON" value={newDmsB} onChange={setNewDmsB} />
                    </>
                  ) : (
                    <>
                      <input
                        type="number"
                        placeholder="X (北)"
                        className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
                        value={newA}
                        onChange={(e) => setNewA(e.target.value)}
                      />
                      <input
                        type="number"
                        placeholder="Y (东)"
                        className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
                        value={newB}
                        onChange={(e) => setNewB(e.target.value)}
                      />
                    </>
                  )}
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
                              {p.mode === 'wgs84' ? `${formatDms(p.a)}, ${formatDms(p.b)}` : `${p.a}, ${p.b}`}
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

type DmsInputState = Record<keyof DmsParts, string>;

/**
 * 将缓存点表单中的 DMS 字符串字段转换为数值结构。
 *
 * 这里不提前兜底空字符串，让 NaN 继续流入校验函数，以便所有 DMS 输入错误
 * 都由统一的校验逻辑生成提示文案。
 */
function fieldsToDms(fields: DmsInputState): DmsParts {
  return {
    deg: parseFloat(fields.deg),
    min: parseFloat(fields.min),
    sec: parseFloat(fields.sec),
  };
}

/**
 * 渲染缓存点表单中的一组 DMS 输入框。
 *
 * 与主坐标输入弹窗不同，缓存抽屉使用原生 input，适合批量录入和系统键盘；
 * 但保存前仍复用同一套 DMS 校验函数，保持坐标合法性一致。
 */
function DmsInputs({
  label,
  value,
  onChange,
}: {
  label: string;
  value: DmsInputState;
  onChange: (next: DmsInputState) => void;
}) {
  const update = (key: keyof DmsParts, nextValue: string) => {
    onChange({ ...value, [key]: nextValue });
  };

  return (
    <div>
      <span className="font-label text-muted-foreground text-xs block mb-2">{label}</span>
      <div className="grid grid-cols-3 gap-2">
        <input
          type="number"
          inputMode="numeric"
          placeholder="度"
          className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
          value={value.deg}
          onChange={(e) => update('deg', e.target.value)}
        />
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={59}
          placeholder="分"
          className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
          value={value.min}
          onChange={(e) => update('min', e.target.value)}
        />
        <input
          type="number"
          inputMode="decimal"
          min={0}
          max={59.999}
          step="0.001"
          placeholder="秒"
          className="bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
          value={value.sec}
          onChange={(e) => update('sec', e.target.value)}
        />
      </div>
    </div>
  );
}
