import type {
  DailyForecastItem,
  GeocodedCity,
  HourlyPoint,
  StationSummary,
  UnitSystem,
  WeatherConditionMeta,
  WeatherTelemetry,
} from '../types/weather';

export class CityNotFoundError extends Error {
  constructor(query: string) {
    super(
      `No weather station found for "${query.trim()}". Check spelling or add a country name.`,
    );
    this.name = 'CityNotFoundError';
  }
}

export class WeatherNetworkError extends Error {
  constructor(message = 'Unable to reach the weather telemetry service. Check your connection and try again.') {
    super(message);
    this.name = 'WeatherNetworkError';
  }
}

const WMO_CONDITIONS: Record<number, WeatherConditionMeta> = {
  0: { label: 'Clear Sky', category: 'clear' },
  1: { label: 'Mostly Clear', category: 'clear' },
  2: { label: 'Partly Cloudy', category: 'partly-cloudy' },
  3: { label: 'Overcast', category: 'overcast' },
  45: { label: 'Fog', category: 'fog' },
  48: { label: 'Depositing Rime Fog', category: 'fog' },
  51: { label: 'Light Drizzle', category: 'drizzle' },
  53: { label: 'Moderate Drizzle', category: 'drizzle' },
  55: { label: 'Dense Drizzle', category: 'drizzle' },
  56: { label: 'Light Freezing Drizzle', category: 'drizzle' },
  57: { label: 'Dense Freezing Drizzle', category: 'drizzle' },
  61: { label: 'Light Rain', category: 'rain' },
  63: { label: 'Moderate Rain', category: 'rain' },
  65: { label: 'Heavy Rain', category: 'rain' },
  66: { label: 'Light Freezing Rain', category: 'rain' },
  67: { label: 'Heavy Freezing Rain', category: 'rain' },
  71: { label: 'Light Snow', category: 'snow' },
  73: { label: 'Moderate Snow', category: 'snow' },
  75: { label: 'Heavy Snow', category: 'snow' },
  77: { label: 'Snow Grains', category: 'snow' },
  80: { label: 'Light Rain Showers', category: 'rain' },
  81: { label: 'Moderate Rain Showers', category: 'rain' },
  82: { label: 'Violent Rain Showers', category: 'rain' },
  85: { label: 'Light Snow Showers', category: 'snow' },
  86: { label: 'Heavy Snow Showers', category: 'snow' },
  95: { label: 'Thunderstorm', category: 'thunderstorm' },
  96: { label: 'Thunderstorm with Hail', category: 'thunderstorm' },
  99: { label: 'Severe Thunderstorm', category: 'thunderstorm' },
};

export function getWeatherMeta(code: number): WeatherConditionMeta {
  return WMO_CONDITIONS[code] ?? { label: 'Variable Conditions', category: 'partly-cloudy' };
}

export const DEFAULT_CITIES: GeocodedCity[] = [
  {
    id: '2643743',
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    countryCode: 'GB',
    latitude: 51.50853,
    longitude: -0.12574,
    timezone: 'Europe/London',
  },
  {
    id: '1850147',
    name: 'Tokyo',
    admin1: 'Tokyo',
    country: 'Japan',
    countryCode: 'JP',
    latitude: 35.6895,
    longitude: 139.69171,
    timezone: 'Asia/Tokyo',
  },
  {
    id: '5128581',
    name: 'New York',
    admin1: 'New York',
    country: 'United States',
    countryCode: 'US',
    latitude: 40.71427,
    longitude: -74.00597,
    timezone: 'America/New_York',
  },
  {
    id: '3413829',
    name: 'Reykjavik',
    admin1: 'Capital Region',
    country: 'Iceland',
    countryCode: 'IS',
    latitude: 64.13548,
    longitude: -21.89541,
    timezone: 'Atlantic/Reykjavik',
  },
  {
    id: '2147714',
    name: 'Sydney',
    admin1: 'New South Wales',
    country: 'Australia',
    countryCode: 'AU',
    latitude: -33.86785,
    longitude: 151.20732,
    timezone: 'Australia/Sydney',
  },
  {
    id: '2657896',
    name: 'Zurich',
    admin1: 'Zurich',
    country: 'Switzerland',
    countryCode: 'CH',
    latitude: 47.36667,
    longitude: 8.55,
    timezone: 'Europe/Zurich',
  },
];

