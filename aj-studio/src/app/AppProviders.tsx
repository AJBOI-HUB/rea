import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {ActivityIndicator, StyleSheet, Text, View} from 'react-native';
import {colors, spacing, font} from '../theme';
import {initAppServices, type AppServices} from '../services/appServices';
import type {DownloadJob} from '../types/download';

const ServicesContext = createContext<AppServices | null>(null);
const LibraryContext = createContext<number>(0);
const DownloadsContext = createContext<DownloadJob[]>([]);

function BootScreen({message}: {message?: string}) {
  return (
    <View style={styles.boot}>
      <Text style={styles.brand}>AJ STUDIO</Text>
      {message ? (
        <Text style={styles.error}>{message}</Text>
      ) : (
        <>
          <ActivityIndicator color={colors.gold} size="large" />
          <Text style={styles.hint}>Preparing your studio…</Text>
        </>
      )}
    </View>
  );
}

export function ServicesProvider({children}: {children: ReactNode}) {
  const [services, setServices] = useState<AppServices | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    initAppServices()
      .then(next => {
        if (mounted) setServices(next);
      })
      .catch((cause: unknown) => {
        if (mounted) {
          setError(cause instanceof Error ? cause.message : 'Could not start AJ STUDIO');
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (error) return <BootScreen message={error} />;
  if (!services) return <BootScreen />;

  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside ServicesProvider');
  return services;
}

/** Library version — re-renders consumers when favourites/playlists/recents change. */
export function LibraryProvider({children}: {children: ReactNode}) {
  const {library} = useServices();
  const subscribe = useCallback((callback: () => void) => library.subscribe(callback), [library]);
  const version = useSyncExternalStore(subscribe, () => library.generationCount);
  return <LibraryContext.Provider value={version}>{children}</LibraryContext.Provider>;
}

export function useLibraryVersion(): number {
  return useContext(LibraryContext);
}

export function DownloadsProvider({children}: {children: ReactNode}) {
  const {downloadEngine} = useServices();
  const [jobs, setJobs] = useState<DownloadJob[]>(() => downloadEngine.getJobs());

  useEffect(() => {
    setJobs(downloadEngine.getJobs());
    const unsubscribe = downloadEngine.subscribe(job => {
      setJobs(previous => {
        const next = previous.filter(item => item.id !== job.id);
        next.push({...job});
        return next.sort((a, b) => b.createdAt - a.createdAt);
      });
    });
    return unsubscribe;
  }, [downloadEngine]);

  const value = useMemo(() => jobs, [jobs]);
  return <DownloadsContext.Provider value={value}>{children}</DownloadsContext.Provider>;
}

export function useDownloadJobs(): DownloadJob[] {
  return useContext(DownloadsContext);
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  brand: {
    color: colors.gold,
    fontSize: font.sizes.heading,
    fontWeight: font.weights.bold,
    letterSpacing: 6,
  },
  hint: {
    color: colors.textMuted,
    fontSize: font.sizes.body,
  },
  error: {
    color: colors.danger,
    fontSize: font.sizes.body,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
});
