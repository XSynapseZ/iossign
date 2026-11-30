import { useState } from 'react';
import { motion } from 'motion/react';
import type { CertSourceInfo } from '../types';
import { formatShortDate } from './FormatUtils';
import {
  SfCheckmark,
  SfCheckmarkSeal,
  SfDocOnDoc,
  SfEye,
  SfKey,
  SfSquareAndArrowDown,
  SfTrash,
} from './AppleIcons';

interface CertWorkspaceViewProps {
  cert: CertSourceInfo | null;
  onConnectClick: () => void;
  onWipeCert: (certId: string) => void;
}

export default function CertWorkspaceView({
  cert,
  onConnectClick,
  onWipeCert,
}: CertWorkspaceViewProps) {
  const [showExportPassword, setShowExportPassword] = useState(false);
  const [copiedPwd, setCopiedPwd] = useState(false);

  const copyPassword = async () => {
    if (!cert?.exportPassword) return;
    try {
      await navigator.clipboard.writeText(cert.exportPassword);
      setCopiedPwd(true);
      setTimeout(() => setCopiedPwd(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (!cert) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-black/[0.08] rounded-[20px] p-10 sm:p-12 text-center"
      >
        <div className="w-12 h-12 rounded-[14px] bg-[#f5f5f7] text-[#1d1d1f] flex items-center justify-center mx-auto mb-4">
          <SfKey className="w-5 h-5" />
        </div>
        <h3 className="text-base font-semibold text-[#1d1d1f]">No active certificate source</h3>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Sign in with your Apple ID for a privacy-first ephemeral Personal Team certificate, connect an Anisette
          server, or import your own .p12 and .mobileprovision pair.
        </p>
        <button
          type="button"
          onClick={onConnectClick}
          className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-[#1d1d1f] hover:bg-black rounded-xl transition-colors cursor-pointer"
        >
          Connect Apple Sign-In or .p12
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
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 border-b border-slate-100">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-[12px] bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center shrink-0">
            <SfCheckmarkSeal className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#1d1d1f] truncate">{cert.commonName}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {cert.teamName} · Team {cert.teamId} · {cert.privacyMode}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onConnectClick}
            className="px-3.5 py-2 text-xs font-medium text-[#1d1d1f] bg-[#f5f5f7] hover:bg-[#ebebf0] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Switch Certificate
          </button>
          <button
            type="button"
            onClick={() => onWipeCert(cert.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <SfTrash className="w-3.5 h-3.5" />
            <span>Wipe Session Key</span>
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4 text-xs">
          <div>
            <dt className="text-slate-500">Certificate Method</dt>
            <dd className="font-medium text-[#1d1d1f] mt-1">
              {cert.method === 'apple-signin'
                ? 'Apple Sign-In (Ephemeral Personal)'
                : cert.method === 'anisette'
                  ? 'Anisette Personal Source'
                  : 'Imported PKCS#12 + Provisioning Profile'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Team Identifier</dt>
            <dd className="font-mono text-[#1d1d1f] mt-1">{cert.teamId}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Validity Window</dt>
            <dd className="tabular-nums text-[#1d1d1f] mt-1">
              {formatShortDate(cert.issuedAt)} – {formatShortDate(cert.expiresAt)} ({cert.daysRemaining}d left)
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">X.509 Serial Number</dt>
            <dd className="font-mono text-[#1d1d1f] mt-1 break-all">{cert.serialNumber}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Provisioning Scope</dt>
            <dd className="text-[#1d1d1f] mt-1 tabular-nums">
              {cert.isWildcard ? 'Wildcard (*)' : 'Explicit App ID'} · {cert.provisionedDevicesCount} registered UDIDs
            </dd>
          </div>
          {cert.appleIdMasked && (
            <div>
              <dt className="text-slate-500">Apple Identity</dt>
              <dd className="font-mono text-[#1d1d1f] mt-1">{cert.appleIdMasked}</dd>
            </div>
          )}
          <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-slate-100">
            <dt className="text-slate-500">SHA-256 Certificate Fingerprint</dt>
            <dd className="font-mono text-[11px] text-slate-800 mt-1 break-all">{cert.fingerprintSha256}</dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={`/api/certs/${cert.id}/export-p12`}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1d1d1f] bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-xl transition-colors"
            >
              <SfSquareAndArrowDown className="w-3.5 h-3.5" />
              <span>Export .p12 Archive</span>
            </a>
            <a
              href={`/api/certs/${cert.id}/export-provision`}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1d1d1f] bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-xl transition-colors"
            >
              <SfSquareAndArrowDown className="w-3.5 h-3.5" />
              <span>Export .mobileprovision</span>
            </a>
          </div>

          {cert.exportPassword && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">.p12 Export Password:</span>
              <code className="px-2.5 py-1 font-mono text-[#1d1d1f] bg-[#f5f5f7] border border-slate-200/80 rounded-lg">
                {showExportPassword ? cert.exportPassword : '••••••••••••'}
              </code>
              <button
                type="button"
                onClick={() => setShowExportPassword((v) => !v)}
                aria-label="Toggle .p12 password visibility"
                className="p-1.5 text-slate-600 hover:text-[#1d1d1f] hover:bg-[#f5f5f7] rounded-lg transition-colors cursor-pointer"
              >
                <SfEye className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={copyPassword}
                aria-label="Copy .p12 password"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 bg-white border border-slate-200 hover:bg-[#f5f5f7] rounded-lg transition-colors cursor-pointer"
              >
                {copiedPwd ? (
                  <SfCheckmark className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <SfDocOnDoc className="w-3.5 h-3.5" />
                )}
                <span>{copiedPwd ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
