export type UnitSystem = 'metric' | 'imperial';

export type WeatherCategory =
  | 'clear'
  | 'partly-cloudy'
  | 'overcast'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunderstorm';

export interface GeocodedCity {
  id: string;
  name: string;
  admin1?: string;
  country: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  population?: number;
}

export interface CurrentWeather {
  time: string;
  temperatureC: number;
  apparentTemperatureC: number;
  relativeHumidity: number;
  isDay: boolean;
  precipitationMm: number;
  weatherCode: number;
  cloudCover: number;
  pressureMslHpa: number;
  surfacePressureHpa: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windGustsKmh: number;
  dewPointC: number;
  uvIndex: number;
}

export interface HourlyPoint {
  time: string; // Local ISO e.g. "2026-12-24T14:00"
  dateKey: string; // "2026-12-24"
  temperatureC: number;
  humidity: number;
  precipProbability: number;
  precipitationMm: number;
  weatherCode: number;
  windSpeedKmh: number;
  uvIndex: number;
  isDay: boolean;
}

export interface DailyForecastItem {
  date: string; // "2026-12-24"
  weatherCode: number;
  tempMaxC: number;
  tempMinC: number;
  sunrise: string;
  sunset: string;
  uvIndexMax: number;
  precipSumMm: number;
  precipProbabilityMax: number;
  windSpeedMaxKmh: number;
  windGustsMaxKmh: number;
}

export interface WeatherTelemetry {
  city: GeocodedCity;
  timezone: string;
  timezoneAbbreviation: string;
  elevationMeters: number;
  fetchedAtIso: string;
  current: CurrentWeather;
  hourly: HourlyPoint[];
  daily: DailyForecastItem[];
}

export interface StationSummary {
  city: GeocodedCity;
  temperatureC: number;
  weatherCode: number;
  isDay: boolean;
  humidity: number;
  windSpeedKmh: number;
  pressureMslHpa: number;
  localTime: string;
  timezoneAbbreviation: string;
}

export interface WeatherConditionMeta {
  label: string;
  category: WeatherCategory;
}
