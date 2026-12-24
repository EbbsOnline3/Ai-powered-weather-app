import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Loader2,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { PressureGauge, SolarArc, WindCompass } from './components/AtmosphereGauges';
import { ForecastChart, type ChartMetric } from './components/ForecastChart';
import { SearchBar } from './components/SearchBar';
import { WeatherIcon } from './components/WeatherIcon';
import type {
  GeocodedCity,
  StationSummary,
  UnitSystem,
  WeatherTelemetry,
} from './types/weather';
import {
  CityNotFoundError,
  DEFAULT_CITIES,
  computeDaylightProgress,
  convertPressure,
  convertTemp,
  convertWind,
  describeHumidity,
  describePressure,
  describeUv,
  fetchStationSummaries,
  fetchWeatherTelemetry,
  formatCoords,
  formatDayLabel,
  formatLocalTime,
  formatPrecip,
  formatTemp,
  getWeatherMeta,
  pressureUnitLabel,
  resolveCityByName,
  reverseGeocode,
  tempUnitLabel,
  windDirectionToCardinal,
  windUnitLabel,
} from './utils/weatherApi';

const STORAGE_UNIT_KEY = 'isobar_unit_system';
const STORAGE_THEME_KEY = 'isobar_theme';
const STORAGE_SAVED_KEY = 'isobar_saved_cities';

function readStoredUnit(): UnitSystem {
  try {
    const val = window.localStorage.getItem(STORAGE_UNIT_KEY);
    return val === 'imperial' ? 'imperial' : 'metric';
  } catch {
    return 'metric';
  }
}

