import { useState } from 'react';
import { motion } from 'motion/react';
import type { CertSourceInfo, ParsedIpaInfo, SigningOptions } from '../types';
import { formatBytes } from './FormatUtils';
import {
  SfCheckmarkCircle,
  SfChevronLeft,
  SfIphone,
  SfLockShield,
  SfSignature,
} from './AppleIcons';

interface AppInspectorPanelProps {
  ipa: ParsedIpaInfo;
  cert: CertSourceInfo | null;
  onRequireCert: () => void;
  onSign: (options: SigningOptions) => Promise<void>;
  onReset: () => void;
  signing: boolean;
}

export default function AppInspectorPanel({
  ipa,
  cert,
  onRequireCert,
  onSign,
  onReset,
  signing,
}: AppInspectorPanelProps) {
  const [customAppName, setCustomAppName] = useState(ipa.appName);
  const [customBundleId, setCustomBundleId] = useState(ipa.bundleId);
  const [customVersion, setCustomVersion] = useState(ipa.version);
  const [removePlugIns, setRemovePlugIns] = useState(ipa.pluginsCount > 0);
  const [enableFileSharing, setEnableFileSharing] = useState(true);
  const [enableDocumentsInPlace, setEnableDocumentsInPlace] = useState(true);

  const handleSubmit = async () => {
    if (!cert) {
      onRequireCert();
      return;
    }
    await onSign({
      customAppName,
      customBundleId,
      customVersion,
      removePlugIns,
      enableFileSharing,
      enableDocumentsInPlace,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white border border-black/[0.08] rounded-[20px] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 border-b border-slate-100">
        <div className="flex items-center gap-4 min-w-0">
          {ipa.iconUrl ? (
            <img
              src={ipa.iconUrl}
              alt={`${ipa.appName} icon`}
              className="w-14 h-14 rounded-[14px] border border-slate-200/80 object-cover shrink-0 bg-[#f5f5f7]"
            />
          ) : (
            <div className="w-14 h-14 rounded-[14px] border border-slate-200/80 bg-[#1d1d1f] flex items-center justify-center text-lg font-semibold text-white shrink-0">
              {ipa.appName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-[#1d1d1f] truncate">{customAppName || ipa.appName}</h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
              <span className="font-mono text-slate-700 truncate">{customBundleId || ipa.bundleId}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">v{customVersion || ipa.version} ({ipa.build})</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatBytes(ipa.fileSize)}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-[#1d1d1f] hover:bg-[#f5f5f7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SfChevronLeft className="w-3.5 h-3.5" />
          <span>Choose Another .ipa</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        <div className="lg:col-span-5 p-6 space-y-5">
          <div>
            <h4 className="text-xs font-semibold text-[#1d1d1f] tracking-wide mb-2.5">
              Extracted Bundle Inspection
            </h4>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Archive File</dt>
                <dd className="font-mono text-[#1d1d1f] truncate max-w-[200px]">{ipa.fileName}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Executable</dt>
                <dd className="font-mono text-[#1d1d1f]">{ipa.executable}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Minimum iOS</dt>
                <dd className="font-mono tabular-nums text-[#1d1d1f]">iOS {ipa.minOS}+</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Target Devices</dt>
                <dd className="text-[#1d1d1f] font-medium">{ipa.deviceFamilies.join(' · ')}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">App Extensions</dt>
                <dd className="font-mono tabular-nums text-[#1d1d1f]">
                  {ipa.pluginsCount} {ipa.pluginsCount === 1 ? 'PlugIn' : 'PlugIns'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Incoming Signature</dt>
                <dd className="text-[#1d1d1f] font-medium">
                  {ipa.hasExistingSignature ? 'Present (zsign re-sign)' : 'Unsigned archive'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Active Certificate Source</span>
              {cert ? (
                <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                  <SfCheckmarkCircle className="w-3.5 h-3.5" />
                  Ready
                </span>
              ) : (
                <span className="text-amber-700 font-medium">Not connected</span>
              )}
            </div>
            {cert ? (
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-medium text-[#1d1d1f] truncate">{cert.commonName}</p>
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Team {cert.teamId} · {cert.daysRemaining}d remaining · {cert.privacyMode}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequireCert}
                className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#0071e3] hover:text-[#0077ed] cursor-pointer"
              >
                <SfLockShield className="w-3.5 h-3.5" />
                <span>Sign in with Apple or import .p12 certificate</span>
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 p-6 space-y-5">
          <div>
            <h4 className="text-xs font-semibold text-[#1d1d1f] tracking-wide mb-3">
              Signing &amp; Bundle Options
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Display Name</label>
                <input
                  type="text"
                  value={customAppName}
                  onChange={(e) => setCustomAppName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Version String</label>
                <input
                  type="text"
                  value={customVersion}
                  onChange={(e) => setCustomVersion(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Bundle Identifier (customize to sideload duplicate apps)
                </label>
                <input
                  type="text"
                  value={customBundleId}
                  onChange={(e) => setCustomBundleId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label className="flex items-start gap-3 py-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={removePlugIns}
                onChange={(e) => setRemovePlugIns(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#0071e3] focus:ring-[#0071e3]"
              />
              <div className="text-xs">
                <p className="font-medium text-[#1d1d1f]">
                  Strip PlugIns &amp; App Extensions ({ipa.pluginsCount} detected)
                </p>
                <p className="text-slate-500">
                  Recommended for free 7-day Apple ID certificates to conserve your 3-App-ID limit.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 py-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableFileSharing}
                onChange={(e) => setEnableFileSharing(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#0071e3] focus:ring-[#0071e3]"
              />
              <div className="text-xs">
                <p className="font-medium text-[#1d1d1f]">Enable Files App Access (UIFileSharingEnabled)</p>
                <p className="text-slate-500">Expose app Documents directory inside iOS Files.</p>
              </div>
            </label>

            <label className="flex items-start gap-3 py-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableDocumentsInPlace}
                onChange={(e) => setEnableDocumentsInPlace(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#0071e3] focus:ring-[#0071e3]"
              />
              <div className="text-xs">
                <p className="font-medium text-[#1d1d1f]">Supports Opening Documents in Place</p>
                <p className="text-slate-500">Allows external document providers to open files without copying.</p>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <SfSignature className="w-4 h-4 text-slate-400" />
              <span>Signs Mach-O with zsign &amp; generates OTA manifest.plist</span>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              disabled={signing}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-xl transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <SfIphone className="w-4 h-4" />
              <span>
                {signing
                  ? 'Signing with zsign…'
                  : cert
                    ? 'Sign & Generate Direct Install'
                    : 'Connect Apple Sign-In & Sign'}
              </span>
            </motion.button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
