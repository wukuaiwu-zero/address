import { describe, expect, it } from 'vitest';
import {
  bearing,
  cartesianBearing,
  cartesianDistance,
  decimalToDms,
  dmsToDecimal,
  formatDms,
  gaussKrugerToWgs84,
  gaussKrugerToWgs84ByBand,
  haversineDistance,
  isFullValueCoordinate,
  parseDmsText,
  validateCoordinatePair,
  validateDmsParts,
  wgs84ToGaussKruger,
  wgs84ToGaussKrugerByBand,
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
    expect(isFullValueCoordinate(4456789, 20449324.8)).toBe(true);
    expect(isFullValueCoordinate(4456789, 39449324.8)).toBe(false);
    expect(isFullValueCoordinate(345678, 9543210)).toBe(false);
  });

  it('validates coordinate pair by mode', () => {
    expect(validateCoordinatePair('wgs84', 30, 120)).toBeNull();
    expect(validateCoordinatePair('wgs84', 100, 120)).toContain('纬度');
    expect(validateCoordinatePair('wgs84', 30, 200)).toContain('经度');
    expect(validateCoordinatePair('cartesian', 4456789, 20449324.8)).toBeNull();
    expect(validateCoordinatePair('cartesian', 4456789, 39449324.8)).toContain('6度带');
    expect(validateCoordinatePair('cartesian', 123, 456)).toContain('高斯-克吕格');
  });

  it('converts decimal degrees to normalized DMS', () => {
    expect(decimalToDms(31.2)).toEqual({ deg: 31, min: 12, sec: 0 });
    expect(formatDms(-0.1)).toBe('-0°6\'0.00"');
  });

  it('validates and converts DMS coordinates', () => {
    expect(validateDmsParts('lat', { deg: 31, min: 12, sec: 0 })).toBeNull();
    expect(dmsToDecimal({ deg: 31, min: 12, sec: 0 })).toBeCloseTo(31.2);
    expect(parseDmsText('38°2′10.540"N')).toBeCloseTo(38.036261, 6);
    expect(parseDmsText('114°47′0.380"E')).toBeCloseTo(114.783439, 6);
    expect(validateDmsParts('lon', { deg: 121, min: 60, sec: 0 })).toContain('分');
    expect(validateDmsParts('lat', { deg: 91, min: 0, sec: 0 })).toContain('纬度');
  });

  it('uses 6-degree Gauss-Kruger zones for forward and reverse projection', () => {
    const projected = wgs84ToGaussKruger(39.9042, 116.4074);
    expect(Math.floor(projected.y / 1000000)).toBe(20);
    expect(projected.x).toBeCloseTo(4419060.118, 2);
    expect(projected.y).toBeCloseTo(20449324.791, 2);

    const restored = gaussKrugerToWgs84(projected.x, projected.y);
    expect(restored.lat).toBeCloseTo(39.9042, 5);
    expect(restored.lon).toBeCloseTo(116.4074, 5);
  });

  it('converts WGS84 coordinates through 3-degree and 6-degree Gauss-Kruger bands', () => {
    const gk6 = wgs84ToGaussKrugerByBand(38.036261, 114.783439, 6);
    expect(gk6.zone).toBe(20);
    expect(gk6.centralMeridian).toBe(117);
    expect(gk6.x).toBeCloseTo(4213842.886, 2);
    expect(gk6.y).toBeCloseTo(20305398.093, 2);

    const gk3 = wgs84ToGaussKrugerByBand(38.036261, 114.783439, 3);
    expect(gk3.zone).toBe(38);
    expect(gk3.centralMeridian).toBe(114);
    expect(gk3.y).toBeGreaterThan(38000000);

    const restored6 = gaussKrugerToWgs84ByBand(gk6.x, gk6.y, 6);
    expect(restored6.lat).toBeCloseTo(38.036261, 5);
    expect(restored6.lon).toBeCloseTo(114.783439, 5);

    const restored3 = gaussKrugerToWgs84ByBand(gk3.x, gk3.y, 3);
    expect(restored3.lat).toBeCloseTo(38.036261, 5);
    expect(restored3.lon).toBeCloseTo(114.783439, 5);
  });
});