function readStoredDark(): boolean {
  try {
    const val = window.localStorage.getItem(STORAGE_THEME_KEY);
    if (val === 'dark') return true;
    if (val === 'light') return false;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function readStoredCities(): GeocodedCity[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_SAVED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GeocodedCity[];
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.name) {
        return parsed.slice(0, 8);
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CITIES.slice(0, 5);
}

export default function App() {
  const [unit, setUnit] = useState<UnitSystem>(readStoredUnit);
  const [isDark, setIsDark] = useState<boolean>(readStoredDark);
  const [savedCities, setSavedCities] = useState<GeocodedCity[]>(readStoredCities);

  const [telemetry, setTelemetry] = useState<WeatherTelemetry | null>(null);
  const [stationSummaries, setStationSummaries] = useState<StationSummary[]>([]);
  const [isLoadingSummaries, setIsLoadingSummaries] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    kind: 'not-found' | 'network' | 'location';
    message: string;
    query?: string;
  } | null>(null);

  const [chartMetric, setChartMetric] = useState<ChartMetric>('temperature');
  const [selectedForecastDate, setSelectedForecastDate] = useState<string | null>(null);

  const weatherAbortRef = useRef<AbortController | null>(null);
  const summariesAbortRef = useRef<AbortController | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  // Persist unit choice
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_UNIT_KEY, unit);
    } catch {
      // ignore
    }
  }, [unit]);

  // Persist saved cities
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedCities));
    } catch {
      // ignore
    }
  }, [savedCities]);

  const loadCityTelemetry = useCallback(
    async (city: GeocodedCity, opts?: { isManualRefresh?: boolean }) => {
      weatherAbortRef.current?.abort();
      const controller = new AbortController();
      weatherAbortRef.current = controller;

      if (opts?.isManualRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setErrorBanner(null);

      try {
        const data = await fetchWeatherTelemetry(city, controller.signal);
        setTelemetry(data);
        setSelectedForecastDate(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorBanner({
          kind: 'network',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to retrieve live weather telemetry. Please try again.',
        });
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [],
  );

  const loadSummaries = useCallback(async (cities: GeocodedCity[]) => {
    if (cities.length === 0) {
      setStationSummaries([]);
      return;
    }
    summariesAbortRef.current?.abort();
    const controller = new AbortController();
    summariesAbortRef.current = controller;

    setIsLoadingSummaries(true);
    try {
      const results = await fetchStationSummaries(cities, controller.signal);
      setStationSummaries(results);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Keep previous summaries quietly on background refresh failure
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingSummaries(false);
      }
    }
  }, []);

  // Initial load for default/first saved station
  useEffect(() => {
    const initialCity = savedCities[0] ?? DEFAULT_CITIES[0];
    void loadCityTelemetry(initialCity);
    return () => {
      weatherAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep station comparison table synced
  useEffect(() => {
    void loadSummaries(savedCities);
    return () => {
      summariesAbortRef.current?.abort();
    };
  }, [savedCities, loadSummaries]);

  async function handleSearchQuery(query: string) {
    weatherAbortRef.current?.abort();
    const controller = new AbortController();
    weatherAbortRef.current = controller;

    setIsLoading(true);
    setErrorBanner(null);

    try {
      const resolved = await resolveCityByName(query, controller.signal);
      const data = await fetchWeatherTelemetry(resolved, controller.signal);
      setTelemetry(data);
      setSelectedForecastDate(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof CityNotFoundError) {
        setErrorBanner({
          kind: 'not-found',
          message: err.message,
          query,
        });
      } else {
        setErrorBanner({
          kind: 'network',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to retrieve weather telemetry right now.',
        });
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }

  function handleSelectCity(city: GeocodedCity) {
    void loadCityTelemetry(city);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleRefresh() {
    const targetCity = telemetry?.city ?? savedCities[0] ?? DEFAULT_CITIES[0];
    void loadCityTelemetry(targetCity, { isManualRefresh: true });
    void loadSummaries(savedCities);
  }

  function handleRequestLocation() {
    if (!navigator.geolocation) {
      setErrorBanner({
        kind: 'location',
        message: 'Geolocation is not supported by this browser. Search for a city instead.',
      });
      return;
    }

    setIsLocating(true);
    setErrorBanner(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const city = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
          await loadCityTelemetry(city);
        } catch {
          setErrorBanner({
            kind: 'location',
            message: 'Unable to fetch weather for your coordinates. Please search by city name.',
          });
        } finally {
          setIsLocating(false);
        }
      },
      (geoErr) => {
        setIsLocating(false);
        const msg =
          geoErr.code === geoErr.PERMISSION_DENIED
            ? 'Location permission was denied. Search for any global city above.'
            : 'Unable to determine your current location. Search for a city manually.';
        setErrorBanner({
          kind: 'location',
          message: msg,
        });
      },
      { timeout: 10000, maximumAge: 300000 },
    );
  }

  const isCurrentCitySaved = useMemo(() => {
    if (!telemetry) return false;
    return savedCities.some(
      (c) =>
        c.id === telemetry.city.id ||
        (Math.abs(c.latitude - telemetry.city.latitude) < 0.05 &&
          Math.abs(c.longitude - telemetry.city.longitude) < 0.05),
    );
  }, [telemetry, savedCities]);

  function handleToggleSaveCurrent() {
    if (!telemetry) return;
    if (isCurrentCitySaved) {
      setSavedCities((prev) =>
        prev.filter(
          (c) =>
            c.id !== telemetry.city.id &&
            !(
              Math.abs(c.latitude - telemetry.city.latitude) < 0.05 &&
              Math.abs(c.longitude - telemetry.city.longitude) < 0.05
            ),
        ),
      );
    } else {
      setSavedCities((prev) => [telemetry.city, ...prev].slice(0, 8));
    }
  }

  function handleRemoveSavedCity(cityId: string) {
    setSavedCities((prev) => prev.filter((c) => c.id !== cityId));
  }

  const forecastBounds = useMemo(() => {
    if (!telemetry || telemetry.daily.length === 0) {
      return { minC: 0, maxC: 30 };
    }
    const minC = Math.min(...telemetry.daily.map((d) => d.tempMinC));
    const maxC = Math.max(...telemetry.daily.map((d) => d.tempMaxC));
    return { minC, maxC: maxC <= minC ? minC + 1 : maxC };
  }, [telemetry]);

  const selectedDateLabel = useMemo(() => {
    if (!telemetry) return '5-Day Outlook';
    if (!selectedForecastDate) return '5-Day Outlook (3-hour intervals)';
    const idx = telemetry.daily.findIndex((d) => d.date === selectedForecastDate);
    if (idx < 0) return selectedForecastDate;
    const { shortDay, dateLabel } = formatDayLabel(selectedForecastDate, idx);
    return `${shortDay}, ${dateLabel} (hourly)`;
  }, [telemetry, selectedForecastDate]);

  const today = telemetry?.daily[0];
  const conditionMeta = telemetry ? getWeatherMeta(telemetry.current.weatherCode) : null;
  const daylightProgress =
    telemetry && today
      ? computeDaylightProgress(telemetry.current.time, today.sunrise, today.sunset)
      : 0.5;

  const updatedTimeFormatted = useMemo(() => {
    if (!telemetry) return '';
    return new Date(telemetry.fetchedAtIso).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  }, [telemetry]);

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f8fa] dark:bg-[#090d16] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navigation Bar — strict 3-zone contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0d1321]/95 backdrop-blur-sm">
        <div className="max-w-[1240px] mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Isobar
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#overview"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#trend"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Trend
            </a>
            <a
              href="#forecast"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Forecast
            </a>
            <a
              href="#stations"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Stations
            </a>
          </nav>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing || isLoading}
            className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950 text-xs font-medium hover:bg-slate-800 dark:hover:bg-sky-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <RefreshCw
              size={13}
              className={isRefreshing ? 'animate-spin' : ''}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Search & Workspace Toolbar */}
        <section aria-label="City search and unit controls" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <SearchBar
              onSelectCity={handleSelectCity}
              onSubmitQuery={(q) => void handleSearchQuery(q)}
              onRequestLocation={handleRequestLocation}
              isLoadingWeather={isLoading}
              isLocating={isLocating}
            />

            <div className="flex items-center gap-2 shrink-0">
              {/* Unit Segmented Control */}
              <div
                role="group"
                aria-label="Temperature unit"
                className="h-11 inline-flex items-center p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => setUnit('metric')}
                  aria-pressed={unit === 'metric'}
                  className={`h-full px-3 rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                    unit === 'metric'
                      ? 'bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  °C
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('imperial')}
                  aria-pressed={unit === 'imperial'}
                  className={`h-full px-3 rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                    unit === 'imperial'
                      ? 'bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  °F
                </button>
              </div>

              {/* Light / Dark Mode Segmented Control */}
              <div
                role="group"
                aria-label="Color theme"
                className="h-11 inline-flex items-center p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => setIsDark(false)}
                  aria-pressed={!isDark}
                  className={`h-full px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    !isDark
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sun size={13} aria-hidden="true" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsDark(true)}
                  aria-pressed={isDark}
                  className={`h-full px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    isDark
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Moon size={13} aria-hidden="true" />
                  <span>Dark</span>
                </button>
              </div>
            </div>
          </div>

          {/* Unboxed quick-jump cities line */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="text-slate-400 dark:text-slate-500">Stations:</span>
            {DEFAULT_CITIES.map((city, idx) => {
              const isActive =
                telemetry?.city.name === city.name && telemetry?.city.country === city.country;
              return (
                <span key={city.id} className="inline-flex items-center gap-2.5">
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectCity(city)}
                    className={`transition-colors whitespace-nowrap hover:underline underline-offset-4 ${
                      isActive
                        ? 'font-semibold text-sky-700 dark:text-sky-400'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {city.name}
                  </button>
                </span>
              );
            })}
          </div>
        </section>

        {/* Graceful Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                size={18}
                className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-sm text-rose-900 dark:text-rose-200 space-y-1">
                <p className="font-medium">
                  {errorBanner.kind === 'not-found'
                    ? 'City Not Found'
                    : errorBanner.kind === 'location'
                      ? 'Location Unavailable'
                      : 'Telemetry Connection Error'}
                </p>
                <p className="text-rose-800/90 dark:text-rose-300/90 text-xs sm:text-sm">
                  {errorBanner.message}
                </p>
                {errorBanner.kind === 'not-found' && (
                  <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="text-rose-700 dark:text-rose-300">Try:</span>
                    {DEFAULT_CITIES.slice(0, 3).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectCity(c)}
                        className="font-medium underline underline-offset-2 text-rose-900 dark:text-rose-100 hover:text-rose-600 dark:hover:text-rose-300"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {errorBanner.kind === 'network' && (
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="px-3 py-1.5 rounded-md border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs font-medium text-rose-800 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-900/40 transition-colors"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error"
                className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Initial Full Loading State */}
        {!telemetry && isLoading && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-24 px-6 flex flex-col items-center justify-center gap-3">
            <Loader2 size={28} className="animate-spin text-sky-600 dark:text-sky-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Retrieving live weather telemetry...
            </p>
            <p className="text-xs font-mono text-slate-400 dark:text-slate-500">
              Connecting to global meteorological feed
            </p>
          </div>
        )}

        {/* Empty Error Recovery State if initial load failed */}
        {!telemetry && !isLoading && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-20 px-6 text-center space-y-4">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              No telemetry loaded yet
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Search for any global city above or retry fetching live observations for London.
            </p>
            <button
              type="button"
              onClick={() => handleSelectCity(DEFAULT_CITIES[0])}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950 text-sm font-medium hover:bg-slate-800 dark:hover:bg-sky-400 transition-colors"
            >
              Load London
            </button>
          </div>
        )}

        {/* Main Telemetry Console */}
        {telemetry && conditionMeta && (
          <div
            className={`space-y-6 transition-opacity duration-200 ${
              isLoading ? 'opacity-65 pointer-events-none' : 'opacity-100'
            }`}
          >
            {/* Primary Asymmetric Telemetry Split */}
            <section
              id="overview"
              className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
            >
              {/* Hero Current Conditions Panel (7 cols) */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  {/* Top station header row */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                        {telemetry.city.name}
                      </h1>
                      <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {[telemetry.city.admin1, telemetry.city.country]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-xs">
                          {formatCoords(telemetry.city.latitude, telemetry.city.longitude)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-xs">
                          {formatLocalTime(telemetry.current.time)} {telemetry.timezoneAbbreviation}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleSaveCurrent}
                      className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                        isCurrentCitySaved
                          ? 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isCurrentCitySaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                      <span>{isCurrentCitySaved ? 'Saved' : 'Save Station'}</span>
                    </button>
                  </div>

                  {/* Dominant Focal Anchor: Temp + Dynamic Weather Icon */}
                  <div className="mt-8 mb-8 flex flex-wrap items-center justify-between gap-6">
                    <div className="flex items-center gap-5">
                      <WeatherIcon
                        code={telemetry.current.weatherCode}
                        isDay={telemetry.current.isDay}
                        size={80}
                      />
                      <div>
                        <div className="flex items-start leading-none">
                          <span className="font-mono tabular-nums text-6xl sm:text-7xl font-semibold tracking-tight text-slate-900 dark:text-white">
                            {formatTemp(telemetry.current.temperatureC, unit)}
                          </span>
                          <span className="font-mono text-2xl font-medium text-slate-400 dark:text-slate-500 mt-1.5 ml-1">
                            {tempUnitLabel(unit)}
                          </span>
                        </div>
                        <p className="mt-2 text-base font-medium text-slate-700 dark:text-slate-200">
                          {conditionMeta.label}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-sm sm:text-right">
                      <div className="text-slate-500 dark:text-slate-400">
                        Feels like{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {formatTemp(telemetry.current.apparentTemperatureC, unit)}
                          {tempUnitLabel(unit)}
                        </span>
                      </div>
                      {today && (
                        <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums text-xs">
                          H {formatTemp(today.tempMaxC, unit)}°
                          <span className="mx-2 text-slate-300 dark:text-slate-700">/</span>
                          L {formatTemp(today.tempMinC, unit)}°
                        </div>
                      )}
                      <div className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                        {isLoading ? 'Updating...' : `Updated ${updatedTimeFormatted}`}
                        <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                        Elev {Math.round(telemetry.elevationMeters)} m
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hairline-divided Secondary Telemetry Row (zero cards-within-cards) */}
                <div className="pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Dew Point</p>
                    <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                      {formatTemp(telemetry.current.dewPointC, unit)}
                      <span className="text-xs font-normal text-slate-400 ml-0.5">
                        {tempUnitLabel(unit)}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Cloud Cover</p>
                    <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                      {Math.round(telemetry.current.cloudCover)}
                      <span className="text-xs font-normal text-slate-400 ml-0.5">%</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Precipitation</p>
                    <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                      {formatPrecip(telemetry.current.precipitationMm, unit)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">UV Index</p>
                    <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                      {telemetry.current.uvIndex.toFixed(1)}
                      <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                        {describeUv(telemetry.current.uvIndex)}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Atmospheric Metrics 2x2 Grid (5 cols) */}
              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Humidity */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Humidity
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      {describeHumidity(telemetry.current.relativeHumidity)}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-baseline">
                      <span className="font-mono tabular-nums text-3xl font-semibold text-slate-900 dark:text-white">
                        {Math.round(telemetry.current.relativeHumidity)}
                      </span>
                      <span className="font-mono text-xs text-slate-400 dark:text-slate-500 ml-1.5">
                        %
                      </span>
                    </div>
                    {/* Calibrated 0-100% bar */}
                    <div className="mt-4 space-y-1.5">
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-600 dark:bg-sky-400 transition-all duration-300"
                          style={{
                            width: `${Math.max(2, Math.min(100, telemetry.current.relativeHumidity))}%`,
                          }}
                        />
                      </div>
                      <div className="flex justify-between font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Wind Speed + Compass */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Wind Speed
                    </span>
                    <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                      {windDirectionToCardinal(telemetry.current.windDirectionDeg)}{' '}
                      {Math.round(telemetry.current.windDirectionDeg)}°
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <div className="flex items-baseline">
                        <span className="font-mono tabular-nums text-3xl font-semibold text-slate-900 dark:text-white">
                          {convertWind(telemetry.current.windSpeedKmh, unit).toFixed(1)}
                        </span>
                        <span className="font-mono text-xs text-slate-400 dark:text-slate-500 ml-1.5">
                          {windUnitLabel(unit)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Gusts {convertWind(telemetry.current.windGustsKmh, unit).toFixed(1)}{' '}
                        {windUnitLabel(unit)}
                      </p>
                    </div>
                    <WindCompass directionDeg={telemetry.current.windDirectionDeg} size={68} />
                  </div>
                </div>

                {/* Atmospheric Pressure + Arc Gauge */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Pressure
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      {describePressure(telemetry.current.pressureMslHpa)}
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <div className="flex items-baseline">
                        <span className="font-mono tabular-nums text-3xl font-semibold text-slate-900 dark:text-white">
                          {unit === 'imperial'
                            ? convertPressure(telemetry.current.pressureMslHpa, unit).toFixed(2)
                            : Math.round(telemetry.current.pressureMslHpa)}
                        </span>
                        <span className="font-mono text-xs text-slate-400 dark:text-slate-500 ml-1.5">
                          {pressureUnitLabel(unit)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        MSL · Surface{' '}
                        {unit === 'imperial'
                          ? convertPressure(telemetry.current.surfacePressureHpa, unit).toFixed(2)
                          : Math.round(telemetry.current.surfacePressureHpa)}
                      </p>
                    </div>
                    <PressureGauge pressureHpa={telemetry.current.pressureMslHpa} width={84} height={50} />
                  </div>
                </div>

                {/* Daylight Cycle */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Solar Cycle
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      {telemetry.current.isDay ? 'Daylight' : 'Night'}
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <SolarArc progress={daylightProgress} isDay={telemetry.current.isDay} />
                    {today && (
                      <div className="mt-2 w-full flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        <div>
                          <span className="block text-[10px] font-sans text-slate-400 dark:text-slate-500">
                            Sunrise
                          </span>
                          <span>{formatLocalTime(today.sunrise)}</span>
                        </div>
                        <div className="text-right">
                          <span className="block text-[10px] font-sans text-slate-400 dark:text-slate-500">
                            Sunset
                          </span>
                          <span>{formatLocalTime(today.sunset)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive Trend Chart Section */}
            <section
              id="trend"
              className="scroll-mt-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Hourly Telemetry Trend
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedForecastDate
                      ? 'Showing hourly readings for selected day.'
                      : 'Showing full 5-day forecast sampled every 3 hours. Click a day below to zoom in.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedForecastDate && (
                    <button
                      type="button"
                      onClick={() => setSelectedForecastDate(null)}
                      className="h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      Show all 5 days
                    </button>
                  )}

                  <div
                    role="group"
                    aria-label="Chart metric"
                    className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                  >
                    {(
                      [
                        { id: 'temperature', label: 'Temperature' },
                        { id: 'precipitation', label: 'Rain Chance' },
                        { id: 'wind', label: 'Wind' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChartMetric(opt.id)}
                        aria-pressed={chartMetric === opt.id}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          chartMetric === opt.id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <ForecastChart
                hourly={telemetry.hourly}
                unit={unit}
                metric={chartMetric}
                selectedDate={selectedForecastDate}
                selectedDateLabel={selectedDateLabel}
                isDark={isDark}
              />
            </section>

            {/* 5-Day Forecast Table */}
            <section
              id="forecast"
              className="scroll-mt-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    5-Day Temperature Forecast
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select any day to inspect its hourly curve above. Range bars scaled to{' '}
                    <span className="font-mono tabular-nums">
                      {formatTemp(forecastBounds.minC, unit)}° –{' '}
                      {formatTemp(forecastBounds.maxC, unit)}°{unit === 'imperial' ? 'F' : 'C'}
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {telemetry.daily.map((day, idx) => {
                  const { shortDay, dateLabel } = formatDayLabel(day.date, idx);
                  const meta = getWeatherMeta(day.weatherCode);
                  const isSelected = selectedForecastDate === day.date;

                  const totalSpan = Math.max(1, forecastBounds.maxC - forecastBounds.minC);
                  const leftPct = ((day.tempMinC - forecastBounds.minC) / totalSpan) * 100;
                  const widthPct = Math.max(
                    8,
                    ((day.tempMaxC - day.tempMinC) / totalSpan) * 100,
                  );

                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() =>
                        setSelectedForecastDate((prev) => (prev === day.date ? null : day.date))
                      }
                      aria-pressed={isSelected}
                      className={`w-full text-left px-5 sm:px-6 py-3.5 grid grid-cols-[110px_1fr_auto] md:grid-cols-[135px_1.1fr_76px_2fr_105px_84px] items-center gap-3 sm:gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500 ${
                        isSelected
                          ? 'bg-sky-50/70 dark:bg-sky-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {/* Day & date */}
                      <div>
                        <div
                          className={`text-sm font-semibold ${
                            isSelected
                              ? 'text-sky-700 dark:text-sky-300'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {shortDay}
                        </div>
                        <div className="text-xs font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                          {dateLabel}
                        </div>
                      </div>

                      {/* Icon + Condition */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <WeatherIcon code={day.weatherCode} isDay size={32} />
                        <span className="text-sm text-slate-700 dark:text-slate-300 truncate">
                          {meta.label}
                        </span>
                      </div>

                      {/* Precip probability (md+) */}
                      <div className="hidden md:block font-mono text-xs tabular-nums text-right text-sky-700 dark:text-sky-400">
                        {Math.round(day.precipProbabilityMax)}% rain
                      </div>

                      {/* Low / Calibrated range bar / High (md+) */}
                      <div className="hidden md:flex items-center gap-3">
                        <span className="w-10 text-right font-mono text-sm tabular-nums text-slate-500 dark:text-slate-400">
                          {formatTemp(day.tempMinC, unit)}°
                        </span>
                        <div className="relative flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 to-amber-500 dark:from-sky-500 dark:to-amber-400"
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.min(100 - leftPct, widthPct)}%`,
                            }}
                          />
                        </div>
                        <span className="w-10 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatTemp(day.tempMaxC, unit)}°
                        </span>
                      </div>

                      {/* Compact Low/High for mobile */}
                      <div className="md:hidden text-right font-mono text-sm tabular-nums whitespace-nowrap">
                        <span className="text-slate-500 dark:text-slate-400">
                          {formatTemp(day.tempMinC, unit)}°
                        </span>
                        <span className="mx-1 text-slate-300 dark:text-slate-600">/</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatTemp(day.tempMaxC, unit)}°
                        </span>
                      </div>

                      {/* Max Wind (md+) */}
                      <div className="hidden md:block text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {convertWind(day.windSpeedMaxKmh, unit).toFixed(0)} {windUnitLabel(unit)}
                      </div>

                      {/* UV Max (md+) */}
                      <div className="hidden md:block text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        UV {day.uvIndexMax.toFixed(1)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Saved Stations Comparison Table */}
            <section
              id="stations"
              className="scroll-mt-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Saved Stations Comparison
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Click any station to load its full atmospheric readout and 5-day forecast.
                  </p>
                </div>
                {isLoadingSummaries && (
                  <Loader2
                    size={15}
                    className="animate-spin text-sky-600 dark:text-sky-400 shrink-0"
                    aria-label="Updating stations"
                  />
                )}
              </div>

              {savedCities.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No saved stations yet. Click “Save Station” on any city above to compare conditions side by side.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pl-5 sm:pl-6 pr-3">Station</th>
                        <th className="py-2.5 px-3">Condition</th>
                        <th className="py-2.5 px-3 text-right">Temp</th>
                        <th className="py-2.5 px-3 text-right hidden sm:table-cell">Humidity</th>
                        <th className="py-2.5 px-3 text-right hidden sm:table-cell">Wind</th>
                        <th className="py-2.5 px-3 text-right hidden md:table-cell">Pressure</th>
                        <th className="py-2.5 pl-3 pr-5 sm:pr-6 text-right w-12">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {savedCities.map((city) => {
                        const summary = stationSummaries.find((s) => s.city.id === city.id);
                        const isActive =
                          telemetry.city.id === city.id ||
                          (Math.abs(telemetry.city.latitude - city.latitude) < 0.05 &&
                            Math.abs(telemetry.city.longitude - city.longitude) < 0.05);
                        return (
                          <tr
                            key={city.id}
                            className={`transition-colors ${
                              isActive
                                ? 'bg-sky-50/50 dark:bg-sky-950/25'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-3 pl-5 sm:pl-6 pr-3">
                              <button
                                type="button"
                                onClick={() => handleSelectCity(city)}
                                className="text-left group focus-visible:outline-none focus-visible:underline"
                              >
                                <div
                                  className={`font-medium group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors ${
                                    isActive
                                      ? 'text-sky-700 dark:text-sky-300'
                                      : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {city.name}
                                </div>
                                <div className="text-xs text-slate-400 dark:text-slate-500">
                                  {city.country}
                                  {summary && (
                                    <>
                                      <span className="mx-1.5">·</span>
                                      <span className="font-mono tabular-nums">
                                        {formatLocalTime(summary.localTime)}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </button>
                            </td>
                            <td className="py-3 px-3">
                              {summary ? (
                                <div className="flex items-center gap-2">
                                  <WeatherIcon
                                    code={summary.weatherCode}
                                    isDay={summary.isDay}
                                    size={26}
                                  />
                                  <span className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm whitespace-nowrap">
                                    {getWeatherMeta(summary.weatherCode).label}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">Loading...</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              {summary
                                ? `${formatTemp(summary.temperatureC, unit)}${tempUnitLabel(unit)}`
                                : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                              {summary ? `${Math.round(summary.humidity)}%` : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                              {summary
                                ? `${convertWind(summary.windSpeedKmh, unit).toFixed(1)} ${windUnitLabel(unit)}`
                                : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                              {summary
                                ? unit === 'imperial'
                                  ? `${convertPressure(summary.pressureMslHpa, unit).toFixed(2)} inHg`
                                  : `${Math.round(summary.pressureMslHpa)} hPa`
                                : '—'}
                            </td>
                            <td className="py-3 pl-3 pr-5 sm:pr-6 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveSavedCity(city.id)}
                                aria-label={`Remove ${city.name} from saved stations`}
                                title={`Remove ${city.name}`}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1321] py-5">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Isobar Weather Telemetry</span>
          <span>Live meteorological data provided by Open-Meteo</span>
        </div>
      </footer>
    </div>
  );
}