interface RawGeocodingResult {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  country_code?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  population?: number;
}

export async function searchCities(
  query: string,
  count = 6,
  signal?: AbortSignal,
): Promise<GeocodedCity[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed,
  )}&count=${count}&language=en&format=json`;

  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new WeatherNetworkError('Unable to reach the geocoding service. Please check your connection.');
  }

  if (!response.ok) {
    throw new WeatherNetworkError(`Geocoding service responded with status ${response.status}.`);
  }

  const data = (await response.json()) as { results?: RawGeocodingResult[] };
  if (!data.results || data.results.length === 0) {
    return [];
  }

  return data.results.map((item) => ({
    id: String(item.id),
    name: item.name,
    admin1: item.admin1,
    country: item.country ?? item.country_code ?? 'Unknown',
    countryCode: item.country_code,
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone,
    population: item.population,
  }));
}

export async function resolveCityByName(query: string, signal?: AbortSignal): Promise<GeocodedCity> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new CityNotFoundError(query);
  }

  // Handle "City, Country" inputs gracefully by searching the city segment first if full string misses
  let results = await searchCities(trimmed, 6, signal);
  if (results.length === 0 && trimmed.includes(',')) {
    const [cityPart, regionPart] = trimmed.split(',').map((s) => s.trim().toLowerCase());
    if (cityPart.length >= 2) {
      const candidates = await searchCities(cityPart, 10, signal);
      if (regionPart) {
        const matched = candidates.find(
          (c) =>
            c.country.toLowerCase().includes(regionPart) ||
            (c.admin1?.toLowerCase().includes(regionPart) ?? false) ||
            (c.countryCode?.toLowerCase() === regionPart),
        );
        results = matched ? [matched] : candidates;
      } else {
        results = candidates;
      }
    }
  }

  if (results.length === 0) {
    throw new CityNotFoundError(trimmed);
  }

  return results[0];
}

export async function reverseGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<GeocodedCity> {
  const fallbackName = `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? 'N' : 'S'}, ${Math.abs(
    longitude,
  ).toFixed(2)}°${longitude >= 0 ? 'E' : 'W'}`;

  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      latitude,
    )}&longitude=${encodeURIComponent(longitude)}&localityLanguage=en`;
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error('reverse geocode failed');
    }
    const data = (await response.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
      countryCode?: string;
    };

    const name = data.city || data.locality || data.principalSubdivision || fallbackName;
    return {
      id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
      name,
      admin1: data.principalSubdivision && data.principalSubdivision !== name ? data.principalSubdivision : undefined,
      country: data.countryName || 'Current Coordinates',
      countryCode: data.countryCode,
      latitude,
      longitude,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      id: `geo-${latitude.toFixed(3)}-${longitude.toFixed(3)}`,
      name: fallbackName,
      country: 'Current Coordinates',
      latitude,
      longitude,
    };
  }
}

interface RawForecastResponse {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  timezone_abbreviation: string;
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    precipitation: number;
    weather_code: number;
    cloud_cover: number;
    pressure_msl: number;
    surface_pressure: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    wind_gusts_10m: number;
    dew_point_2m: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    relative_humidity_2m: number[];
    precipitation_probability: (number | null)[];
    precipitation: number[];
    weather_code: number[];
    wind_speed_10m: number[];
    uv_index: (number | null)[];
    is_day: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    sunrise: string[];
    sunset: string[];
    uv_index_max: (number | null)[];
    precipitation_sum: number[];
    precipitation_probability_max: (number | null)[];
    wind_speed_10m_max: number[];
    wind_gusts_10m_max: number[];
  };
}

