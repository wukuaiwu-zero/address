import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { validateCoordinatePair } from '@/lib/geo';
import { toast } from '@/components/ui/use-toast';

export type CoordMode = 'wgs84' | 'cartesian';

/**
 * 坐标手动输入弹窗组件 (CoordinateInput)
 * 提供一个定制化的数字小键盘，用于快速输入经纬度或高斯-克吕格全值坐标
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
  const [activeField, setActiveField] = useState<'a' | 'b'>('a');

  useEffect(() => {
    if (!open) return;
    setValueA(initialA?.toString() ?? '');
    setValueB(initialB?.toString() ?? '');
    setActiveField('a');
  }, [open, initialA, initialB, mode]);

  const labelA = mode === 'wgs84' ? '纬度 LAT' : 'X (北)';
  const labelB = mode === 'wgs84' ? '经度 LON' : 'Y (东)';

  const handleSave = () => {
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
   * 处理虚拟数字键盘按键点击事件
   */
  const handleKey = (key: string, target: 'a' | 'b') => {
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

  const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.'];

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
            className="bg-card rounded-t-[24px] shadow-instrument p-6 pb-8"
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
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div
                className={`p-4 rounded-lg border-2 transition-colors duration-150 cursor-pointer ${
                  activeField === 'a' ? 'border-primary bg-secondary' : 'border-border bg-secondary'
                }`}
                onClick={() => setActiveField('a')}
              >
                <span className="font-label text-muted-foreground block mb-1">{labelA}</span>
                <span className="font-coord text-foreground text-lg block min-h-[1.75rem]">
                  {valueA || '—'}
                </span>
              </div>
              <div
                className={`p-4 rounded-lg border-2 transition-colors duration-150 cursor-pointer ${
                  activeField === 'b' ? 'border-primary bg-secondary' : 'border-border bg-secondary'
                }`}
                onClick={() => setActiveField('b')}
              >
                <span className="font-label text-muted-foreground block mb-1">{labelB}</span>
                <span className="font-coord text-foreground text-lg block min-h-[1.75rem]">
                  {valueB || '—'}
                </span>
              </div>
            </div>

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

            <div className="grid grid-cols-2 gap-2">
              <button
                className="h-14 rounded-lg bg-secondary text-accent font-label active:bg-muted transition-colors duration-150"
                onClick={() => handleKey('DEL', activeField)}
              >
                删除
              </button>
              <button
                className="h-14 rounded-lg bg-primary text-primary-foreground font-label active:opacity-80 transition-opacity duration-150"
                onClick={handleSave}
              >
                确认
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
