import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { isFullValueCoordinate } from '@/lib/geo';

export type CoordMode = 'wgs84' | 'cartesian';

interface CoordinateInputProps {
  open: boolean;
  onClose: () => void;
  onSave: (coords: { a: number; b: number }) => void;
  mode: CoordMode;
  title: string;
  initialA?: number;
  initialB?: number;
}

export default function CoordinateInput({
  open, onClose, onSave, mode, title, initialA, initialB
}: CoordinateInputProps) {
  const [valueA, setValueA] = useState(initialA?.toString() ?? '');
  const [valueB, setValueB] = useState(initialB?.toString() ?? '');

  const labelA = mode === 'wgs84' ? '纬度 LAT' : 'X (北)';
  const labelB = mode === 'wgs84' ? '经度 LON' : 'Y (东)';

  const handleSave = () => {
    const a = parseFloat(valueA);
    const b = parseFloat(valueB);
    
    if (isNaN(a) || isNaN(b)) return;

    // 高斯-克吕格全值坐标强制校验
    if (mode === 'cartesian') {
      if (!isFullValueCoordinate(a, b)) {
        alert('XY模式仅支持高斯-克吕格全值坐标：\n- X 需为 7 位有效数字\n- Y 需为 8 位有效数字（含带号）');
        return;
      }
    }

    onSave({ a, b });
    onClose();
  };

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

  const [activeField, setActiveField] = useState<'a' | 'b'>('a');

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
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-label text-foreground text-base">{title}</h2>
              <button onClick={onClose} className="font-label text-muted-foreground px-3 py-1">
                取消
              </button>
            </div>

            {/* Fields */}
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

            {/* Numeric Keypad */}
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
