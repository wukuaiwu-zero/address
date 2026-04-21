import { useMemo, useState } from 'react';
import type React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  formatDms,
  gaussKrugerToWgs84ByBand,
  parseDmsText,
  validateCoordinatePair,
  wgs84ToGaussKrugerByBand,
  type GaussKrugerProjection,
} from '@/lib/geo';
import { toast } from '@/components/ui/use-toast';

type SourceMode = 'decimal' | 'dms' | 'gk6' | 'gk3';

/**
 * 坐标转换工具箱抽屉。
 *
 * 这个组件只负责“单点坐标格式互转”，不参与首页的导航、距离或方位计算。
 * 为了避免不同入口各自实现投影公式，所有真正的坐标转换都下沉到
 * `src/lib/geo.ts`：这里先把用户输入统一归一成 WGS84 十进制度，再一次性
 * 生成 DMS、3°带和 6°带结果。这样无论用户从哪种格式输入，输出口径都一致。
 */
interface CoordinateConverterDrawerProps {
  open: boolean;
  onClose: () => void;
  currentLat?: number | null;
  currentLon?: number | null;
}

interface ConversionResult {
  // 内部标准中间态：任何来源坐标都会先被解析/反算到 WGS84 十进制度。
  lat: number;
  lon: number;
  // 6°带和 3°带都使用 CGCS2000/GRS80、x_0=500000、y_0=0，只是分带规则不同。
  gk6: GaussKrugerProjection;
  gk3: GaussKrugerProjection;
}

