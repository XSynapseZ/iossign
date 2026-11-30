import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { SignedAppRecord } from '../types';
import { formatBytes, formatShortDate } from './FormatUtils';
import {
  SfIphone,
  SfMagnifyingGlass,
  SfQrcode,
  SfSquareAndArrowDown,
  SfSquareStack,
  SfTrash,
} from './AppleIcons';

interface SignedLibraryProps {
  items: SignedAppRecord[];
  onSelectApp: (app: SignedAppRecord) => void;
  onDeleteApp: (signedId: string) => void;
  onGoToSigner: () => void;
}

export default function SignedLibrary({
  items,
  onSelectApp,
  onDeleteApp,
  onGoToSigner,
}: SignedLibraryProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.appName.toLowerCase().includes(q) ||
        item.bundleId.toLowerCase().includes(q) ||
        item.teamId.toLowerCase().includes(q),
    );
  }, [items, query]);

  if (items.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-black/[0.08] rounded-[20px] p-12 text-center"
      >
        <div className="w-12 h-12 rounded-[14px] bg-[#f5f5f7] text-[#1d1d1f] flex items-center justify-center mx-auto mb-4">
          <SfSquareStack className="w-5 h-5" />
        </div>
        <h3 className="text-base font-semibold text-[#1d1d1f]">No signed .ipa builds yet</h3>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Upload an .ipa in the Signer workspace to inspect its Info.plist, embed your Apple certificate source, and
          publish an OTA install link.
        </p>
        <button
          type="button"
          onClick={onGoToSigner}
          className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-xl transition-colors cursor-pointer"
        >
          Go to IPA Signer
        </button>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white border border-black/[0.08] rounded-[20px] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-[#1d1d1f]">Signed Builds</h3>
          <p className="text-xs text-slate-500 tabular-nums">
            {items.length} {items.length === 1 ? 'package' : 'packages'} hosted for OTA direct install
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <SfMagnifyingGlass className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or bundle ID…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#f5f5f7] border border-slate-200/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
              <th className="py-3 px-6">Application</th>
              <th className="py-3 px-4">Bundle Identifier</th>
              <th className="py-3 px-4">Version</th>
              <th className="py-3 px-4 text-right">Size</th>
              <th className="py-3 px-4">Expires</th>
              <th className="py-3 px-6 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filtered.map((item) => (
              <tr key={item.signedId} className="hover:bg-[#f5f5f7]/60 transition-colors">
                <td className="py-3 px-6">
                  <div className="flex items-center gap-3 min-w-0">
                    {item.iconUrl ? (
                      <img
                        src={item.iconUrl}
                        alt={item.appName}
                        className="w-9 h-9 rounded-[10px] border border-slate-200/80 object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-[10px] bg-[#1d1d1f] text-white font-semibold flex items-center justify-center shrink-0">
                        {item.appName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[#1d1d1f] truncate">{item.appName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.certLabel}</p>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4 font-mono text-slate-700">{item.bundleId}</td>
                <td className="py-3 px-4 font-mono tabular-nums text-slate-700">v{item.version}</td>
                <td className="py-3 px-4 font-mono tabular-nums text-slate-700 text-right">
                  {formatBytes(item.fileSize)}
                </td>
                <td className="py-3 px-4 tabular-nums text-slate-600">{formatShortDate(item.expiresAt)}</td>
                <td className="py-3 px-6">
                  <div className="flex items-center justify-end gap-1.5">
                    <a
                      href={item.itmsUrl}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <SfIphone className="w-3.5 h-3.5" />
                      <span>Install</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => onSelectApp(item)}
                      title="View QR & Manifest"
                      className="p-1.5 text-slate-600 hover:text-[#1d1d1f] hover:bg-[#f5f5f7] rounded-lg transition-colors cursor-pointer"
                    >
                      <SfQrcode className="w-4 h-4" />
                    </button>
                    <a
                      href={item.downloadUrl}
                      title="Download .ipa"
                      className="p-1.5 text-slate-600 hover:text-[#1d1d1f] hover:bg-[#f5f5f7] rounded-lg transition-colors"
                    >
                      <SfSquareAndArrowDown className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeleteApp(item.signedId)}
                      title="Delete build"
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <SfTrash className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
