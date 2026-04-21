import { useState, useEffect, useCallback, useRef } from 'react';

const normalizeDegrees = (value: number) => ((value % 360) + 360) % 360;

/**
 * 计算两个角度之间的最短旋转距离，返回范围为 [-180, 180)。
 *
 * 罗盘角度在 0/360 度处会回绕，如果直接相减会导致指针从 359 度跳到
 * 1 度时反向旋转一整圈。该函数用于保持动画走最短路径。
 */
const shortestDelta = (from: number, to: number) => {
  return ((to - from + 540) % 360) - 180;
};

/**
 * 读取并平滑设备朝向的 Hook。
 *
 * iOS 需要用户手势触发权限申请；Android/多数桌面浏览器通常没有显式
 * `requestPermission` API。Hook 内部同时监听 absolute 和普通 orientation
 * 事件，并优先使用绝对朝向，以便表盘尽量贴近真实北向。
 */
export function useDeviceOrientation() {
  const [heading, setHeading] = useState<number>(0);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const displayedHeadingRef = useRef<number | null>(null);
  const targetHeadingRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  /**
   * 停止正在进行的平滑动画。
   *
   * 组件卸载或权限状态变化时必须取消 RAF，避免卸载后继续 setState。
   */
  const stopAnimation = useCallback(() => {
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  /**
   * 将当前展示角度逐帧追向目标角度。
   *
   * 速度会随角度差变大而加快，差值很小时直接吸附到目标值，避免由于传感器
   * 抖动导致 UI 永远处在细微动画中。
   */
  const animateHeading = useCallback(() => {
    const currentHeading = displayedHeadingRef.current;
    const targetHeading = targetHeadingRef.current;

    if (currentHeading === null || targetHeading === null) {
      animationFrameRef.current = null;
      return;
    }

    const delta = targetHeading - currentHeading;
    if (Math.abs(delta) < 0.05) {
      displayedHeadingRef.current = targetHeading;
      setHeading(targetHeading);
      animationFrameRef.current = null;
      return;
    }

    const speed = Math.min(0.45, Math.max(0.16, Math.abs(delta) / 80));
    const nextHeading = currentHeading + delta * speed;
    displayedHeadingRef.current = nextHeading;
    setHeading(nextHeading);

    animationFrameRef.current = window.requestAnimationFrame(animateHeading);
  }, []);

  /**
   * 提交一帧原始传感器角度。
   *
   * 目标角度不直接归一化为 0-360 后覆盖，而是累加最短差值，保证跨越
   * 0/360 度边界时动画连续。
   */
  const commitHeading = useCallback((rawHeading: number) => {
    const normalizedHeading = normalizeDegrees(rawHeading);

    if (targetHeadingRef.current === null || displayedHeadingRef.current === null) {
      targetHeadingRef.current = normalizedHeading;
      displayedHeadingRef.current = normalizedHeading;
      setHeading(normalizedHeading);
      return;
    }

    const targetDelta = shortestDelta(normalizeDegrees(targetHeadingRef.current), normalizedHeading);
    targetHeadingRef.current += targetDelta;

    if (animationFrameRef.current === null) {
      animationFrameRef.current = window.requestAnimationFrame(animateHeading);
    }
  }, [animateHeading]);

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

    /**
     * 处理绝对方向事件。
     *
     * WebKit 暴露的 `webkitCompassHeading` 已经是罗盘 heading；其他实现中的
     * alpha 是设备绕 Z 轴旋转角，按浏览器坐标系需要转换为 `360 - alpha`。
     */
    const handleAbsolute = (e: DeviceOrientationEvent) => {
      if (e.alpha != null) {
        useAbsolute = true;
        // 对于 iOS 的 Safari/Webkit 浏览器内核，它提供了特殊的 webkitCompassHeading 属性代表真实的磁北极偏移
        const h = (e as any).webkitCompassHeading ?? (360 - e.alpha);
        commitHeading(h);
      }
    };

    /**
     * 处理普通方向事件。
     *
     * 一旦收到 absolute 事件，就忽略普通事件，避免两个事件源交替写入造成
     * 指针抖动。
     */
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (useAbsolute) return;
      if (e.alpha != null) {
        const h = (e as any).webkitCompassHeading ?? (360 - e.alpha);
        commitHeading(h);
      }
    };

    window.addEventListener('deviceorientationabsolute', handleAbsolute as any);
    window.addEventListener('deviceorientation', handleOrientation);

    return () => {
      stopAnimation();
      window.removeEventListener('deviceorientationabsolute', handleAbsolute as any);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [commitHeading, permissionGranted, stopAnimation]);

  return { heading, permissionGranted, requestPermission };
}
