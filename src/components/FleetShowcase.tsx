import React, { useState } from 'react';
import { Code2, ExternalLink, RefreshCw, Star } from 'lucide-react';
import type { BusModel, BusRoute, GitHubBusRepoRecord } from '../types/bus';
import { buildOpenSourceFleetExport } from '../utils/bookingLogic';

interface FleetShowcaseProps {
  busModels: BusModel[];
  routes: BusRoute[];
  githubRepos: GitHubBusRepoRecord[];
  githubSyncSource: 'github-api' | 'cached' | 'fallback';
  githubSyncedAtIso: string;
  githubSyncing: boolean;
  onRefreshGitHubRepos: () => void;
  onSelectRouteForSeats: (route: BusRoute) => void;
}

export const FleetShowcase: React.FC<FleetShowcaseProps> = ({
  busModels,
  routes,
  githubRepos,
  githubSyncSource,
  githubSyncedAtIso,
  githubSyncing,
  onRefreshGitHubRepos,
  onSelectRouteForSeats,
}) => {
  const [expandedModelId, setExpandedModelId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div className="pb-6 border-b border-emerald-100">
        <p className="text-xs font-semibold text-emerald-700">
          Indian Bus Layouts &amp; Open-Source GitHub Models
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
          Indian Fleet Architecture &amp; Seat Specifications
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-3xl">
          Every Indian coach in our fleet implements RHD 2+1 sleeper berths, hybrid seater-cum-sleeper decks, and GTFS <span className="font-mono">vehicles.txt</span> schemas synchronized from open-source GitHub repositories.
        </p>
      </div>

      {/* Fleet Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {busModels.map((model) => {
          const sampleRoute = routes.find((r) => r.busModelId === model.id);
          const isExpanded = expandedModelId === model.id;
          return (
            <article
              key={model.id}
              className="border border-slate-200 rounded-2xl bg-white overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  {!failedImages[model.id] ? (
                    <img
                      src={model.imageUrl}
                      alt={model.name}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((p) => ({ ...p, [model.id]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-emerald-50 text-emerald-800 font-semibold text-sm">
                      {model.name}
                    </div>
                  )}
                </div>

                <div className="p-5 space-y-3">
                  <div>
                    <p className="text-xs font-medium text-emerald-700">{model.category}</p>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">{model.name}</h2>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{model.tagline}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500 block">Registration / Fleet</span>
                      <span className="font-mono font-semibold text-slate-900">{model.gtfsSpec.licensePlate}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-slate-500 block">Layout Schema</span>
                      <span
                        title={model.seatLayoutTemplate.layoutType}
                        className="font-mono font-medium text-emerald-800 block truncate"
                      >
                        {model.seatLayoutTemplate.layoutType}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Indian Capacity</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {model.gtfsSpec.seatedCapacity} ({model.seatLayoutTemplate.decks.length} deck{model.seatLayoutTemplate.decks.length > 1 ? 's' : ''})
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-slate-500 block">GitHub Model</span>
                      <span
                        title={model.githubRepo}
                        className="font-mono font-medium text-slate-900 block truncate"
                      >
                        {model.githubRepo}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                    {model.amenities.join(' · ')}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedModelId(isExpanded ? null : model.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
                  >
                    <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isExpanded ? 'Hide JSON Spec' : 'View JSON Spec'}</span>
                  </button>

                  {sampleRoute && (
                    <button
                      type="button"
                      onClick={() => onSelectRouteForSeats(sampleRoute)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Inspect Seats ({sampleRoute.routeCode})
                    </button>
                  )}
                </div>

                {isExpanded && (
                  <pre className="p-3 rounded-lg bg-slate-900 text-emerald-200 text-[11px] font-mono overflow-x-auto max-h-56">
                    {JSON.stringify(buildOpenSourceFleetExport(model, sampleRoute), null, 2)}
                  </pre>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Live-Fetched Open-Source GitHub Repositories Table */}
      <section className="border border-emerald-100 rounded-2xl p-6 bg-emerald-50/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Open-Source Bus Models Fetched from GitHub
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Live metadata from GitHub REST API ({githubSyncSource === 'github-api' ? 'Synced live' : githubSyncSource === 'cached' ? 'Cached from GitHub' : 'Verified schema fallback'}) · Updated {new Date(githubSyncedAtIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
          <button
            type="button"
            disabled={githubSyncing}
            onClick={onRefreshGitHubRepos}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${githubSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{githubSyncing ? 'Fetching GitHub...' : 'Sync from GitHub'}</span>
          </button>
        </div>

        <div className="mt-4 divide-y divide-emerald-100 bg-white border border-emerald-100 rounded-xl">
          {githubRepos.map((item) => (
            <div
              key={item.repo}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-mono font-semibold text-slate-900">{item.repo}</p>
                  <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-800 tabular-nums">
                    <Star className="w-3 h-3 fill-emerald-700 text-emerald-700" aria-hidden="true" />
                    {item.stars}
                  </span>
                  <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-600">{item.language}</span>
                  <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-500">{item.license}</span>
                </div>
                <p className="text-xs text-slate-600">{item.role}</p>
              </div>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 whitespace-nowrap shrink-0"
              >
                <span>GitHub Repo</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
