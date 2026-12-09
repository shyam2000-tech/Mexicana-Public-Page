import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { classifyDataError } from '../lib/firestoreErrors';
import { DEFAULT_SITE_SETTINGS } from '../services/firestoreConverters';
import { fetchWebsiteSettings } from '../services/settingsService';
import type { AppDataError, SiteSettings } from '../types';

interface SiteSettingsContextValue {
  settings: SiteSettings;
  loading: boolean;
  error: AppDataError | null;
  refresh: () => Promise<void>;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue>({
  settings: DEFAULT_SITE_SETTINGS,
  loading: false,
  error: null,
  refresh: async () => {},
});

export function SiteSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchWebsiteSettings();
      setSettings(data);
    } catch (err) {
      setError(classifyDataError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SiteSettingsContext.Provider
      value={{ settings, loading, error, refresh: load }}
    >
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings(): SiteSettingsContextValue {
  return useContext(SiteSettingsContext);
}
