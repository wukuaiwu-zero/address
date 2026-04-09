// 计算两个 WGS84 经纬度坐标点之间的地表距离 (单位：米)
// 依据 Haversine 公式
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

// 计算从 point1 到 point2 的方位角 (单位：度，0=正北，顺时针方向)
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

// 计算平面直角坐标系下两点之间的欧几里得距离 (单位：米)
// 支持高斯-克吕格全值坐标 (例如：Y 轴携带带号前缀)
export function cartesianDistance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

// 计算平面直角坐标系下两点间的方位角 (单位：度，0=正北/+X轴，顺时针方向)
// 在高斯-克吕格模型中，X 代表北向 (Northing)，Y 代表东向 (Easting)
// 因此 dx 是南北间距，dy 是东西间距
// Math.atan2(dy, dx) 返回相对于正北轴按顺时针旋转的角度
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

export function getCardinalDirection(degrees: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(degrees / 45) % 8;
  return dirs[index];
}

/**
 * 校验是否为高斯-克吕格全值坐标
 * X: 7位整数 (1,000,000 - 9,999,999) - 代表距离赤道的距离
 * Y: 8位整数 (10,000,000 - 99,999,999) - 前 2 位为带号，后 6 位为偏移后的数值
 */
export function isFullValueCoordinate(x: number, y: number): boolean {
  const isXValid = x >= 1000000 && x <= 9999999;
  const isYValid = y >= 10000000 && y <= 99999999;
  return isXValid && isYValid;
}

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
    return 'XY模式仅支持高斯-克吕格全值坐标：X 需为 7 位，Y 需为 8 位（含带号）';
  }

  return null;
}

import proj4 from 'proj4';

/**
 * 将 WGS84 (CGCS2000) 经纬度转换为高斯-克吕格 3度带全值坐标
 * X 为北向 (Northing)，Y 为东向 (Easting, 8位，包含带号)
 */
export function wgs84ToGaussKruger(lat: number, lon: number): { x: number; y: number } {
  // 计算 3 度带的带号
  const zone = Math.round(lon / 3);
  // 计算中央经线
  const centralMeridian = zone * 3;
  // 定义 proj4 投影字符串 (CGCS2000 / Gauss-Kruger 3° 带)
  const projString = `+proj=tmerc +lat_0=0 +lon_0=${centralMeridian} +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs`;
  
  // proj4(projString, [lon, lat]) 返回 [Easting, Northing]
  const [easting, northing] = proj4(projString, [lon, lat]);
  
  // 组装全值坐标（Y 加上带号，保持 8 位）
  const fullY = zone * 1000000 + easting;
  const fullX = northing;
  
  return {
    x: Number(fullX.toFixed(3)),
    y: Number(fullY.toFixed(3))
  };
}

/**
 * 将高斯-克吕格 3度带全值坐标 反算为 WGS84 经纬度
 * x 是北向 (Northing)，y 是东向 (Easting, 8位，包含带号)
 */
export function gaussKrugerToWgs84(x: number, y: number): { lat: number; lon: number } {
  // 从 Y 中提取带号 (前2位) 和实际的投影坐标 Easting
  const zoneStr = Math.floor(y / 1000000).toString();
  const zone = parseInt(zoneStr, 10);
  const easting = y % 1000000;
  
  // 计算中央经线
  const centralMeridian = zone * 3;
  // 定义 proj4 投影字符串
  const projString = `+proj=tmerc +lat_0=0 +lon_0=${centralMeridian} +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs`;
  
  // proj4 反算
  // 注意 proj4 接收的参数格式是 [Easting, Northing]
  // 并且 proj4 需要 WGS84 作为目标系统
  const [lon, lat] = proj4(projString, 'WGS84', [easting, x]);
  
  return {
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6))
  };
}
