import type { GitHubBusRepoRecord } from '../types/bus';

const CACHE_KEY = 'verdant_github_bus_repos_v1';
const CACHE_TTL_MS = 60 * 60 * 1000;

export const FALLBACK_GITHUB_BUS_REPOS: GitHubBusRepoRecord[] = [
  {
    repo: 'Mindinventory/react-native-bus-seat-layout',
    url: 'https://github.com/Mindinventory/react-native-bus-seat-layout',
    apiUrl: 'https://api.github.com/repos/Mindinventory/react-native-bus-seat-layout',
    role: 'Indian Lower/Upper Deck sleeper berth & seat layout engine (isSleeperLayout, single & double berths)',
    schemaPattern: 'lowerDeck / upperDeck + sleeper_single / sleeper_double',
    language: 'TypeScript',
    stars: 82,
    license: 'MIT',
    description: 'Customizable bus seat & sleeper layout architecture with deck switching and booked/ladies state.',
    updatedAt: '2025-11-18T00:00:00Z',
    defaultBranch: 'master',
  },
  {
    repo: 'sivadass/online-bus-booking',
    url: 'https://github.com/sivadass/online-bus-booking',
    apiUrl: 'https://api.github.com/repos/sivadass/online-bus-booking',
    role: 'RedBus-style Indian seat reservation UI with boarding/dropping point selection and fare breakdown',
    schemaPattern: '2+1 & 2+2 sleeper-cum-seater JSON matrix',
    language: 'JavaScript',
    stars: 47,
    license: 'MIT',
    description: 'React and Tailwind CSS intercity bus ticket booking workflow modeled on Indian bus portals.',
    updatedAt: '2025-09-10T00:00:00Z',
    defaultBranch: 'main',
  },
  {
    repo: 'dharmikd2905/Ahmedabad-Bus-Seat-Booking-System',
    url: 'https://github.com/dharmikd2905/Ahmedabad-Bus-Seat-Booking-System',
    apiUrl: 'https://api.github.com/repos/dharmikd2905/Ahmedabad-Bus-Seat-Booking-System',
    role: 'Indian city-to-city corridor seat occupancy tracking and passenger e-ticket flow',
    schemaPattern: 'corridor + berth-number occupancy array',
    language: 'JavaScript',
    stars: 14,
    license: 'MIT',
    description: 'Full-stack Indian intercity bus seat booking platform with interactive seat reservation.',
    updatedAt: '2025-08-22T00:00:00Z',
    defaultBranch: 'main',
  },
  {
    repo: 'mistryakshar54/angular-seat-charts',
    url: 'https://github.com/mistryakshar54/angular-seat-charts',
    apiUrl: 'https://api.github.com/repos/mistryakshar54/angular-seat-charts',
    role: 'JSON seatConfig matrix supporting rear 5-bench rows and per-seat price multipliers',
    schemaPattern: 'seatConfig row/col multiplier matrix',
    language: 'TypeScript',
    stars: 34,
    license: 'MIT',
    description: 'Configurable bus seat chart library supporting multi-class seating and custom layouts.',
    updatedAt: '2025-06-14T00:00:00Z',
    defaultBranch: 'master',
  },
  {
    repo: 'google/transit',
    url: 'https://github.com/google/transit',
    apiUrl: 'https://api.github.com/repos/google/transit',
    role: 'GTFS vehicles.txt (#458) coach specifications (manufacturer, length, wheelchair & bike bays)',
    schemaPattern: 'GTFS vehicles.txt physical spec',
    language: 'Python',
    stars: 2450,
    license: 'Apache-2.0',
    description: 'Official General Transit Feed Specification for schedules, vehicle descriptors, and stops.',
    updatedAt: '2026-01-05T00:00:00Z',
    defaultBranch: 'master',
  },
  {
    repo: 'OneBusAway/vehicle-positions',
    url: 'https://github.com/OneBusAway/vehicle-positions',
    apiUrl: 'https://api.github.com/repos/OneBusAway/vehicle-positions',
    role: 'GTFS-Realtime VehicleDescriptor & live GPS bearing/speed telemetry schema',
    schemaPattern: 'GTFS-RT VehiclePosition feed',
    language: 'Java',
    stars: 41,
    license: 'Apache-2.0',
    description: 'Real-time vehicle position and corridor telemetry producer following GTFS-Realtime.',
    updatedAt: '2025-10-02T00:00:00Z',
    defaultBranch: 'master',
  },
];

export interface GitHubSyncResult {
  repos: GitHubBusRepoRecord[];
  source: 'github-api' | 'cached' | 'fallback';
  syncedAtIso: string;
}

interface CachedGitHubPayload {
  repos: GitHubBusRepoRecord[];
  syncedAtIso: string;
  cachedAtMs: number;
}

interface GitHubApiRepoResponse {
  full_name?: string;
  description?: string | null;
  stargazers_count?: number;
  language?: string | null;
  updated_at?: string;
  default_branch?: string;
  license?: { spdx_id?: string | null } | null;
}

function readCachedRepos(): CachedGitHubPayload | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedGitHubPayload;
    if (!Array.isArray(parsed.repos) || parsed.repos.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchGitHubBusRepositories(forceRefresh = false): Promise<GitHubSyncResult> {
  const cached = readCachedRepos();
  if (!forceRefresh && cached && Date.now() - cached.cachedAtMs < CACHE_TTL_MS) {
    return {
      repos: cached.repos,
      source: 'cached',
      syncedAtIso: cached.syncedAtIso,
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);

    const results = await Promise.allSettled(
      FALLBACK_GITHUB_BUS_REPOS.map(async (baseRepo) => {
        const res = await fetch(baseRepo.apiUrl, {
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = (await res.json()) as GitHubApiRepoResponse;
        return {
          ...baseRepo,
          stars: typeof json.stargazers_count === 'number' ? json.stargazers_count : baseRepo.stars,
          language: json.language || baseRepo.language,
          license: json.license?.spdx_id && json.license.spdx_id !== 'NOASSERTION'
            ? json.license.spdx_id
            : baseRepo.license,
          description: json.description || baseRepo.description,
          updatedAt: json.updated_at || baseRepo.updatedAt,
          defaultBranch: json.default_branch || baseRepo.defaultBranch,
        } satisfies GitHubBusRepoRecord;
      }),
    );

    window.clearTimeout(timeoutId);

    let liveHitCount = 0;
    const merged = FALLBACK_GITHUB_BUS_REPOS.map((base, idx) => {
      const outcome = results[idx];
      if (outcome && outcome.status === 'fulfilled') {
        liveHitCount += 1;
        return outcome.value;
      }
      return cached?.repos[idx] || base;
    });

    if (liveHitCount > 0) {
      const syncedAtIso = new Date().toISOString();
      try {
        window.localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({ repos: merged, syncedAtIso, cachedAtMs: Date.now() }),
        );
      } catch {
        // ignore quota errors
      }
      return { repos: merged, source: 'github-api', syncedAtIso };
    }
  } catch {
    // Graceful silent fallback when offline or rate-limited
  }

  if (cached) {
    return {
      repos: cached.repos,
      source: 'cached',
      syncedAtIso: cached.syncedAtIso,
    };
  }

  return {
    repos: FALLBACK_GITHUB_BUS_REPOS,
    source: 'fallback',
    syncedAtIso: new Date().toISOString(),
  };
}
