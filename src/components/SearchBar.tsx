import { useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, Search, X } from 'lucide-react';
import type { GeocodedCity } from '../types/weather';
import { formatCoords, searchCities } from '../utils/weatherApi';

interface SearchBarProps {
  onSelectCity: (city: GeocodedCity) => void;
  onSubmitQuery: (query: string) => void;
  onRequestLocation: () => void;
  isLoadingWeather: boolean;
  isLocating: boolean;
}

export function SearchBar({
  onSelectCity,
  onSubmitQuery,
  onRequestLocation,
  isLoadingWeather,
  isLocating,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodedCity[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchError, setSearchError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced autocomplete search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      setSearchError(null);
      setActiveIndex(-1);
      return;
    }

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsSearching(true);
      setSearchError(null);

      try {
        const results = await searchCities(trimmed, 6, controller.signal);
        setSuggestions(results);
        setActiveIndex(results.length > 0 ? 0 : -1);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSuggestions([]);
        setSearchError('Autocomplete unavailable. Press Enter to search.');
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [query]);

  function handleSelect(city: GeocodedCity) {
    setQuery('');
    setSuggestions([]);
    setIsOpen(false);
    setActiveIndex(-1);
    setSearchError(null);
    inputRef.current?.blur();
    onSelectCity(city);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    if (isOpen && activeIndex >= 0 && activeIndex < suggestions.length) {
      handleSelect(suggestions[activeIndex]);
      return;
    }

    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
    onSubmitQuery(trimmed);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  const showDropdown = isOpen && query.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <form onSubmit={handleSubmit} className="flex items-stretch gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            size={16}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => {
              if (query.trim().length >= 2) setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search any global city (e.g., Tokyo, Reykjavik, Nairobi)"
            aria-label="Search global city"
            aria-autocomplete="list"
            aria-expanded={showDropdown}
            aria-controls="city-search-suggestions"
            autoComplete="off"
            className="w-full h-11 pl-10 pr-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 focus-visible:border-sky-600 dark:focus-visible:border-sky-400 transition-colors"
          />
          {isSearching ? (
            <Loader2
              size={15}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-sky-600 dark:text-sky-400"
              aria-label="Searching cities"
            />
          ) : query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSuggestions([]);
                setSearchError(null);
                setIsOpen(false);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition-colors"
            >
              <X size={15} />
            </button>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isLoadingWeather || query.trim().length === 0}
          className="h-11 px-5 rounded-lg bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950 text-sm font-medium hover:bg-slate-800 dark:hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 flex items-center gap-2"
        >
          {isLoadingWeather ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              <span>Loading</span>
            </>
          ) : (
            <span>Search</span>
          )}
        </button>

        <button
          type="button"
          onClick={onRequestLocation}
          disabled={isLocating || isLoadingWeather}
          title="Use current location"
          aria-label="Use current location"
          className="h-11 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 flex items-center gap-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 whitespace-nowrap"
        >
          {isLocating ? (
            <Loader2 size={15} className="animate-spin text-sky-600 dark:text-sky-400" />
          ) : (
            <LocateFixed size={15} className="text-slate-500 dark:text-slate-400" />
          )}
          <span className="hidden sm:inline">Locate</span>
        </button>
      </form>

      {/* Autocomplete dropdown */}
      {showDropdown && (
        <div
          id="city-search-suggestions"
          role="listbox"
          className="absolute left-0 right-0 sm:right-28 top-[calc(100%+6px)] z-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg dark:shadow-black/40 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800"
        >
          {isSearching && suggestions.length === 0 && (
            <div className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-sky-600 dark:text-sky-400" />
              <span>Searching global stations...</span>
            </div>
          )}

          {!isSearching && searchError && (
            <div className="px-4 py-3 text-sm text-amber-700 dark:text-amber-400">{searchError}</div>
          )}

          {!isSearching && !searchError && suggestions.length === 0 && (
            <div className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
              No matching city found for <span className="font-medium text-slate-900 dark:text-slate-100">“{query.trim()}”</span>.
            </div>
          )}

          {suggestions.map((city, idx) => {
            const isHighlighted = idx === activeIndex;
            const regionLine = [city.admin1, city.country].filter(Boolean).join(', ');
            return (
              <button
                key={city.id}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelect(city)}
                className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-4 transition-colors ${
                  isHighlighted
                    ? 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-white'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate text-slate-900 dark:text-slate-100">
                    {city.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {regionLine}
                  </div>
                </div>
                <div className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                  {formatCoords(city.latitude, city.longitude)}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
