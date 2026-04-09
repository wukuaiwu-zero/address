import { describe, expect, it } from 'vitest';
import {
  bearing,
  cartesianBearing,
  cartesianDistance,
  haversineDistance,
  isFullValueCoordinate,
  validateCoordinatePair,
} from '@/lib/geo';

describe('geo helpers', () => {
  it('calculates haversine distance close to known value', () => {
    const meters = haversineDistance(39.9042, 116.4074, 31.2304, 121.4737);
    expect(meters).toBeGreaterThan(1060000);
    expect(meters).toBeLessThan(1080000);
  });

  it('calculates cardinal bearings in cartesian mode', () => {
    expect(cartesianBearing(0, 0, 10, 0)).toBe(0);
    expect(cartesianBearing(0, 0, 0, 10)).toBe(90);
    expect(cartesianBearing(0, 0, -10, 0)).toBe(180);
    expect(cartesianBearing(0, 0, 0, -10)).toBe(270);
  });

  it('calculates cartesian distance', () => {
    expect(cartesianDistance(0, 0, 3, 4)).toBe(5);
  });

  it('calculates geographic bearing in valid range', () => {
    const deg = bearing(39.9, 116.4, 31.2, 121.4);
    expect(deg).toBeGreaterThanOrEqual(0);
    expect(deg).toBeLessThan(360);
  });

  it('validates full-value gauss-kruger coordinates', () => {
    expect(isFullValueCoordinate(4456789, 39543210)).toBe(true);
    expect(isFullValueCoordinate(345678, 9543210)).toBe(false);
  });

  it('validates coordinate pair by mode', () => {
    expect(validateCoordinatePair('wgs84', 30, 120)).toBeNull();
    expect(validateCoordinatePair('wgs84', 100, 120)).toContain('纬度');
    expect(validateCoordinatePair('wgs84', 30, 200)).toContain('经度');
    expect(validateCoordinatePair('cartesian', 4456789, 39543210)).toBeNull();
    expect(validateCoordinatePair('cartesian', 123, 456)).toContain('高斯-克吕格');
  });
});
