"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  normalizeLocale,
  type Locale,
} from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";

const LOCALE_CHANGE_EVENT = "orchestrator:locale-change";

interface I18nContextValue {
  locale: Locale;
  dict: Dictionary;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
}

function readGlobalLocale(): Locale | null {
  try {
    const g = globalThis as typeof globalThis & { __ORCH_LOCALE__?: Locale };
    return g.__ORCH_LOCALE__ ? normalizeLocale(g.__ORCH_LOCALE__) : null;
  } catch {
    return null;
  }
}

function writeGlobalLocale(locale: Locale) {
  try {
    const g = globalThis as typeof globalThis & { __ORCH_LOCALE__?: Locale };
    g.__ORCH_LOCALE__ = locale;
  } catch {}
}

function readPersistedLocale(fallback: Locale): Locale {
  const fromGlobal = readGlobalLocale();
  if (fromGlobal) return fromGlobal;

  try {
    const cookieEntry = document.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith(`${LOCALE_COOKIE}=`));
    const fromCookie = cookieEntry ? decodeURIComponent(cookieEntry.split("=")[1] || "") : "";
    const fromStorage = window.localStorage.getItem(LOCALE_COOKIE) || "";
    const resolved = normalizeLocale(fromCookie || fromStorage || fallback);
    writeGlobalLocale(resolved);
    return resolved;
  } catch {
    return fallback;
  }
}

function persistLocale(next: Locale) {
  const normalized = normalizeLocale(next);
  writeGlobalLocale(normalized);
  try {
    document.cookie = `${LOCALE_COOKIE}=${normalized}; path=/; max-age=31536000; samesite=lax`;
    window.localStorage.setItem(LOCALE_COOKIE, normalized);
    document.documentElement.lang = normalized;
    window.dispatchEvent(new CustomEvent<Locale>(LOCALE_CHANGE_EVENT, { detail: normalized }));
  } catch {}
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  dict: getDictionary(DEFAULT_LOCALE),
  setLocale: (next: Locale) => {
    persistLocale(next);
  },
  toggleLocale: () => {
    const current = readPersistedLocale(DEFAULT_LOCALE);
    persistLocale(current === "vi" ? "en" : "vi");
  },
});

export function I18nProvider({
  initialLocale = DEFAULT_LOCALE,
  children,
}: {
  initialLocale?: Locale;
  children: React.ReactNode;
}) {
  const safeInitial = normalizeLocale(initialLocale);
  const [locale, setLocaleState] = useState<Locale>(() => readPersistedLocale(safeInitial));

  useEffect(() => {
    const current = readPersistedLocale(safeInitial);
    setLocaleState(current);
    writeGlobalLocale(current);

    const handleLocaleEvent = (event: Event) => {
      const custom = event as CustomEvent<Locale>;
      const next = normalizeLocale(custom.detail || readGlobalLocale() || safeInitial);
      setLocaleState(next);
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key === LOCALE_COOKIE && event.newValue) {
        const next = normalizeLocale(event.newValue);
        writeGlobalLocale(next);
        setLocaleState(next);
      }
    };

    window.addEventListener(LOCALE_CHANGE_EVENT, handleLocaleEvent);
    window.addEventListener("storage", handleStorageEvent);
    return () => {
      window.removeEventListener(LOCALE_CHANGE_EVENT, handleLocaleEvent);
      window.removeEventListener("storage", handleStorageEvent);
    };
  }, [safeInitial]);

  const setLocale = useCallback((next: Locale) => {
    const normalized = normalizeLocale(next);
    setLocaleState(normalized);
    persistLocale(normalized);
  }, []);

  const toggleLocale = useCallback(() => {
    const current = readPersistedLocale(locale);
    const next: Locale = current === "vi" ? "en" : "vi";
    setLocaleState(next);
    persistLocale(next);
  }, [locale]);

  const dict = getDictionary(locale);

  return (
    <I18nContext.Provider value={{ locale, dict, setLocale, toggleLocale }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  const [currentLocale, setCurrentLocale] = useState<Locale>(() =>
    readPersistedLocale(ctx.locale || DEFAULT_LOCALE)
  );

  useEffect(() => {
    setCurrentLocale(ctx.locale);
  }, [ctx.locale]);

  useEffect(() => {
    const handleLocaleEvent = (event: Event) => {
      const custom = event as CustomEvent<Locale>;
      setCurrentLocale(normalizeLocale(custom.detail || readGlobalLocale() || DEFAULT_LOCALE));
    };
    window.addEventListener(LOCALE_CHANGE_EVENT, handleLocaleEvent);
    return () => window.removeEventListener(LOCALE_CHANGE_EVENT, handleLocaleEvent);
  }, []);

  const setLocale = useCallback(
    (next: Locale) => {
      const normalized = normalizeLocale(next);
      setCurrentLocale(normalized);
      persistLocale(normalized);
    },
    []
  );

  const toggleLocale = useCallback(() => {
    const base = readPersistedLocale(currentLocale);
    const next: Locale = base === "vi" ? "en" : "vi";
    setCurrentLocale(next);
    persistLocale(next);
  }, [currentLocale]);

  return {
    locale: currentLocale,
    dict: getDictionary(currentLocale),
    setLocale,
    toggleLocale,
  };
}
