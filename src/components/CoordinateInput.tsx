import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  decimalToDms,
  dmsToDecimal,
  validateCoordinatePair,
  validateDmsParts,
  type DmsParts,
} from '@/lib/geo';
import { toast } from '@/components/ui/use-toast';

export type CoordMode = 'wgs84' | 'cartesian';

/**
 * 坐标手动输入弹窗组件 (CoordinateInput)
 *
 * 提供一个定制化数字键盘，用于快速输入经纬度或高斯-克吕格全值坐标。
 * WGS84 模式采用度分秒输入，保存时再统一转换为十进制度；XY 模式直接
 * 输入高斯-克吕格全值坐标。
 */
interface CoordinateInputProps {
  open: boolean;                                     // 弹窗是否打开
  onClose: () => void;                               // 点击取消或背景关闭的回调
  onSave: (coords: { a: number; b: number }) => void;// 点击确认保存时的回调
  mode: CoordMode;                                   // 当前坐标输入模式 (wgs84 或 cartesian)
  title: string;                                     // 弹窗顶部显示的标题
  initialA?: number;                                 // 欲编辑坐标 A 的初始值
  initialB?: number;                                 // 欲编辑坐标 B 的初始值
}

export default function CoordinateInput({
  open, onClose, onSave, mode, title, initialA, initialB
}: CoordinateInputProps) {
  const [valueA, setValueA] = useState(initialA?.toString() ?? '');
  const [valueB, setValueB] = useState(initialB?.toString() ?? '');
  const [dmsA, setDmsA] = useState(() => dmsToFields(initialA));
  const [dmsB, setDmsB] = useState(() => dmsToFields(initialB));
  const [activeField, setActiveField] = useState<FieldKey>('a');

  /**
   * 每次弹窗打开时同步外部初始值。
   *
   * 弹窗关闭期间外层坐标可能由 GPS 导入、缓存点选择或模式切换修改；重新打开
   * 时必须以最新 props 为准，避免继续编辑上一次弹窗残留的本地输入状态。
   */
  useEffect(() => {
    if (!open) return;
    setValueA(initialA?.toString() ?? '');
    setValueB(initialB?.toString() ?? '');
    setDmsA(dmsToFields(initialA));
    setDmsB(dmsToFields(initialB));
    setActiveField(mode === 'wgs84' ? 'aDeg' : 'a');
  }, [open, initialA, initialB, mode]);

  const labelA = mode === 'wgs84' ? '纬度 LAT' : 'X (北)';
  const labelB = mode === 'wgs84' ? '经度 LON' : 'Y (东)';

  /**
   * 保存当前输入。
   *
   * 两种坐标模式的输入结构不同，因此保存前分别做格式转换和校验。校验失败
   * 时只给出 toast，不关闭弹窗，方便用户直接修正当前字段。
   */
  const handleSave = () => {
    if (mode === 'wgs84') {
      const latParts = fieldsToDms(dmsA);
      const lonParts = fieldsToDms(dmsB);
      const validationError = validateDmsParts('lat', latParts) ?? validateDmsParts('lon', lonParts);
      if (validationError) {
        toast({
          variant: 'destructive',
          title: '坐标无效',
          description: validationError,
        });
        return;
      }

      onSave({
        a: Number(dmsToDecimal(latParts).toFixed(8)),
        b: Number(dmsToDecimal(lonParts).toFixed(8)),
      });
      onClose();
      return;
    }

    const a = parseFloat(valueA);
    const b = parseFloat(valueB);
    
    const validationError = validateCoordinatePair(mode, a, b);
    if (validationError) {
      toast({
        variant: 'destructive',
        title: '坐标无效',
        description: validationError,
      });
      return;
    }

    onSave({ a, b });
    onClose();
  };

  /**
   * 处理虚拟数字键盘按键点击事件。
   *
   * DMS 模式下，负号只允许作用在“度”字段，分钟和秒始终非负；秒允许小数，
   * 度和分保持整数输入。XY 模式直接维护两个字符串坐标，并防止重复小数点。
   */
  const handleKey = (key: string, target: FieldKey) => {
    if (mode === 'wgs84' && target !== 'a' && target !== 'b') {
      const isLat = target.startsWith('a');
      const part = target.endsWith('Deg') ? 'deg' : target.endsWith('Min') ? 'min' : 'sec';
      const setter = isLat ? setDmsA : setDmsB;
      setter((prev) => {
        const value = prev[part];
        if (key === 'DEL') return { ...prev, [part]: value.slice(0, -1) };
        if (key === '-' && part === 'deg') {
          return { ...prev, [part]: value.startsWith('-') ? value.slice(1) : `-${value}` };
        }
        if (key === '-' || (key === '.' && part !== 'sec') || (key === '.' && value.includes('.'))) {
          return prev;
        }
        return { ...prev, [part]: value + key };
      });
      return;
    }

    if (target !== 'a' && target !== 'b') return;
    const setter = target === 'a' ? setValueA : setValueB;
    const value = target === 'a' ? valueA : valueB;
    if (key === 'DEL') {
      setter(value.slice(0, -1));
    } else if (key === '.' && value.includes('.')) {
      return;
    } else if (key === '-') {
      setter(v => v.startsWith('-') ? v.slice(1) : '-' + v);
    } else {
      setter(v => v + key);
    }
  };

  /**
   * 将焦点移动到下一个逻辑字段。
   *
   * WGS84 模式按照纬度度/分/秒、经度度/分/秒的顺序循环；XY 模式只在
   * A/B 两个坐标之间切换，便于用户用纯键盘完成录入。
   */
  const handleNextField = () => {
    const fields: FieldKey[] = mode === 'wgs84'
      ? ['aDeg', 'aMin', 'aSec', 'bDeg', 'bMin', 'bSec']
      : ['a', 'b'];
    const index = fields.indexOf(activeField);
    setActiveField(fields[(index + 1) % fields.length]);
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0', '.'];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-background/80 backdrop-blur-sm"
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <motion.div
            className="bg-card rounded-t-[24px] shadow-instrument px-6 pb-8"
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.5rem)' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.3, ease: [0.2, 0.0, 0, 1.0] }}
          >
            {/* 弹窗顶部标题栏 (Header) */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-label text-foreground text-base">{title}</h2>
              <button onClick={onClose} className="font-label text-muted-foreground px-3 py-1">
                取消
              </button>
            </div>

            {/* 坐标系两个维度的切换输入框区域 (Fields) */}
            {mode === 'wgs84' ? (
              <div className="space-y-4 mb-6">
                <DmsRow
                  label={labelA}
                  prefix="a"
                  value={dmsA}
                  activeField={activeField}
                  onFocus={setActiveField}
                />
                <DmsRow
                  label={labelB}
                  prefix="b"
                  value={dmsB}
                  activeField={activeField}
                  onFocus={setActiveField}
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div
                  className={`p-4 rounded-lg border-2 transition-colors duration-150 cursor-pointer ${
                    activeField === 'a' ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-secondary'
                  }`}
                  onClick={() => setActiveField('a')}
                >
                  <span className={`font-label block mb-1 ${activeField === 'a' ? 'text-primary' : 'text-muted-foreground'}`}>
                    {labelA}
                  </span>
                  <span className="font-coord text-foreground text-lg block min-h-[1.75rem]">
                    {valueA || '—'}
                  </span>
                </div>
                <div
                  className={`p-4 rounded-lg border-2 transition-colors duration-150 cursor-pointer ${
                    activeField === 'b' ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-secondary'
                  }`}
                  onClick={() => setActiveField('b')}
                >
                  <span className={`font-label block mb-1 ${activeField === 'b' ? 'text-primary' : 'text-muted-foreground'}`}>
                    {labelB}
                  </span>
                  <span className="font-coord text-foreground text-lg block min-h-[1.75rem]">
                    {valueB || '—'}
                  </span>
                </div>
              </div>
            )}

            {/* 自定义虚拟数字键盘 (Numeric Keypad) */}
            <div className="grid grid-cols-3 gap-2 mb-4">
              {keys.map((key) => (
                <button
                  key={key}
                  className="h-14 rounded-lg bg-secondary text-foreground font-mono text-xl font-semibold active:bg-muted transition-colors duration-150"
                  onClick={() => handleKey(key, activeField)}
                >
                  {key}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                className="h-14 rounded-lg bg-primary text-primary-foreground font-label active:opacity-80 transition-opacity duration-150"
                onClick={handleSave}
              >
                确认
              </button>
              <button
                className="h-14 rounded-lg bg-secondary text-primary font-label active:bg-muted transition-colors duration-150"
                onClick={handleNextField}
              >
                下一个
              </button>
              <button
                className="h-14 rounded-lg bg-secondary text-accent font-label active:bg-muted transition-colors duration-150"
                onClick={() => handleKey('DEL', activeField)}
              >
                删除
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type DmsFieldState = Record<keyof DmsParts, string>;
type DmsFieldPart = 'Deg' | 'Min' | 'Sec';
type FieldKey = 'a' | 'b' | `a${DmsFieldPart}` | `b${DmsFieldPart}`;

/**
 * 把外部十进制度初始值转换为弹窗内部的 DMS 字符串字段。
 *
 * 输入框必须保存字符串，而不是 number，才能保留用户正在输入中的中间态
 * （例如空值、负号、尚未输入完整的小数）。
 */
function dmsToFields(value?: number): DmsFieldState {
  if (value === undefined) return { deg: '', min: '', sec: '' };
  const dms = decimalToDms(value);
  return {
    deg: Object.is(dms.deg, -0) ? '-0' : dms.deg.toString(),
    min: dms.min.toString(),
    sec: trimNumber(dms.sec, 3),
  };
}

/**
 * 把 DMS 字符串字段转换为数值结构，供校验和最终保存使用。
 *
 * 空字符串会被 `parseFloat` 转为 NaN，随后由 `validateDmsParts` 给出统一
 * 的“数值无效”提示。
 */
function fieldsToDms(fields: DmsFieldState): DmsParts {
  return {
    deg: parseFloat(fields.deg),
    min: parseFloat(fields.min),
    sec: parseFloat(fields.sec),
  };
}

/**
 * 格式化 DMS 秒字段。
 *
 * 去掉多余的尾随 0，可以避免从已有坐标进入编辑态时展示过长的小数。
 */
function trimNumber(value: number, precision: number): string {
  return value.toFixed(precision).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * 渲染一行 DMS 输入字段。
 *
 * 该组件只负责展示和焦点切换，实际输入字符由上层虚拟键盘统一处理，保证
 * 所有字段共享同一套删除、负号和小数点规则。
 */
function DmsRow({
  label,
  prefix,
  value,
  activeField,
  onFocus,
}: {
  label: string;
  prefix: 'a' | 'b';
  value: DmsFieldState;
  activeField: FieldKey;
  onFocus: (field: FieldKey) => void;
}) {
  const fields: Array<{ key: keyof DmsParts; suffix: DmsFieldPart; label: string }> = [
    { key: 'deg', suffix: 'Deg', label: '度' },
    { key: 'min', suffix: 'Min', label: '分' },
    { key: 'sec', suffix: 'Sec', label: '秒' },
  ];

  return (
    <div>
      <span className="font-label text-muted-foreground block mb-2">{label}</span>
      <div className="grid grid-cols-3 gap-2">
        {fields.map((field) => {
          const fieldKey = `${prefix}${field.suffix}` as FieldKey;
          const isActive = activeField === fieldKey;
          return (
            <button
              key={field.key}
              type="button"
              className={`p-3 rounded-lg border-2 text-left transition-colors duration-150 ${
                isActive ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-secondary'
              }`}
              onClick={() => onFocus(fieldKey)}
            >
              <span className="font-coord text-foreground text-lg block min-h-[1.75rem]">
                {value[field.key] || '—'}
              </span>
              <span className={`font-label text-xs ${isActive ? 'text-primary' : 'text-muted-foreground'}`}>
                {field.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
