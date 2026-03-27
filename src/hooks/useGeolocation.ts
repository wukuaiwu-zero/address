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
}

export function useGeolocation() {
  const [state, setState] = useState<GeoState>({
    latitude: null,
    longitude: null,
    accuracy: null,
    timestamp: null,
    error: null,
  });
  const [watching, setWatching] = useState(false);

  const startWatching = useCallback(() => {
    // 检查当前设备及浏览器环境是否支持地理定位 API
    if (!navigator.geolocation) {
      setState(s => ({ ...s, error: '设备不支持GPS' }));
      return;
    }

    setWatching(true);
  }, []);

  useEffect(() => {
    if (!watching) return;

    // 开始持续监听物理 GPS 位置更新，要求高精度定位
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setState({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
          error: null,
        });
      },
      (err) => {
        // 如果用户拒绝权限或获取失败，记录错误信息
        setState(s => ({ ...s, error: err.message }));
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );

    // 组件卸载或取消监听时，清除资源
    return () => navigator.geolocation.clearWatch(id);
  }, [watching]);

  return { ...state, watching, startWatching };
}
