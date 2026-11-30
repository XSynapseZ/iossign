import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { SignedAppRecord } from '../types';
import { formatBytes, formatShortDate } from './FormatUtils';
import {
  SfArrowClockwise,
  SfArrowUpRight,
  SfCheckmark,
  SfCheckmarkCircle,
  SfDocOnDoc,
  SfDocText,
  SfExclamationTriangle,
  SfGlobe,
  SfIphone,
  SfQrcode,
  SfSquareAndArrowDown,
} from './AppleIcons';

interface DirectInstallCardProps {
  signedApp: SignedAppRecord;
  onSignAnother: () => void;
  onUpdateUrls?: (signedId: string, updated: { manifestUrl: string; itmsUrl: string; qrDataUrl: string }) => void;
}

interface ReachabilityStatus {
  checking: boolean;
  reachable: boolean;
  reason: string;
}

export default function DirectInstallCard({
  signedApp,
  onSignAnother,
  onUpdateUrls,
}: DirectInstallCardProps) {
  const [copiedField, setCopiedField] = useState<'itms' | 'manifest' | null>(null);
  const [showManifestXml, setShowManifestXml] = useState(false);
  const [manifestXml, setManifestXml] = useState<string | null>(null);

  const [customHost, setCustomHost] = useState('');
  const [activeItmsUrl, setActiveItmsUrl] = useState(signedApp.itmsUrl);
  const [activeManifestUrl, setActiveManifestUrl] = useState(signedApp.manifestUrl);
  const [activeQrUrl, setActiveQrUrl] = useState(signedApp.qrDataUrl);
  const [reachability, setReachability] = useState<ReachabilityStatus>({
    checking: true,
    reachable: true,
    reason: 'Checking public OTA reachability…',
  });

  const probeReachability = async (baseUrlOverride?: string) => {
    setReachability({ checking: true, reachable: true, reason: 'Checking public OTA reachability…' });
    try {
      const q = baseUrlOverride ? `?baseUrl=${encodeURIComponent(baseUrlOverride)}` : '';
      const res = await fetch(`/api/apps/${signedApp.signedId}/reachability${q}`);
      const data = await res.json();
      if (data.itmsUrl && data.manifestUrl && data.qrDataUrl) {
        setActiveItmsUrl(data.itmsUrl);
        setActiveManifestUrl(data.manifestUrl);
        setActiveQrUrl(data.qrDataUrl);
        if (baseUrlOverride && onUpdateUrls) {
          onUpdateUrls(signedApp.signedId, {
            manifestUrl: data.manifestUrl,
            itmsUrl: data.itmsUrl,
            qrDataUrl: data.qrDataUrl,
          });
        }
      }
      setReachability({
        checking: false,
        reachable: Boolean(data.reachable),
        reason: data.reason || 'Checked OTA endpoint.',
      });
    } catch {
      setReachability({
        checking: false,
        reachable: false,
        reason: 'Could not verify OTA manifest reachability.',
      });
    }
  };

  useEffect(() => {
    setActiveItmsUrl(signedApp.itmsUrl);
    setActiveManifestUrl(signedApp.manifestUrl);
    setActiveQrUrl(signedApp.qrDataUrl);
    setManifestXml(null);
    setShowManifestXml(false);
    probeReachability();
  }, [signedApp.signedId]);

  const copyText = async (text: string, field: 'itms' | 'manifest') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const toggleManifestPreview = async () => {
    const next = !showManifestXml;
    setShowManifestXml(next);
    if (next && !manifestXml) {
      try {
        const res = await fetch(`/api/apps/${signedApp.signedId}/manifest.plist`);
        const xml = await res.text();
        setManifestXml(xml);
      } catch {
        setManifestXml('Unable to load manifest.plist preview.');
      }
    }
  };

  const handleApplyHost = (e: FormEvent) => {
    e.preventDefault();
    probeReachability(customHost.trim());
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white border border-black/[0.08] rounded-[20px] overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {signedApp.iconUrl ? (
            <img
              src={signedApp.iconUrl}
              alt={`${signedApp.appName} icon`}
              className="w-14 h-14 rounded-[14px] border border-slate-200/80 object-cover shrink-0 bg-[#f5f5f7]"
            />
          ) : (
            <div className="w-14 h-14 rounded-[14px] border border-slate-200/80 bg-[#1d1d1f] flex items-center justify-center text-lg font-semibold text-white shrink-0">
              {signedApp.appName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-[#1d1d1f] truncate">{signedApp.appName}</h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
              <span className="text-emerald-700 font-medium">Signed with zsign</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700 truncate">{signedApp.bundleId}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">v{signedApp.version}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatBytes(signedApp.fileSize)}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignAnother}
          className="px-3.5 py-2 text-xs font-medium text-[#1d1d1f] bg-[#f5f5f7] hover:bg-[#ebebf0] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Sign Another .ipa
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        <div className="lg:col-span-8 p-6 space-y-6">
          {!reachability.checking && (
            <div
              className={`p-4 rounded-xl border text-xs space-y-3 ${
                reachability.reachable
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50/80 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {reachability.reachable ? (
                  <SfCheckmarkCircle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <SfExclamationTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 flex-1">
                  <p className="font-semibold">
                    {reachability.reachable
                      ? 'OTA Manifest Ready for iOS iTunes Daemon'
                      : 'Why “Open in iTunes” stays silent in Private Preview'}
                  </p>
                  <p className="leading-relaxed opacity-90">{reachability.reason}</p>
                  {!reachability.reachable && (
                    <p className="leading-relaxed opacity-90">
                      You can still tap <strong>Download Signed .ipa</strong> below to install directly via Files,
                      AirDrop, SideStore, or AltStore—or publish the app publicly and paste its public HTTPS URL below.
                    </p>
                  )}
                </div>
              </div>

              <form onSubmit={handleApplyHost} className="flex flex-wrap items-center gap-2 pt-1">
                <div className="relative flex-1 min-w-[220px]">
                  <SfGlobe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={customHost}
                    onChange={(e) => setCustomHost(e.target.value)}
                    placeholder="Public HTTPS host URL (optional, e.g. https://your-public-host)"
                    className="w-full pl-8 pr-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg text-[#1d1d1f] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1d1d1f] bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <SfArrowClockwise className="w-3.5 h-3.5" />
                  <span>Update OTA Host</span>
                </button>
              </form>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <motion.a
              whileTap={{ scale: 0.98 }}
              href={activeItmsUrl}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <SfIphone className="w-4 h-4" />
              <span>Direct Install on iPhone</span>
            </motion.a>

            <a
              href={signedApp.downloadUrl}
              download
              className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-[#1d1d1f] bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <SfSquareAndArrowDown className="w-4 h-4" />
              <span>Download Signed .ipa</span>
            </a>

            <a
              href={signedApp.altStoreUrl}
              className="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium text-slate-700 bg-[#f5f5f7] hover:bg-[#ebebf0] border border-slate-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <SfArrowUpRight className="w-3.5 h-3.5" />
              <span>Open in AltStore</span>
            </a>

            <a
              href={signedApp.sideStoreUrl}
              className="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium text-slate-700 bg-[#f5f5f7] hover:bg-[#ebebf0] border border-slate-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <SfArrowUpRight className="w-3.5 h-3.5" />
              <span>Open in SideStore</span>
            </a>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <span className="block text-xs font-medium text-slate-600 mb-1">OTA Install URI (itms-services://)</span>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 text-xs font-mono text-[#1d1d1f] bg-[#f5f5f7] border border-slate-200/80 rounded-xl truncate">
                  {activeItmsUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(activeItmsUrl, 'itms')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedField === 'itms' ? (
                    <SfCheckmark className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <SfDocOnDoc className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'itms' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-1">OTA Manifest Endpoint</span>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 text-xs font-mono text-[#1d1d1f] bg-[#f5f5f7] border border-slate-200/80 rounded-xl truncate">
                  {activeManifestUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(activeManifestUrl, 'manifest')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedField === 'manifest' ? (
                    <SfCheckmark className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <SfDocOnDoc className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'manifest' ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleManifestPreview}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SfDocText className="w-3.5 h-3.5" />
                  <span>{showManifestXml ? 'Hide XML' : 'Inspect XML'}</span>
                </button>
              </div>
            </div>
          </div>

          <AnimatePresence>
            {showManifestXml && (
              <motion.pre
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-4 text-[11px] font-mono text-[#1d1d1f] bg-[#f5f5f7] border border-slate-200 rounded-xl overflow-x-auto max-h-60"
              >
                {manifestXml || 'Loading manifest.plist…'}
              </motion.pre>
            )}
          </AnimatePresence>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100 text-xs">
            <div>
              <dt className="text-slate-500">Certificate</dt>
              <dd className="font-medium text-[#1d1d1f] truncate mt-0.5">{signedApp.certLabel}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Team ID</dt>
              <dd className="font-mono text-[#1d1d1f] mt-0.5">{signedApp.teamId}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Signed Resources</dt>
              <dd className="font-mono tabular-nums text-[#1d1d1f] mt-0.5">{signedApp.codeResourcesCount} files</dd>
            </div>
            <div>
              <dt className="text-slate-500">Profile Expires</dt>
              <dd className="tabular-nums text-[#1d1d1f] mt-0.5">{formatShortDate(signedApp.expiresAt)}</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-4 p-6 flex flex-col items-center justify-center text-center bg-[#f5f5f7]/60 space-y-4">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <SfQrcode className="w-3.5 h-3.5 text-[#0071e3]" />
            <span>Scan with iPhone Camera</span>
          </div>
          <div className="p-3 bg-white border border-black/[0.08] rounded-2xl">
            <img
              src={activeQrUrl}
              alt={`Direct install QR code for ${signedApp.appName}`}
              className="w-44 h-44 object-contain"
            />
          </div>
          <p className="text-xs text-slate-500 max-w-[230px] leading-relaxed">
            Point your iOS Camera at this QR code to open the direct install prompt in Safari.
          </p>
        </div>
      </div>
    </motion.div>
  );
}