export default function CoordinateConverterDrawer({
  open,
  onClose,
  currentLat,
  currentLon,
}: CoordinateConverterDrawerProps) {
  const [sourceMode, setSourceMode] = useState<SourceMode>('decimal');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [latDms, setLatDms] = useState('');
  const [lonDms, setLonDms] = useState('');
  const [x, setX] = useState('');
  const [y, setY] = useState('');
  const [result, setResult] = useState<ConversionResult | null>(null);

  // GPS 可能尚未授权、尚未定位成功或被系统拒绝，因此按钮必须按可用性禁用。
  const canUseCurrent = currentLat !== null && currentLat !== undefined && currentLon !== null && currentLon !== undefined;

  const modeLabel = useMemo(() => {
    switch (sourceMode) {
      case 'decimal':
        return 'WGS84 十进制度';
      case 'dms':
        return '经纬度 DMS';
      case 'gk6':
        return '高斯 6°带';
      case 'gk3':
        return '高斯 3°带';
    }
  }, [sourceMode]);

  const fillCurrentLocation = () => {
    if (!canUseCurrent) {
      toast({
        variant: 'destructive',
        title: '暂无定位',
        description: '当前还没有可用 GPS 坐标',
      });
      return;
    }

    // 填入 GPS 时强制切回十进制度输入，避免把经纬度误写进高斯 X/Y 输入框。
    setSourceMode('decimal');
    setLat(currentLat.toFixed(8));
    setLon(currentLon.toFixed(8));
  };

  const handleConvert = () => {
    // 转换入口不直接读取具体字段，而是交给 readSourceCoordinate 按当前来源模式解析。
    // 解析失败时只弹 toast 并保留原输入，用户可以直接修正。
    const parsed = readSourceCoordinate(sourceMode, {
      lat,
      lon,
      latDms,
      lonDms,
      x,
      y,
    });

    if ('error' in parsed) {
      toast({
        variant: 'destructive',
        title: '坐标无效',
        description: parsed.error,
      });
      return;
    }

    // 统一输出全量结果，方便用户同时核对 3°带、6°带、DMS 和十进制度。
    setResult({
      lat: parsed.lat,
      lon: parsed.lon,
      gk6: wgs84ToGaussKrugerByBand(parsed.lat, parsed.lon, 6),
      gk3: wgs84ToGaussKrugerByBand(parsed.lat, parsed.lon, 3),
    });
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
            className="bg-card rounded-t-[24px] shadow-instrument p-5 pb-7 max-h-[88vh] flex flex-col"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.3, ease: [0.2, 0.0, 0, 1.0] }}
          >
            <div className="flex items-center justify-between mb-4 shrink-0">
              <div>
                <h2 className="font-label text-foreground text-base">坐标转换</h2>
                <span className="font-label text-muted-foreground text-[11px]">CGCS2000 / GRS80</span>
              </div>
              <button onClick={onClose} className="font-label text-muted-foreground px-3 py-1">
                关闭
              </button>
            </div>

            <div className="flex-1 overflow-y-auto min-h-0 pr-1">
              <div className="grid grid-cols-4 gap-1 bg-secondary rounded-lg p-1 mb-4">
                <ModeButton active={sourceMode === 'decimal'} onClick={() => setSourceMode('decimal')}>十进制</ModeButton>
                <ModeButton active={sourceMode === 'dms'} onClick={() => setSourceMode('dms')}>DMS</ModeButton>
                <ModeButton active={sourceMode === 'gk6'} onClick={() => setSourceMode('gk6')}>6°带</ModeButton>
                <ModeButton active={sourceMode === 'gk3'} onClick={() => setSourceMode('gk3')}>3°带</ModeButton>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-label text-primary text-xs">{modeLabel}</span>
                  <button
                    className="font-label text-xs text-accent px-2 py-1 rounded bg-secondary active:bg-muted disabled:opacity-40"
                    onClick={fillCurrentLocation}
                    disabled={!canUseCurrent}
                  >
                    填入GPS
                  </button>
                </div>

                {sourceMode === 'decimal' && (
                  <TwoFieldInput
                    firstLabel="纬度 LAT"
                    secondLabel="经度 LON"
                    firstValue={lat}
                    secondValue={lon}
                    onFirstChange={setLat}
                    onSecondChange={setLon}
                    firstPlaceholder="38.036261"
                    secondPlaceholder="114.783439"
                  />
                )}

                {sourceMode === 'dms' && (
                  <TwoFieldInput
                    firstLabel="纬度 DMS"
                    secondLabel="经度 DMS"
                    firstValue={latDms}
                    secondValue={lonDms}
                    onFirstChange={setLatDms}
                    onSecondChange={setLonDms}
                    firstPlaceholder={"38°2'10.540\"N"}
                    secondPlaceholder={"114°47'0.380\"E"}
                  />
                )}

                {(sourceMode === 'gk6' || sourceMode === 'gk3') && (
                  <TwoFieldInput
                    firstLabel="X / Northing"
                    secondLabel="Y / 全值 Easting"
                    firstValue={x}
                    secondValue={y}
                    onFirstChange={setX}
                    onSecondChange={setY}
                    firstPlaceholder="4213842.886"
                    secondPlaceholder={sourceMode === 'gk6' ? '20305398.093' : '40528717.859'}
                  />
                )}

                <button
                  className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-label active:opacity-80 transition-opacity"
                  onClick={handleConvert}
                >
                  转换
                </button>
              </div>

              {result && (
                <div className="mt-5 space-y-3">
                  <ResultSection title="WGS84 十进制度">
                    <ResultRow label="纬度 LAT" value={result.lat.toFixed(8)} />
                    <ResultRow label="经度 LON" value={result.lon.toFixed(8)} />
                  </ResultSection>

                  <ResultSection title="经纬度 DMS">
                    <ResultRow label="纬度 LAT" value={formatDms(result.lat, 3)} />
                    <ResultRow label="经度 LON" value={formatDms(result.lon, 3)} />
                  </ResultSection>

                  <ProjectionResult title="高斯-克吕格 6°带" projection={result.gk6} />
                  <ProjectionResult title="高斯-克吕格 3°带" projection={result.gk3} />
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function readSourceCoordinate(
  sourceMode: SourceMode,
  fields: {
    lat: string;
    lon: string;
    latDms: string;
    lonDms: string;
    x: string;
    y: string;
  }
): { lat: number; lon: number } | { error: string } {
  // 十进制度输入直接按 WGS84 纬经度范围校验。
  if (sourceMode === 'decimal') {
    const lat = Number(fields.lat);
    const lon = Number(fields.lon);
    const validationError = validateCoordinatePair('wgs84', lat, lon);
    return validationError ? { error: validationError } : { lat, lon };
  }

  // DMS 输入允许用户粘贴 `38°2'10.540"N`、`38 2 10.540` 等常见文本格式。
  // parseDmsText 只负责语法解析，范围合法性仍统一交给 validateCoordinatePair。
  if (sourceMode === 'dms') {
    const lat = parseDmsText(fields.latDms);
    const lon = parseDmsText(fields.lonDms);
    if (lat === null || lon === null) return { error: '请输入合法的度分秒坐标' };
    const validationError = validateCoordinatePair('wgs84', lat, lon);
    return validationError ? { error: validationError } : { lat, lon };
  }

  // 高斯坐标来源需要先按用户选择的 3°/6°带反算成经纬度。
  // 这里不复用首页的 XY 校验，因为工具箱需要允许 3°带 Y=40xxxxxx 这类输入。
  const x = Number(fields.x);
  const y = Number(fields.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { error: '请输入合法的高斯坐标数值' };
  }

  const restored = gaussKrugerToWgs84ByBand(x, y, sourceMode === 'gk6' ? 6 : 3);
  const validationError = validateCoordinatePair('wgs84', restored.lat, restored.lon);
  return validationError ? { error: validationError } : restored;
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      className={`py-2 rounded-md font-label text-xs transition-colors ${
        active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function TwoFieldInput({
  firstLabel,
  secondLabel,
  firstValue,
  secondValue,
  onFirstChange,
  onSecondChange,
  firstPlaceholder,
  secondPlaceholder,
}: {
  firstLabel: string;
  secondLabel: string;
  firstValue: string;
  secondValue: string;
  onFirstChange: (value: string) => void;
  onSecondChange: (value: string) => void;
  firstPlaceholder: string;
  secondPlaceholder: string;
}) {
  return (
    <div className="grid grid-cols-1 gap-3">
      <label className="block">
        <span className="font-label text-muted-foreground text-xs block mb-1">{firstLabel}</span>
        <input
          className="w-full bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
          value={firstValue}
          onChange={(e) => onFirstChange(e.target.value)}
          placeholder={firstPlaceholder}
        />
      </label>
      <label className="block">
        <span className="font-label text-muted-foreground text-xs block mb-1">{secondLabel}</span>
        <input
          className="w-full bg-secondary text-foreground text-sm p-3 rounded-lg border border-transparent focus:border-primary outline-none font-coord transition-colors"
          value={secondValue}
          onChange={(e) => onSecondChange(e.target.value)}
          placeholder={secondPlaceholder}
        />
      </label>
    </div>
  );
}

function ResultSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-border rounded-lg p-3 bg-secondary/40">
      <h3 className="font-label text-foreground text-xs mb-2">{title}</h3>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function ProjectionResult({ title, projection }: { title: string; projection: GaussKrugerProjection }) {
  return (
    <ResultSection title={title}>
      <ResultRow label="X / Northing" value={projection.x.toFixed(3)} />
      <ResultRow label="Y / 全值 Easting" value={projection.y.toFixed(3)} />
      <ResultRow label="带号" value={projection.zone.toString()} />
      <ResultRow label="中央经线" value={`${projection.centralMeridian}°`} />
      <ResultRow label="Easting" value={projection.easting.toFixed(3)} />
      <ResultRow label="Northing" value={projection.northing.toFixed(3)} />
    </ResultSection>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 min-w-0">
      <span className="font-label text-muted-foreground text-[11px]">{label}</span>
      <span className="font-coord text-foreground text-xs break-all text-right">{value}</span>
    </div>
  );
}
