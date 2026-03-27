import { useState, useEffect, useCallback } from 'react';

export function useDeviceOrientation() {
  const [heading, setHeading] = useState<number>(0);
  const [permissionGranted, setPermissionGranted] = useState(false);

  const requestPermission = useCallback(async () => {
    // iOS 13+ 引入了隐私机制，要求显式请求并获取用户授权才能使用设备陀螺仪传感器
    if (
      typeof (DeviceOrientationEvent as any).requestPermission === 'function'
    ) {
      try {
        const result = await (DeviceOrientationEvent as any).requestPermission();
        if (result === 'granted') {
          setPermissionGranted(true);
        }
      } catch {
        // 用户拒绝了授权许可
      }
    } else {
      setPermissionGranted(true);
    }
  }, []);

  useEffect(() => {
    // 对于非 iOS 平台（如 Android），通常无需显式授权，直接默认开启使用权限
    if (typeof (DeviceOrientationEvent as any).requestPermission !== 'function') {
      setPermissionGranted(true);
    }
  }, []);

  useEffect(() => {
    if (!permissionGranted) return;

    // 优先采用绝对定位事件 (deviceorientationabsolute)，它直接基于地球磁场北极作为参考
    let useAbsolute = false;

    const handleAbsolute = (e: DeviceOrientationEvent) => {
      if (e.alpha != null) {
        useAbsolute = true;
        // 对于 iOS 的 Safari/Webkit 浏览器内核，它提供了特殊的 webkitCompassHeading 属性代表真实的磁北极偏移
        const h = (e as any).webkitCompassHeading ?? (360 - e.alpha);
        setHeading(h);
      }
    };

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (useAbsolute) return;
      if (e.alpha != null) {
        const h = (e as any).webkitCompassHeading ?? (360 - e.alpha);
        setHeading(h);
      }
    };

    window.addEventListener('deviceorientationabsolute', handleAbsolute as any);
    window.addEventListener('deviceorientation', handleOrientation);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleAbsolute as any);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [permissionGranted]);

  return { heading, permissionGranted, requestPermission };
}
