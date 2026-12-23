import {getMigratedDatabase} from './db/database';
import {migrateDatabase} from './db/schema';
import {SqlDownloadStore} from './db/sqlDownloadStore';
import {SqlLibraryStore} from './db/sqlLibraryStore';
import {SqlSearchHistoryStore} from './db/sqlSearchHistoryStore';
import {DownloadEngine} from './downloads/downloadEngine';
import {HttpRangeTransport} from './downloads/httpTransport';
import {YouTubeClient} from './youtube/youtubeApi';
import {settingsService, type AppSettings} from './settings/settingsService';
import type {SqlDatabase} from './db/database';

export interface AppServices {
  database: SqlDatabase;
  downloadStore: SqlDownloadStore;
  downloadEngine: DownloadEngine;
  transport: HttpRangeTransport;
  library: SqlLibraryStore;
  searchHistory: SqlSearchHistoryStore;
  youtube: YouTubeClient;
  settings: typeof settingsService;
}

let instance: AppServices | null = null;
let pending: Promise<AppServices> | null = null;

export async function initAppServices(): Promise<AppServices> {
  if (instance) return instance;
  if (!pending) {
    pending = (async () => {
      const settings = await settingsService.load();
      const database = await getMigratedDatabase(migrateDatabase);
      const downloadStore = new SqlDownloadStore(database);
      const transport = new HttpRangeTransport();
      const downloadEngine = new DownloadEngine(downloadStore, transport, {
        maxConcurrent: settings.maxConcurrentDownloads,
        maxAttempts: 3,
      });
      await downloadEngine.hydrate();
      const library = new SqlLibraryStore(database);
      await library.init();
      const searchHistory = new SqlSearchHistoryStore(database);

      instance = {
        database,
        downloadStore,
        downloadEngine,
        transport,
        library,
        searchHistory,
        youtube: new YouTubeClient(),
        settings: settingsService,
      };
      return instance;
    })();
  }
  return pending;
}

export function getAppServices(): AppServices {
  if (!instance) {
    throw new Error('AJ STUDIO services are not initialised yet');
  }
  return instance;
}

export function resetAppServicesForTests(): void {
  instance = null;
  pending = null;
}

export type {AppSettings};
