import { useState, useEffect, useCallback } from 'react';

interface GeoState {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  timestamp: number | null;
  error: string | null;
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
    if (!navigator.geolocation) {
      setState(s => ({ ...s, error: '设备不支持GPS' }));
      return;
    }

    setWatching(true);
  }, []);

  useEffect(() => {
    if (!watching) return;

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
        setState(s => ({ ...s, error: err.message }));
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(id);
  }, [watching]);

  return { ...state, watching, startWatching };
}
