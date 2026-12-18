export interface Coords {
  lat: number;
  lon: number;
}

export const FALLBACK_COORDS: Coords = { lat: 34.817, lon: 113.53 };

/** 只在设置中明确选择所在地天气时询问，不把设备坐标写入存档。 */
export async function requestWeatherLocation(): Promise<boolean> {
  try {
    const location = await import('expo-location');
    return (await location.requestForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function deviceCoords(): Promise<Coords | null> {
  try {
    const location = await import('expo-location');
    if (!(await location.getForegroundPermissionsAsync()).granted) return null;
    const pos = await location.getLastKnownPositionAsync({ maxAge: 20 * 60_000 }) ??
      await location.getCurrentPositionAsync({ accuracy: location.Accuracy.Low });
    return {
      lat: Math.round(pos.coords.latitude * 100) / 100,
      lon: Math.round(pos.coords.longitude * 100) / 100,
    };
  } catch {
    return null;
  }
}
