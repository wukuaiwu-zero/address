import { useState, useEffect, useCallback } from 'react';

export function useDeviceOrientation() {
  const [heading, setHeading] = useState<number>(0);
  const [permissionGranted, setPermissionGranted] = useState(false);

  const requestPermission = useCallback(async () => {
    // iOS 13+ requires explicit permission
    if (
      typeof (DeviceOrientationEvent as any).requestPermission === 'function'
    ) {
      try {
        const result = await (DeviceOrientationEvent as any).requestPermission();
        if (result === 'granted') {
          setPermissionGranted(true);
        }
      } catch {
        // denied
      }
    } else {
      setPermissionGranted(true);
    }
  }, []);

  useEffect(() => {
    // Try auto-grant for non-iOS
    if (typeof (DeviceOrientationEvent as any).requestPermission !== 'function') {
      setPermissionGranted(true);
    }
  }, []);

  useEffect(() => {
    if (!permissionGranted) return;

    // Prefer absolute orientation
    let useAbsolute = false;

    const handleAbsolute = (e: DeviceOrientationEvent) => {
      if (e.alpha != null) {
        useAbsolute = true;
        // webkitCompassHeading for iOS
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
