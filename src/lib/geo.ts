import proj4 from 'proj4';

const GAUSS_KRUGER_FULL_Y_FACTOR = 1000000;
const GAUSS_KRUGER_MIN_X = 1000000;
const GAUSS_KRUGER_MAX_X = 9999999;
// 国内 6 度带通常为 13-23 带；收紧范围可以避免把 3 度带 39/40/41 等误当作 6 度带。
const CHINA_6_DEGREE_MIN_ZONE = 13;
const CHINA_6_DEGREE_MAX_ZONE = 23;
const MIN_REASONABLE_EASTING = 100000;
const MAX_REASONABLE_EASTING = 900000;

export type GaussKrugerBand = 3 | 6;

/**
 * 高斯-克吕格正算结果。
 *
 * App 的界面约定使用 X/Y 展示：
 * - X: Northing，北向坐标，近似表示距赤道的投影距离。
 * - Y: 全值 Easting，即 `带号 * 1000000 + Easting`。
 *
 * 同时保留 zone、centralMeridian、easting、northing 这些中间量，是为了让
 * 工具箱能把“分带是否正确、中央经线是多少、是否全值坐标”展示清楚。
 */
export interface GaussKrugerProjection {
  x: number;
  y: number;
  zone: number;
  centralMeridian: number;
  easting: number;
  northing: number;
}

/**
 * 计算两个 WGS84 经纬度点之间的球面近似距离，返回值单位为米。
 *
 * 应用内的经纬度模式直接使用 GPS/WGS84 坐标，不能用平面勾股距离估算。
 * Haversine 公式在中短距离导航场景下稳定且计算量小，适合实时刷新 UI。
 */
