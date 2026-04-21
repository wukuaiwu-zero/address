import { useState, useEffect, useCallback } from 'react';

/**
 * 地理位置状态接口 (GeoState)
 * 记录 GPS 提供的多项位置数据和请求状态
 */
interface GeoState {
  latitude: number | null;    // 纬度 (WGS84)
  longitude: number | null;   // 经度 (WGS84)
  accuracy: number | null;    // 定位误差半径 (米)
  timestamp: number | null;   // 获取该定位信息的时间戳
  error: string | null;       // 错误信息描述
  locating: boolean;          // 是否正在等待首次定位或重新定位
  canRetry: boolean;          // 长时间未定位成功时允许用户手动重试
}

const LOCATION_RETRY_DELAY_MS = 10 * 60 * 1000;
const COARSE_LOCATION_MAX_AGE_MS = 30 * 1000;
const COARSE_LOCATION_TIMEOUT_MS = 8 * 1000;
const HIGH_ACCURACY_TIMEOUT_MS = 30 * 1000;

/**
 * 管理浏览器 Geolocation 生命周期的 Hook。
 *
 * 定位策略分为两层：
 * 1. 先用 `getCurrentPosition` 请求一个允许缓存的粗略位置，让页面尽快有坐标。
 * 2. 再用 `watchPosition` 持续监听高精度位置，用更新或更准确的数据覆盖粗略结果。
 *
 * 这样可以兼顾首次可用速度和最终精度，也避免在高精度 GPS 长时间无响应时
 * 页面一直处于空状态。
 */
export function useGeolocation() {
  const [state, setState] = useState<GeoState>({
    latitude: null,
    longitude: null,
    accuracy: null,
    timestamp: null,
    error: null,
    locating: false,
    canRetry: false,
  });
  const [watching, setWatching] = useState(false);
  const [attempt, setAttempt] = useState(0);

  /**
   * 启动或重新启动定位监听。
   *
   * `attempt` 作为 effect 依赖中的递增令牌，用于在已经处于 watching 状态时
   * 仍然能够触发一次新的定位流程，例如用户点击“重试定位”。
   */
  const startWatching = useCallback(() => {
    // 检查当前设备及浏览器环境是否支持地理定位 API
    if (!navigator.geolocation) {
      setState(s => ({ ...s, error: '设备不支持GPS', locating: false, canRetry: false }));
      return;
    }

    setState(s => ({ ...s, error: null, locating: s.timestamp === null, canRetry: false }));
    setWatching(true);
    setAttempt(v => v + 1);
  }, []);

  useEffect(() => {
    if (!watching) return;
    let active = true;

    /**
     * 应用定位结果。
     *
     * 浏览器可能先返回旧缓存，再返回新位置；也可能返回时间戳较旧但精度更高
     * 的结果。这里允许“更新的时间戳”或“更好的精度”覆盖现有状态，尽量保留
     * 对导航更有价值的位置。
     */
    const applyPosition = (pos: GeolocationPosition) => {
      if (!active) return;
      setState(s => {
        const shouldUpdate =
          s.timestamp === null ||
          pos.timestamp >= s.timestamp ||
          (s.accuracy !== null && pos.coords.accuracy < s.accuracy);

        if (!shouldUpdate) return s;

        return {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
          error: null,
          locating: false,
          canRetry: false,
        };
      });
    };

    const retryTimer = window.setTimeout(() => {
      setState(s => {
        if (s.timestamp !== null) return s;
        return {
          ...s,
          locating: false,
          canRetry: true,
          error: '长时间无法获取定位，请确认定位、网络或蓝牙辅助定位已开启',
        };
      });
    }, LOCATION_RETRY_DELAY_MS);

    // 先尽快请求一个粗略位置，基站/Wi-Fi/短缓存结果可先返回，避免一直空等高精度 GPS。
    navigator.geolocation.getCurrentPosition(
      applyPosition,
      (err) => {
        if (!active) return;
        const isPermissionDenied = err.code === err.PERMISSION_DENIED;
        setState(s => ({
          ...s,
          error: s.timestamp === null ? err.message : null,
          locating: s.timestamp === null && !isPermissionDenied && !s.canRetry,
          canRetry: isPermissionDenied ? false : s.canRetry,
        }));
      },
      {
        enableHighAccuracy: false,
        maximumAge: COARSE_LOCATION_MAX_AGE_MS,
        timeout: COARSE_LOCATION_TIMEOUT_MS,
      }
    );

    // 同时持续监听高精度位置；后续如果拿到更新或更准的位置，会覆盖粗略位置。
    const id = navigator.geolocation.watchPosition(
      applyPosition,
      (err) => {
        // 如果用户拒绝权限或获取失败，记录错误信息
        if (!active) return;
        const isPermissionDenied = err.code === err.PERMISSION_DENIED;
        setState(s => ({
          ...s,
          error: s.timestamp === null ? err.message : null,
          locating: s.timestamp === null && !isPermissionDenied && !s.canRetry,
          canRetry: isPermissionDenied ? false : s.canRetry,
        }));
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: HIGH_ACCURACY_TIMEOUT_MS }
    );

    // 组件卸载或取消监听时，清除资源
    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      navigator.geolocation.clearWatch(id);
    };
  }, [watching, attempt]);

  return { ...state, watching, startWatching };
}