export async function fetchWeatherTelemetry(
  city: GeocodedCity,
  signal?: AbortSignal,
): Promise<WeatherTelemetry> {
  const params = new URLSearchParams({
    latitude: city.latitude.toString(),
    longitude: city.longitude.toString(),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'weather_code',
      'cloud_cover',
      'pressure_msl',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'dew_point_2m',
    ].join(','),
    hourly: [
      'temperature_2m',
      'relative_humidity_2m',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'uv_index',
      'is_day',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'sunrise',
      'sunset',
      'uv_index_max',
      'precipitation_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_gusts_10m_max',
    ].join(','),
    timezone: 'auto',
    forecast_days: '5',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new WeatherNetworkError();
  }

  if (!response.ok) {
    throw new WeatherNetworkError(`Telemetry feed responded with status ${response.status}.`);
  }

  const data = (await response.json()) as RawForecastResponse;

  const currentHourKey = data.current.time.slice(0, 13); // "YYYY-MM-DDTHH"
  const matchedHourIdx = data.hourly.time.findIndex((t) => t.startsWith(currentHourKey));
  const currentUv =
    matchedHourIdx >= 0 && data.hourly.uv_index[matchedHourIdx] != null
      ? (data.hourly.uv_index[matchedHourIdx] as number)
      : 0;

  const hourly: HourlyPoint[] = data.hourly.time.map((time, idx) => ({
    time,
    dateKey: time.slice(0, 10),
    temperatureC: data.hourly.temperature_2m[idx] ?? 0,
    humidity: data.hourly.relative_humidity_2m[idx] ?? 0,
    precipProbability: data.hourly.precipitation_probability[idx] ?? 0,
    precipitationMm: data.hourly.precipitation[idx] ?? 0,
    weatherCode: data.hourly.weather_code[idx] ?? 0,
    windSpeedKmh: data.hourly.wind_speed_10m[idx] ?? 0,
    uvIndex: data.hourly.uv_index[idx] ?? 0,
    isDay: (data.hourly.is_day[idx] ?? 1) === 1,
  }));

  const daily: DailyForecastItem[] = data.daily.time.map((date, idx) => ({
    date,
    weatherCode: data.daily.weather_code[idx] ?? 0,
    tempMaxC: data.daily.temperature_2m_max[idx] ?? 0,
    tempMinC: data.daily.temperature_2m_min[idx] ?? 0,
    sunrise: data.daily.sunrise[idx] ?? `${date}T06:00`,
    sunset: data.daily.sunset[idx] ?? `${date}T18:00`,
    uvIndexMax: data.daily.uv_index_max[idx] ?? 0,
    precipSumMm: data.daily.precipitation_sum[idx] ?? 0,
    precipProbabilityMax: data.daily.precipitation_probability_max[idx] ?? 0,
    windSpeedMaxKmh: data.daily.wind_speed_10m_max[idx] ?? 0,
    windGustsMaxKmh: data.daily.wind_gusts_10m_max[idx] ?? 0,
  }));

  return {
    city,
    timezone: data.timezone,
    timezoneAbbreviation: data.timezone_abbreviation,
    elevationMeters: data.elevation,
    fetchedAtIso: new Date().toISOString(),
    current: {
      time: data.current.time,
      temperatureC: data.current.temperature_2m,
      apparentTemperatureC: data.current.apparent_temperature,
      relativeHumidity: data.current.relative_humidity_2m,
      isDay: data.current.is_day === 1,
      precipitationMm: data.current.precipitation,
      weatherCode: data.current.weather_code,
      cloudCover: data.current.cloud_cover,
      pressureMslHpa: data.current.pressure_msl,
      surfacePressureHpa: data.current.surface_pressure,
      windSpeedKmh: data.current.wind_speed_10m,
      windDirectionDeg: data.current.wind_direction_10m,
      windGustsKmh: data.current.wind_gusts_10m,
      dewPointC: data.current.dew_point_2m,
      uvIndex: currentUv,
    },
    hourly,
    daily,
  };
}

