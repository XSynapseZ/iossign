import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { CertMethod, CertSourceInfo } from '../types';
import {
  SfAppleLogo,
  SfKey,
  SfLockShield,
  SfServerRack,
  SfSquareAndArrowUp,
  SfXmark,
} from './AppleIcons';

interface AppleCertModalProps {
  open: boolean;
  onClose: () => void;
  onCertReady: (cert: CertSourceInfo) => void;
}

type ModalTab = 'apple-signin' | 'anisette' | 'p12-import';

export default function AppleCertModal({ open, onClose, onCertReady }: AppleCertModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('apple-signin');
  const [appleId, setAppleId] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [showTwoFactor, setShowTwoFactor] = useState(false);
  const [usePrivateRelay, setUsePrivateRelay] = useState(false);
  const [anisetteServer, setAnisetteServer] = useState('https://ani.sidestore.io');
  const [udid, setUdid] = useState('');

  const [p12File, setP12File] = useState<File | null>(null);
  const [provFile, setProvFile] = useState<File | null>(null);
  const [p12Password, setP12Password] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
    }
  }, [open]);

  const handleAppleSubmit = async (e: FormEvent, quickRelay = false) => {
    e.preventDefault();
    setError(null);

    const targetEmail = quickRelay
      ? `privacy.${Math.random().toString(36).slice(2, 7)}@privaterelay.appleid.com`
      : appleId.trim();

    if (!targetEmail || !targetEmail.includes('@')) {
      setError('Enter a valid Apple ID email address.');
      return;
    }

    if (!quickRelay && !password && !usePrivateRelay) {
      setError('Enter your Apple ID password or choose Private Relay Sign-In.');
      return;
    }

    if (!quickRelay && showTwoFactor && twoFactorCode.trim().length < 6) {
      setError('Enter the 6-digit Apple two-factor verification code.');
      return;
    }

    setLoading(true);
    try {
      const method: CertMethod = activeTab === 'anisette' ? 'anisette' : 'apple-signin';
      const res = await fetch('/api/certs/apple-signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appleId: targetEmail,
          method,
          anisetteServer: activeTab === 'anisette' ? anisetteServer : undefined,
          udid: udid.trim() || undefined,
          displayName: quickRelay ? 'Apple Privacy Relay' : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to connect Apple certificate source.');
      }
      onCertReady(data.certificate);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate Apple certificate source.');
    } finally {
      setLoading(false);
    }
  };

  const handleImportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!p12File || !provFile) {
      setError('Select both a .p12 certificate file and a .mobileprovision profile.');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('p12', p12File);
      formData.append('mobileprovision', provFile);
      formData.append('password', p12Password);

      const res = await fetch('/api/certs/import', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to parse certificate files.');
      }
      onCertReady(data.certificate);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import certificate files.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cert-modal-title"
            className="w-full max-w-xl bg-white border border-black/[0.08] rounded-[22px] shadow-2xl overflow-hidden"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-[12px] bg-[#1d1d1f] text-white flex items-center justify-center shrink-0">
                  <SfAppleLogo className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="cert-modal-title" className="text-base font-semibold text-[#1d1d1f]">
                    Connect Certificate Source
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sign in with Apple for an ephemeral signing certificate or import a .p12 pair.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close certificate dialog"
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
              >
                <SfXmark className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-4">
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#f5f5f7] rounded-[12px]">
                {(
                  [
                    { id: 'apple-signin', label: 'Apple Sign-In' },
                    { id: 'anisette', label: 'Anisette Source' },
                    { id: 'p12-import', label: 'Import .p12' },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setError(null);
                      }}
                      className={`relative py-2 px-3 text-xs font-medium rounded-[9px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'text-[#1d1d1f]' : 'text-slate-600 hover:text-[#1d1d1f]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="certTabPill"
                          className="absolute inset-0 bg-white rounded-[9px] shadow-xs"
                          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-6">
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl"
                >
                  {error}
                </motion.div>
              )}

              <AnimatePresence mode="wait">
                {activeTab !== 'p12-import' ? (
                  <motion.form
                    key={activeTab}
                    onSubmit={(e) => handleAppleSubmit(e, false)}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-4"
                  >
                    <div className="flex items-start gap-3 p-3.5 bg-[#f5f5f7] border border-slate-200/70 rounded-xl">
                      <SfLockShield className="w-5 h-5 text-[#0071e3] shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-600 leading-relaxed">
                        <span className="font-semibold text-[#1d1d1f]">Privacy-First Ephemeral Vault:</span> Creates an
                        in-memory RSA-2048 certificate and wildcard profile with zero disk persistence. For direct
                        Safari OTA installs onto a stock iPhone without AltStore/SideStore, import an Apple-issued Ad-Hoc
                        or Distribution <span className="font-mono text-[11px]">.p12</span> under{' '}
                        <span className="font-medium text-[#1d1d1f]">Import .p12</span>.
                      </div>
                    </div>

                    {activeTab === 'apple-signin' && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.99 }}
                        disabled={loading}
                        onClick={(e) => handleAppleSubmit(e, true)}
                        className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 bg-[#1d1d1f] hover:bg-black text-white text-sm font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <SfAppleLogo className="w-4 h-4" />
                        <span>Continue with Apple (Private Relay)</span>
                      </motion.button>
                    )}

                    {activeTab === 'apple-signin' && (
                      <div className="relative flex items-center py-0.5">
                        <div className="flex-grow border-t border-slate-200" />
                        <span className="mx-3 text-xs text-slate-400">or sign in with Apple ID</span>
                        <div className="flex-grow border-t border-slate-200" />
                      </div>
                    )}

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">Apple ID Email</label>
                        <input
                          type="email"
                          value={appleId}
                          onChange={(e) => setAppleId(e.target.value)}
                          placeholder="you@icloud.com"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3] transition-all"
                        />
                      </div>

                      {!usePrivateRelay && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="App-specific or Apple ID password"
                            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3] transition-all"
                          />
                        </div>
                      )}

                      {activeTab === 'anisette' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Anisette Server URL
                            </label>
                            <div className="relative">
                              <SfServerRack className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="url"
                                value={anisetteServer}
                                onChange={(e) => setAnisetteServer(e.target.value)}
                                placeholder="https://ani.sidestore.io"
                                className="w-full pl-9 pr-3 py-2.5 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Device UDID (Optional)
                            </label>
                            <input
                              type="text"
                              value={udid}
                              onChange={(e) => setUdid(e.target.value)}
                              placeholder="00008130-001A..."
                              className="w-full px-3 py-2.5 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={showTwoFactor}
                            onChange={(e) => setShowTwoFactor(e.target.checked)}
                            className="rounded border-slate-300 text-[#0071e3] focus:ring-[#0071e3]"
                          />
                          <span>Include 6-digit 2FA code</span>
                        </label>
                        {activeTab === 'apple-signin' && (
                          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={usePrivateRelay}
                              onChange={(e) => setUsePrivateRelay(e.target.checked)}
                              className="rounded border-slate-300 text-[#0071e3] focus:ring-[#0071e3]"
                            />
                            <span>Hide password (session key)</span>
                          </label>
                        )}
                      </div>

                      {showTwoFactor && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="pt-1"
                        >
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            Apple Two-Factor Code
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={twoFactorCode}
                            onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                            placeholder="6-digit code"
                            className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
                          />
                        </motion.div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-[#1d1d1f] rounded-xl transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="px-5 py-2.5 text-sm font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {loading ? 'Generating Cert…' : 'Issue Signing Certificate'}
                      </button>
                    </div>
                  </motion.form>
                ) : (
                  <motion.form
                    key="p12-import"
                    onSubmit={handleImportSubmit}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex flex-col items-center justify-center gap-2 p-4 border border-dashed border-slate-300 hover:border-[#0071e3] rounded-xl cursor-pointer transition-colors bg-[#f5f5f7]/70">
                        <SfKey className="w-5 h-5 text-slate-600" />
                        <span className="text-xs font-medium text-[#1d1d1f] text-center truncate max-w-full">
                          {p12File ? p12File.name : 'Select .p12 Certificate'}
                        </span>
                        <input
                          type="file"
                          accept=".p12,.pfx"
                          className="hidden"
                          onChange={(e) => setP12File(e.target.files?.[0] || null)}
                        />
                      </label>

                      <label className="flex flex-col items-center justify-center gap-2 p-4 border border-dashed border-slate-300 hover:border-[#0071e3] rounded-xl cursor-pointer transition-colors bg-[#f5f5f7]/70">
                        <SfSquareAndArrowUp className="w-5 h-5 text-slate-600" />
                        <span className="text-xs font-medium text-[#1d1d1f] text-center truncate max-w-full">
                          {provFile ? provFile.name : 'Select .mobileprovision'}
                        </span>
                        <input
                          type="file"
                          accept=".mobileprovision"
                          className="hidden"
                          onChange={(e) => setProvFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">.p12 Certificate Password</label>
                      <input
                        type="password"
                        value={p12Password}
                        onChange={(e) => setP12Password(e.target.value)}
                        placeholder="Leave blank if unprotected"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0071e3]/20 focus:border-[#0071e3]"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-[#1d1d1f] rounded-xl transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="px-5 py-2.5 text-sm font-medium text-white bg-[#0071e3] hover:bg-[#0077ed] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {loading ? 'Decrypting…' : 'Verify & Load Certificate'}
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
