import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import type { CertSourceInfo, RepoAppEntry, RepoSourceData } from '../types';
import { formatBytes } from './FormatUtils';
import {
  SfArrowClockwise,
  SfArrowUpRight,
  SfCheckmark,
  SfDocOnDoc,
  SfGlobe,
  SfSquareAndArrowDown,
} from './AppleIcons';

interface RepoSourcesViewProps {
  cert: CertSourceInfo | null;
  sourceData: RepoSourceData | null;
  onSourceLoaded: (source: RepoSourceData) => void;
  pullingBundleId: string | null;
  pullError: string | null;
  onPullApp: (entry: RepoAppEntry) => void;
  onRequireCert: () => void;
}

const PRESET_SOURCES = [
  { label: 'AltStore Official', url: 'https://apps.altstore.io' },
  { label: 'SideStore Community', url: 'https://community-apps.sidestore.io/sidecommunity.json' },
];

export default function RepoSourcesView({
  cert,
  sourceData,
  onSourceLoaded,
  pullingBundleId,
  pullError,
  onPullApp,
  onRequireCert,
}: RepoSourcesViewProps) {
  const [sourceUrl, setSourceUrl] = useState(sourceData?.sourceURL || PRESET_SOURCES[0].url);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedFeed, setCopiedFeed] = useState(false);

  const personalFeedUrl = cert ? `${window.location.origin}/api/source/${cert.id}/apps.json` : null;

  const fetchSource = async (urlToLoad: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/sources/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToLoad }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch source JSON.');
      onSourceLoaded(data.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load external source.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    fetchSource(sourceUrl);
  };

  const copyPersonalFeed = async () => {
    if (!personalFeedUrl) return;
    await navigator.clipboard.writeText(personalFeedUrl);
    setCopiedFeed(true);
    setTimeout(() => setCopiedFeed(false), 1800);
  };

  const combinedError = error || pullError;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-black/[0.08] rounded-[20px] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#1d1d1f]">Your JimengSign Source Feed</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-xl">
              Every .ipa you sign is automatically published to a private AltStore &amp; SideStore v2 JSON feed tied to
              your active certificate session.
            </p>
          </div>
          {!cert && (
            <button
              type="button"
              onClick={onRequireCert}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Connect Certificate Source
            </button>
          )}
        </div>

        {personalFeedUrl && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-[240px] px-3.5 py-2.5 text-xs font-mono text-[#1d1d1f] bg-[#f5f5f7] border border-slate-200/80 rounded-xl truncate">
              {personalFeedUrl}
            </code>
            <button
              type="button"
              onClick={copyPersonalFeed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedFeed ? <SfCheckmark className="w-3.5 h-3.5 text-emerald-600" /> : <SfDocOnDoc className="w-3.5 h-3.5" />}
              <span>{copiedFeed ? 'Copied' : 'Copy Source URL'}</span>
            </button>
            <a
              href={`altstore://source?url=${encodeURIComponent(personalFeedUrl)}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-white bg-[#1d1d1f] hover:bg-black rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <SfArrowUpRight className="w-3.5 h-3.5" />
              <span>Add to AltStore</span>
            </a>
            <a
              href={`sidestore://source?url=${encodeURIComponent(personalFeedUrl)}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#1d1d1f] bg-[#f5f5f7] hover:bg-[#ebebf0] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <SfArrowUpRight className="w-3.5 h-3.5" />
              <span>Add to SideStore</span>
            </a>
          </div>
        )}
      </div>

      <div className="bg-white border border-black/[0.08] rounded-[20px] p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-[#1d1d1f]">Import from AltStore / SideStore Source</h3>
          <p className="text-xs text-slate-500 mt-1">
            Load any public AltStore or SideStore repository JSON to inspect apps and pull their .ipa directly into the
            signer.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <SfGlobe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://apps.altstore.io"
              className="w-full pl-10 pr-4 py-2.5 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-xl transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loading && <SfArrowClockwise className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? 'Fetching…' : 'Load Source'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Presets:</span>
          {PRESET_SOURCES.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => {
                setSourceUrl(preset.url);
                fetchSource(preset.url);
              }}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-[#f5f5f7] hover:bg-[#ebebf0] rounded-lg transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {combinedError && (
          <div className="px-4 py-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
            {combinedError}
          </div>
        )}

        {sourceData && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="pt-4 border-t border-slate-100 space-y-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-[#1d1d1f]">{sourceData.name}</h4>
                {sourceData.subtitle && <p className="text-xs text-slate-500">{sourceData.subtitle}</p>}
              </div>
              <span className="text-xs text-slate-500 tabular-nums">{sourceData.apps.length} apps</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sourceData.apps.map((app) => (
                <div
                  key={`${app.bundleIdentifier}-${app.name}`}
                  className="flex items-center justify-between gap-3 p-3.5 border border-slate-200/80 rounded-xl hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {app.iconURL ? (
                      <img
                        src={app.iconURL}
                        alt={app.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-[10px] border border-slate-200/80 object-cover shrink-0 bg-[#f5f5f7]"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-[10px] bg-[#f5f5f7] text-slate-700 font-semibold flex items-center justify-center shrink-0">
                        {app.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1d1d1f] truncate">{app.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {app.developerName || app.bundleIdentifier}
                        {app.version ? ` · v${app.version}` : ''}
                        {app.size ? ` · ${formatBytes(app.size)}` : ''}
                      </p>
                    </div>
                  </div>

                  {app.downloadURL && (
                    <button
                      type="button"
                      disabled={pullingBundleId === app.bundleIdentifier}
                      onClick={() => onPullApp(app)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] bg-[#f5f5f7] hover:bg-[#ebebf0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {pullingBundleId === app.bundleIdentifier ? (
                        <SfArrowClockwise className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <SfSquareAndArrowDown className="w-3.5 h-3.5" />
                      )}
                      <span>{pullingBundleId === app.bundleIdentifier ? 'Pulling…' : 'Load & Sign'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