export function haversineDistance(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * 计算从起点指向终点的初始方位角。
 *
 * 返回值以正北为 0 度，并按顺时针增长到 360 度以内。该约定与设备罗盘
 * heading 保持一致，因此首页可以直接用它和设备朝向做角度差计算。
 */
export function bearing(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * 计算平面直角坐标系下两点之间的欧几里得距离，返回值单位为米。
 *
 * XY 模式使用高斯-克吕格全值坐标；由于两点在同一投影平面内，直接使用
 * 坐标差即可得到平面距离。Y 值携带带号前缀时，两点必须已通过校验保证
 * 处于可比较的全值坐标格式。
 */
export function cartesianDistance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

/**
 * 计算平面直角坐标系下的方位角。
 *
 * 高斯-克吕格坐标中 X 表示北向 Northing，Y 表示东向 Easting，因此这里
 * 将 X 差值作为正北轴、Y 差值作为正东轴。`atan2(dy, dx)` 得到的角度
 * 正好是从正北开始顺时针旋转的方位角。
 */
export function cartesianBearing(x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1; // 南北向差异 (Northing diff)
  const dy = y2 - y1; // 东西向差异 (Easting diff)
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (angle + 360) % 360;
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

export function formatBearing(degrees: number): string {
  return `${degrees.toFixed(1)}°`;
}

export interface DmsParts {
  deg: number;
  min: number;
  sec: number;
}

/**
 * 将十进制度坐标转换为度分秒结构。
 *
 * 秒数保留三位小数，并处理 59.999... 进位导致的 60 秒/60 分边界，避免
 * UI 中出现不可输入或不可校验的 DMS 数值。
 */
export function decimalToDms(value: number): DmsParts {
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  let wholeDegrees = Math.floor(abs);
  const minuteFloat = (abs - wholeDegrees) * 60;
  let wholeMinutes = Math.floor(minuteFloat);
  let seconds = Number(((minuteFloat - wholeMinutes) * 60).toFixed(3));

  if (seconds >= 60) {
    seconds = 0;
    wholeMinutes += 1;
  }
  if (wholeMinutes >= 60) {
    wholeMinutes = 0;
    wholeDegrees += 1;
  }

  return {
    deg: sign * wholeDegrees,
    min: wholeMinutes,
    sec: seconds,
  };
}

/**
 * 将度分秒结构转换回十进制度。
 *
 * 符号只由度字段承载，分钟和秒始终视为非负增量。`Object.is(deg, -0)`
 * 用于保留用户输入 `-0°xx'xx"` 这类南纬/西经接近 0 的方向语义。
 */
export function dmsToDecimal({ deg, min, sec }: DmsParts): number {
  const sign = deg < 0 || Object.is(deg, -0) ? -1 : 1;
  return sign * (Math.abs(deg) + min / 60 + sec / 3600);
}

/**
 * 将十进制度格式化为可读的度分秒文本。
 *
 * 该函数仅负责展示，不做范围校验；调用方需要在保存前通过
 * `validateDmsParts` 或 `validateCoordinatePair` 校验坐标合法性。
 */
export function formatDms(value: number, precision = 2): string {
  const { deg, min, sec } = decimalToDms(value);
  const degreeText = Object.is(deg, -0) ? '-0' : deg.toString();
  return `${degreeText}°${min}'${sec.toFixed(precision)}"`;
}

/**
 * 解析用户粘贴的度分秒文本为十进制度。
 *
 * 支持常见写法：
 * - `38°2′10.540"N`
 * - `38 2 10.540`
 * - `114度47分0.380秒E`
 *
 * 该函数只做“文本格式 -> 数值”的宽松解析；纬度/经度范围校验由调用方根据
 * 字段含义执行。这样同一解析函数可以同时服务纬度和经度输入。
 */
export function parseDmsText(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const direction = trimmed.match(/[NSEW东南西北]/i)?.[0].toUpperCase();
  const signFromDirection = direction === 'S' || direction === 'W' || direction === '南' || direction === '西'
    ? -1
    : 1;
  const hasNegativeSign = /^-/.test(trimmed);
  const parts = trimmed
    .replace(/[NSEW东南西北]/gi, '')
    .replace(/[度°]/g, ' ')
    .replace(/[分′']/g, ' ')
    .replace(/[秒″"]/g, ' ')
    .replace(/,/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);

  if (parts.length === 0 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }

  const [deg, min = 0, sec = 0] = parts;
  if (Math.abs(min) >= 60 || Math.abs(sec) >= 60) return null;

  const sign = hasNegativeSign ? -1 : signFromDirection;
  return sign * (Math.abs(deg) + Math.abs(min) / 60 + Math.abs(sec) / 3600);
}

/**
 * 校验 DMS 输入是否合法，并根据纬度/经度应用不同的范围约束。
 *
 * 分、秒使用半开区间是为了保证任意合法 DMS 都只有一种规范表示；
 * 如果输入等于 60，应当在转换阶段进位，而不是作为最终值保存。
 */
export function validateDmsParts(
  kind: 'lat' | 'lon',
  parts: DmsParts
): string | null {
  const { deg, min, sec } = parts;
  if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) {
    return '度分秒数值无效';
  }
  if (!Number.isInteger(deg) || !Number.isInteger(min)) {
    return '度和分必须为整数';
  }
  if (min < 0 || min >= 60) return '分必须在 0 到 59 之间';
  if (sec < 0 || sec >= 60) return '秒必须在 0 到 60 之间';

  const decimal = dmsToDecimal(parts);
  if (kind === 'lat' && (decimal < -90 || decimal > 90)) {
    return '纬度必须在 -90° 到 90° 之间';
  }
  if (kind === 'lon' && (decimal < -180 || decimal > 180)) {
    return '经度必须在 -180° 到 180° 之间';
  }
  return null;
}

/**
 * 将方位角转换为八方向英文缩写。
 *
 * 当前主要用于状态展示或后续扩展；取整到最近的 45 度扇区，便于把连续
 * 角度映射到 N/NE/E 等离散方向。
 */
export function getCardinalDirection(degrees: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(degrees / 45) % 8;
  return dirs[index];
}

/**
 * 校验是否为国内高斯-克吕格 6 度带全值坐标
 * X: 7位整数 (1,000,000 - 9,999,999) - 代表距离赤道的距离
 * Y: 8位数值 - 前 2 位为 6 度带带号，后 6 位为偏移后的 Easting
 *
 * 注意：北京/华北一带的 3 度带全值 Y 常以 39 开头，而 6 度带应以 20 开头。
 * 这里明确只接受国内 6 度带，避免反算时把 3 度带带号按 6 度带解释。
 */
export function isFullValueCoordinate(x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

  const zone = getGaussKrugerZoneFromFullY(y);
  const easting = getGaussKrugerEastingFromFullY(y);

  const isXValid = x >= GAUSS_KRUGER_MIN_X && x <= GAUSS_KRUGER_MAX_X;
  const isZoneValid = zone >= CHINA_6_DEGREE_MIN_ZONE && zone <= CHINA_6_DEGREE_MAX_ZONE;
  const isEastingValid = easting >= MIN_REASONABLE_EASTING && easting <= MAX_REASONABLE_EASTING;

  return isXValid && isZoneValid && isEastingValid;
}

/**
 * 统一校验坐标对。
 *
 * WGS84 模式按纬经度范围校验；XY 模式限制为高斯-克吕格全值坐标，避免
 * 用户输入局部坐标或缺少带号的 Y 值后，在距离和反算时得到不可解释结果。
 */
export function validateCoordinatePair(
  mode: 'wgs84' | 'cartesian',
  a: number,
  b: number
): string | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return '坐标数值无效';
  }

  if (mode === 'wgs84') {
    if (a < -90 || a > 90) return '纬度必须在 -90 到 90 之间';
    if (b < -180 || b > 180) return '经度必须在 -180 到 180 之间';
    return null;
  }

  if (!isFullValueCoordinate(a, b)) {
    return 'XY模式仅支持国内高斯-克吕格6度带全值坐标：X 需为 7 位，Y 需为 13-23 带开头的 8 位数值';
  }

  return null;
}

/**
 * 将 WGS84 (CGCS2000) 经纬度转换为高斯-克吕格 6度带全值坐标
 * X 为北向 (Northing)，Y 为东向 (Easting, 8位，包含带号)
 *
 * 本项目约定页面中的 A/B 在 XY 模式下分别对应 X/Y。proj4 返回顺序为
 * `[Easting, Northing]`，因此这里需要显式重排，并把带号拼回 Y 全值。
 */
export function wgs84ToGaussKruger(lat: number, lon: number): { x: number; y: number } {
  const projected = wgs84ToGaussKrugerByBand(lat, lon, 6);
  return { x: projected.x, y: projected.y };
}

/**
 * 将高斯-克吕格 6度带全值坐标 反算为 WGS84 经纬度
 * x 是北向 (Northing)，y 是东向 (Easting, 8位，包含带号)
 *
 * Y 的百万位以上保存 6 度带带号，余数是投影 Easting。反算时必须先拆分
 * 这两部分，再根据带号还原中央经线。
 */
export function gaussKrugerToWgs84(x: number, y: number): { lat: number; lon: number } {
  return gaussKrugerToWgs84ByBand(x, y, 6);
}

/**
 * WGS84/CGCS2000 经纬度正算为指定分带的高斯-克吕格全值坐标。
 *
 * 3°带与 6°带的投影参数相同，区别只在带号和中央经线计算：
 * - 6°带：zone = floor(lon / 6) + 1，中央经线 = zone * 6 - 3。
 * - 3°带：zone = floor((lon + 1.5) / 3)，中央经线 = zone * 3。
 *
 * proj4 的返回顺序是 `[Easting, Northing]`，而 App 展示和计算使用
 * `{ x: Northing, y: fullEasting }`，因此这里会显式重排并拼接带号。
 */
export function wgs84ToGaussKrugerByBand(
  lat: number,
  lon: number,
  band: GaussKrugerBand
): GaussKrugerProjection {
  const zone = getGaussKrugerZoneFromLon(lon, band);
  const centralMeridian = getCentralMeridian(zone, band);
  const [easting, northing] = proj4(createGaussKrugerProjString(centralMeridian), [lon, lat]);
  const fullY = zone * GAUSS_KRUGER_FULL_Y_FACTOR + easting;

  return {
    x: Number(northing.toFixed(3)),
    y: Number(fullY.toFixed(3)),
    zone,
    centralMeridian,
    easting: Number(easting.toFixed(3)),
    northing: Number(northing.toFixed(3)),
  };
}

/**
 * 指定分带的高斯-克吕格全值坐标反算为 WGS84/CGCS2000 经纬度。
 *
 * 输入 Y 必须是全值 Easting，函数会按百万位拆出带号：
 * `zone = floor(y / 1000000)`，`easting = y - zone * 1000000`。
 * 反算时必须知道坐标属于 3°带还是 6°带，因为相同的带号在两套分带下
 * 对应不同中央经线，例如 20 带在 6°带下是 117°，在 3°带下是 60°。
 */
export function gaussKrugerToWgs84ByBand(
  x: number,
  y: number,
  band: GaussKrugerBand
): { lat: number; lon: number; zone: number; centralMeridian: number; easting: number } {
  const zone = getGaussKrugerZoneFromFullY(y);
  const easting = getGaussKrugerEastingFromFullY(y);
  const centralMeridian = getCentralMeridian(zone, band);
  const [lon, lat] = proj4(createGaussKrugerProjString(centralMeridian), 'WGS84', [easting, x]);

  return {
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    zone,
    centralMeridian,
    easting: Number(easting.toFixed(3)),
  };
}

/**
 * 根据经度计算带号。
 *
 * 6°带是国家标准常见全值坐标写法；3°带常用于工程测量。这里保持公式
 * 显式分支，避免把 `round(lon / 3)` 和边界经线附近的行为混在一起。
 */
function getGaussKrugerZoneFromLon(lon: number, band: GaussKrugerBand): number {
  if (band === 6) return Math.floor(lon / 6) + 1;
  return Math.floor((lon + 1.5) / 3);
}

/**
 * 根据带号还原中央经线。
 *
 * 中央经线决定横轴墨卡托投影的展开位置；同一个经纬度如果中央经线不同，
 * X/Y 都会变化，因此工具箱会把这个中间量展示给用户核对。
 */
function getCentralMeridian(zone: number, band: GaussKrugerBand): number {
  return band === 6 ? zone * 6 - 3 : zone * 3;
}

/**
 * 创建 CGCS2000/GRS80 高斯-克吕格投影字符串。
 *
 * 这里使用 `x_0=500000`、`y_0=0` 的标准假东偏移/假北偏移。全值 Y 的
 * 带号前缀不写进 proj4，而是在正算后手动执行 `zone * 1000000 + easting`，
 * 这样 3°带、6°带可以共用同一个投影字符串生成逻辑。
 */
function createGaussKrugerProjString(centralMeridian: number): string {
  return `+proj=tmerc +lat_0=0 +lon_0=${centralMeridian} +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs`;
}

/**
 * 从全值 Y 中拆出带号。
 *
 * 本 App 采用常见 8 位全值 Y：前两位是带号，后六位是含 500km 假东偏移
 * 的 Easting，因此拆带号时使用 1,000,000 而不是 10,000,000。
 */
function getGaussKrugerZoneFromFullY(y: number): number {
  return Math.floor(y / GAUSS_KRUGER_FULL_Y_FACTOR);
}

/**
 * 从全值 Y 中拆出投影 Easting，供 proj4 反算使用。
 */
function getGaussKrugerEastingFromFullY(y: number): number {
  return y - getGaussKrugerZoneFromFullY(y) * GAUSS_KRUGER_FULL_Y_FACTOR;
}