export async function fetchStationSummaries(
  cities: GeocodedCity[],
  signal?: AbortSignal,
): Promise<StationSummary[]> {
  if (cities.length === 0) return [];

  const latitudes = cities.map((c) => c.latitude.toFixed(4)).join(',');
  const longitudes = cities.map((c) => c.longitude.toFixed(4)).join(',');

  const params = new URLSearchParams({
    latitude: latitudes,
    longitude: longitudes,
    current: 'temperature_2m,relative_humidity_2m,is_day,weather_code,pressure_msl,wind_speed_10m',
    timezone: 'auto',
  });

  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    signal,
  });

  if (!response.ok) {
    throw new WeatherNetworkError('Unable to update station summaries.');
  }

  const raw = (await response.json()) as
    | {
        timezone_abbreviation: string;
        current: {
          time: string;
          temperature_2m: number;
          relative_humidity_2m: number;
          is_day: number;
          weather_code: number;
          pressure_msl: number;
          wind_speed_10m: number;
        };
      }
    | Array<{
        timezone_abbreviation: string;
        current: {
          time: string;
          temperature_2m: number;
          relative_humidity_2m: number;
          is_day: number;
          weather_code: number;
          pressure_msl: number;
          wind_speed_10m: number;
        };
      }>;

  const list = Array.isArray(raw) ? raw : [raw];
  return cities.slice(0, list.length).map((city, idx) => {
    const entry = list[idx];
    return {
      city,
      temperatureC: entry.current.temperature_2m,
      weatherCode: entry.current.weather_code,
      isDay: entry.current.is_day === 1,
      humidity: entry.current.relative_humidity_2m,
      windSpeedKmh: entry.current.wind_speed_10m,
      pressureMslHpa: entry.current.pressure_msl,
      localTime: entry.current.time,
      timezoneAbbreviation: entry.timezone_abbreviation,
    };
  });
}

// Conversion helpers
export function convertTemp(tempC: number, unit: UnitSystem): number {
  return unit === 'imperial' ? (tempC * 9) / 5 + 32 : tempC;
}

export function formatTemp(tempC: number, unit: UnitSystem, decimals = 0): string {
  const val = convertTemp(tempC, unit);
  return val.toFixed(decimals);
}

export function tempUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? '°F' : '°C';
}

export function convertWind(kmh: number, unit: UnitSystem): number {
  return unit === 'imperial' ? kmh * 0.621371 : kmh;
}

export function windUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? 'mph' : 'km/h';
}

export function convertPressure(hpa: number, unit: UnitSystem): number {
  return unit === 'imperial' ? hpa * 0.02952998 : hpa;
}

export function pressureUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? 'inHg' : 'hPa';
}

export function formatPrecip(mm: number, unit: UnitSystem): string {
  if (unit === 'imperial') {
    const inches = mm * 0.0393701;
    return `${inches.toFixed(2)} in`;
  }
  return `${mm.toFixed(1)} mm`;
}

export function windDirectionToCardinal(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const normalized = ((deg % 360) + 360) % 360;
  return dirs[Math.round(normalized / 22.5) % 16];
}

export function describeHumidity(humidity: number): string {
  if (humidity < 30) return 'Dry';
  if (humidity < 60) return 'Comfortable';
  if (humidity < 75) return 'Moderate';
  return 'Humid';
}

export function describePressure(hpa: number): string {
  if (hpa < 1000) return 'Low system';
  if (hpa < 1010) return 'Slightly low';
  if (hpa <= 1020) return 'Standard';
  if (hpa <= 1030) return 'High system';
  return 'Very high';
}

export function describeUv(uv: number): string {
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very High';
  return 'Extreme';
}

export function formatCoords(lat: number, lon: number): string {
  const latStr = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr}, ${lonStr}`;
}

export function formatLocalTime(isoLocal: string): string {
  // isoLocal looks like "2026-12-24T15:30"
  const timePart = isoLocal.split('T')[1];
  if (!timePart) return '--:--';
  const [hStr, mStr] = timePart.split(':');
  const h = Number(hStr);
  const m = mStr ?? '00';
  if (Number.isNaN(h)) return timePart.slice(0, 5);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export function formatHourShort(isoLocal: string): string {
  const timePart = isoLocal.split('T')[1];
  if (!timePart) return '';
  const h = Number(timePart.split(':')[0]);
  if (Number.isNaN(h)) return '';
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

export function formatDayLabel(dateStr: string, index: number): { shortDay: string; dateLabel: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d));
  const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const monthDay = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return {
    shortDay: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : weekday,
    dateLabel: monthDay,
  };
}

export function computeDaylightProgress(currentLocal: string, sunriseLocal: string, sunsetLocal: string): number {
  const toMinutes = (iso: string): number => {
    const [, t] = iso.split('T');
    if (!t) return 0;
    const [hh, mm] = t.split(':').map(Number);
    return (hh || 0) * 60 + (mm || 0);
  };
  const cur = toMinutes(currentLocal);
  const rise = toMinutes(sunriseLocal);
  const set = toMinutes(sunsetLocal);
  if (set <= rise) return 0.5;
  return Math.max(0, Math.min(1, (cur - rise) / (set - rise)));
}
