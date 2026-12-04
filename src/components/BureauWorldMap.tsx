import {
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Marker,
} from '@vis.gl/react-google-maps';
import { CloudSun, Compass, ExternalLink, Filter, MapPin } from 'lucide-react';
import { useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { Article, BureauLocation } from '../types/newspaper';

function BureauMarker({
  bureau,
  isSelected,
  onSelect,
  onOpenStory,
  onFilterByBureau,
  story,
}: {
  bureau: BureauLocation;
  isSelected: boolean;
  onSelect: () => void;
  onOpenStory?: (article: Article) => void;
  onFilterByBureau?: () => void;
  story?: Article;
}) {
  return (
    <>
      <Marker
        position={{ lat: bureau.lat, lng: bureau.lng }}
        onClick={onSelect}
        title={`${bureau.city} — ${bureau.deskFocus}`}
      />

      {isSelected && (
        <InfoWindow position={{ lat: bureau.lat, lng: bureau.lng }} onCloseClick={onSelect}>
          <div className="p-1 max-w-[240px] text-neutral-900 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#E1262D] font-bold">
              {bureau.city}, {bureau.country}
            </div>
            <p className="text-xs font-semibold text-neutral-800 leading-snug">
              {bureau.deskFocus}
            </p>
            {bureau.weatherTempC && (
              <div className="text-[11px] text-neutral-500">
                Live Desk Temp: {bureau.weatherTempC} / {bureau.weatherTempF}
              </div>
            )}
            {story && onOpenStory && (
              <button
                type="button"
                onClick={() => onOpenStory(story)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0D47FF] hover:underline cursor-pointer"
              >
                <span className="line-clamp-1">{story.title}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </button>
            )}
            {onFilterByBureau && (
              <button
                type="button"
                onClick={onFilterByBureau}
                className="block w-full mt-1 px-2.5 py-1.5 rounded bg-[#E1262D] text-white text-[11px] font-bold text-center cursor-pointer hover:opacity-90"
              >
                Filter Dispatches by {bureau.city}
              </button>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function BureauWorldMap() {
  const {
    bureaus,
    publishedArticles,
    openArticle,
    selectedBureauId,
    setSelectedBureauId,
    setActiveBureauFilterId,
    setSelectedCategory,
    setSelectedTopic,
    setSelectedTag,
    setSearchQuery,
    setActiveView,
  } = useNewspaper();
  const [infoOpenId, setInfoOpenId] = useState<string | null>(selectedBureauId || bureaus[0]?.id || null);

  const selectedBureau = bureaus.find((b) => b.id === selectedBureauId) || bureaus[0];
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  const triggerBureauFilter = (bureauId: string) => {
    setSelectedBureauId(bureauId);
    setActiveBureauFilterId(bureauId);
    setSelectedCategory('All');
    setSelectedTopic('All');
    setSelectedTag('All');
    setSearchQuery('');
    setActiveView('frontpage');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-[#E1262D] font-bold">
            Live Correspondent Network
          </span>
          <h2 className="font-display text-3xl font-bold text-neutral-900 dark:text-white mt-1">
            Global Newsroom Bureau Map
          </h2>
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md">
          Inspect active iconpostbd international bureaus, real-time Open-Meteo local weather, and dispatch filings across Europe, North America, and Asia-Pacific.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
          {bureaus.map((bureau) => {
            const active = bureau.id === selectedBureau.id;
            const matchedStory = publishedArticles.find((a) =>
              (a.locationName || a.title).toLowerCase().includes(bureau.city.toLowerCase())
            );
            return (
              <div
                key={bureau.id}
                className={`p-3.5 rounded-md border transition-colors ${
                  active
                    ? 'bg-white dark:bg-neutral-900 border-[#E1262D] shadow-sm'
                    : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBureauId(bureau.id);
                    setInfoOpenId(bureau.id);
                  }}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-display text-base font-bold text-neutral-900 dark:text-white">
                      <MapPin className={`w-4 h-4 ${active ? 'text-[#E1262D]' : 'text-neutral-400'}`} />
                      {bureau.city}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                      <CloudSun className="w-3.5 h-3.5 text-sky-500" />
                      {bureau.weatherTempC || 'Live'}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
                    {bureau.deskFocus}
                  </p>
                </button>

                <div className="mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                  {matchedStory ? (
                    <button
                      type="button"
                      onClick={() => openArticle(matchedStory)}
                      className="min-w-0 flex-1 text-left text-[11px] font-semibold text-[#0D47FF] dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span className="truncate">{matchedStory.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </button>
                  ) : (
                    <span className="text-[11px] font-mono text-neutral-400">
                      {bureau.country}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => triggerBureauFilter(bureau.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E1262D] hover:underline cursor-pointer shrink-0"
                  >
                    <Filter className="w-3 h-3" />
                    <span>Bureau Wire</span>
                  </button>
                </div>
              </div>
            );
          })}
        </aside>

        <div className="lg:col-span-8 h-[540px] rounded-md overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900">
          {apiKey ? (
            <APIProvider apiKey={apiKey}>
              <GoogleMap
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                center={{ lat: selectedBureau.lat, lng: selectedBureau.lng }}
                defaultZoom={3}
                zoom={4}
                gestureHandling="greedy"
                style={{ width: '100%', height: '100%' }}
              >
                {bureaus.map((bureau) => {
                  const matchedStory = publishedArticles.find((a) =>
                    (a.locationName || '').toLowerCase().includes(bureau.city.toLowerCase())
                  );
                  return (
                    <BureauMarker
                      key={bureau.id}
                      bureau={bureau}
                      isSelected={infoOpenId === bureau.id}
                      story={matchedStory}
                      onOpenStory={openArticle}
                      onFilterByBureau={() => triggerBureauFilter(bureau.id)}
                      onSelect={() => {
                        setSelectedBureauId(bureau.id);
                        setInfoOpenId((prev) => (prev === bureau.id ? null : bureau.id));
                      }}
                    />
                  );
                })}
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="h-full w-full p-6 sm:p-8 flex flex-col justify-between bg-[#0B0F17] text-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <Compass className="w-5 h-5 text-[#E1262D]" />
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-widest text-amber-300 font-bold">
                      {selectedBureau.country} · {selectedBureau.lat.toFixed(2)}°, {selectedBureau.lng.toFixed(2)}°
                    </div>
                    <h3 className="font-display text-2xl font-bold text-white">
                      {selectedBureau.city} Bureau Desk
                    </h3>
                  </div>
                </div>
                <div className="text-right font-mono text-xs text-sky-300 tabular-nums">
                  {selectedBureau.weatherTempC || 'Live'}
                  {selectedBureau.weatherTempF ? ` (${selectedBureau.weatherTempF})` : ''}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-auto py-4">
                {bureaus.map((b) => {
                  const active = b.id === selectedBureau.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBureauId(b.id)}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E1262D]/20 border-[#E1262D] text-white'
                          : 'bg-white/5 border-white/10 text-neutral-300 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span>{b.city}</span>
                        <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                          {b.weatherTempC || ''}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate mt-1">
                        {b.country}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-neutral-300 max-w-md">
                  {selectedBureau.deskFocus}
                </p>
                <button
                  type="button"
                  onClick={() => triggerBureauFilter(selectedBureau.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#E1262D] text-white text-xs font-bold cursor-pointer hover:opacity-90"
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Open {selectedBureau.city} Dispatches</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
