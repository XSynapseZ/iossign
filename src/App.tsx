import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type {
  CertSourceInfo,
  ParsedIpaInfo,
  RepoAppEntry,
  RepoSourceData,
  SignedAppRecord,
  SigningOptions,
} from './types';
import Logo from './components/Logo';
import AppleCertModal from './components/AppleCertModal';
import IpaDropzone, { type UploadJobState } from './components/IpaDropzone';
import AppInspectorPanel from './components/AppInspectorPanel';
import DirectInstallCard from './components/DirectInstallCard';
import SignedLibrary from './components/SignedLibrary';
import RepoSourcesView from './components/RepoSourcesView';
import CertWorkspaceView from './components/CertWorkspaceView';
import {
  SfAppleLogo,
  SfArrowClockwise,
  SfCheckmarkCircle,
  SfCheckmarkSeal,
  SfChevronRight,
  SfGlobe,
  SfKey,
  SfSignature,
  SfSquareStack,
} from './components/AppleIcons';

type ActiveSection = 'signer' | 'builds' | 'sources' | 'certificates';

const CHUNK_SIZE = 4 * 1024 * 1024;
const LS_CERT_KEY = 'jimengsign_cert_id';
const LS_SIGNED_KEY = 'jimengsign_signed_ids';

async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export default function App() {
  const [section, setSection] = useState<ActiveSection>('signer');
  const [cert, setCert] = useState<CertSourceInfo | null>(null);
  const [certModalOpen, setCertModalOpen] = useState(false);

  const [inspectedIpa, setInspectedIpa] = useState<ParsedIpaInfo | null>(null);
  const [activeSignedApp, setActiveSignedApp] = useState<SignedAppRecord | null>(null);
  const [signedHistory, setSignedHistory] = useState<SignedAppRecord[]>([]);
  const [signing, setSigning] = useState(false);
  const [signingError, setSigningError] = useState<string | null>(null);

  const [sourceData, setSourceData] = useState<RepoSourceData | null>(null);
  const [pullingBundleId, setPullingBundleId] = useState<string | null>(null);
  const [pullingAppName, setPullingAppName] = useState<string | null>(null);
  const [pullError, setPullError] = useState<string | null>(null);

  const [uploadJob, setUploadJob] = useState<UploadJobState>({
    active: false,
    statusLabel: 'Uploading .ipa',
    progress: 0,
    fileName: null,
    fileSize: 0,
    error: null,
  });

  // Restore active cert & signed builds across browser reloads
  useEffect(() => {
    const savedCertId = localStorage.getItem(LS_CERT_KEY);
    const savedSignedRaw = localStorage.getItem(LS_SIGNED_KEY);
    let savedSignedIds: string[] = [];
    try {
      if (savedSignedRaw) savedSignedIds = JSON.parse(savedSignedRaw) as string[];
    } catch {
      savedSignedIds = [];
    }

    if (!savedCertId && savedSignedIds.length === 0) return;

    fetch('/api/workspace/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ certId: savedCertId, signedIds: savedSignedIds }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.certificate) setCert(data.certificate);
        else if (savedCertId) localStorage.removeItem(LS_CERT_KEY);
        if (Array.isArray(data.signedApps) && data.signedApps.length > 0) {
          setSignedHistory(data.signedApps);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cert?.id) localStorage.setItem(LS_CERT_KEY, cert.id);
    else localStorage.removeItem(LS_CERT_KEY);
  }, [cert]);

  useEffect(() => {
    localStorage.setItem(LS_SIGNED_KEY, JSON.stringify(signedHistory.map((s) => s.signedId)));
  }, [signedHistory]);

  const handleStartUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.ipa')) {
      setUploadJob({
        active: false,
        statusLabel: 'Uploading .ipa',
        progress: 0,
        fileName: null,
        fileSize: 0,
        error: 'Please choose a valid .ipa iOS application archive.',
      });
      return;
    }

    setSigningError(null);
    setUploadJob({
      active: true,
      statusLabel: 'Uploading .ipa',
      progress: 0,
      fileName: file.name,
      fileSize: file.size,
      error: null,
    });

    try {
      const initRes = await fetch('/api/ipa/upload/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ fileName: file.name, fileSize: file.size }),
      });
      const initData = await parseJsonSafe(initRes);
      if (!initRes.ok || !initData?.uploadId) {
        throw new Error(
          (typeof initData?.error === 'string' && initData.error) ||
            `Server rejected upload initialization (HTTP ${initRes.status}).`,
        );
      }

      const uploadId = String(initData.uploadId);
      let offset = 0;

      while (offset < file.size) {
        const nextEnd = Math.min(file.size, offset + CHUNK_SIZE);
        const slice = file.slice(offset, nextEnd);
        const chunkRes = await fetch('/api/ipa/upload/chunk', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-upload-id': uploadId,
            'x-chunk-offset': String(offset),
          },
          body: slice,
        });

        const chunkData = await parseJsonSafe(chunkRes);
        if (!chunkRes.ok) {
          throw new Error(
            (typeof chunkData?.error === 'string' && chunkData.error) ||
              `Chunk upload failed (HTTP ${chunkRes.status}).`,
          );
        }

        offset = nextEnd;
        const pct = Math.min(95, Math.round((offset / file.size) * 95));
        setUploadJob((prev) => ({ ...prev, progress: pct }));
      }

      setUploadJob((prev) => ({ ...prev, statusLabel: 'Inspecting Info.plist & icons' }));
      const completeRes = await fetch('/api/ipa/upload/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ uploadId }),
      });

      const completeData = await parseJsonSafe(completeRes);
      if (!completeRes.ok || !completeData?.ipa) {
        throw new Error(
          (typeof completeData?.error === 'string' && completeData.error) ||
            `IPA inspection failed (HTTP ${completeRes.status}).`,
        );
      }

      setInspectedIpa(completeData.ipa as unknown as ParsedIpaInfo);
      setActiveSignedApp(null);
      setUploadJob({
        active: false,
        statusLabel: 'Done',
        progress: 100,
        fileName: null,
        fileSize: 0,
        error: null,
      });
    } catch (err) {
      setUploadJob((prev) => ({
        ...prev,
        active: false,
        error: err instanceof Error ? err.message : 'Unable to upload and inspect .ipa archive.',
      }));
    }
  };

  const handleLoadSample = async () => {
    setSigningError(null);
    setUploadJob({
      active: true,
      statusLabel: 'Inspecting sample .ipa',
      progress: 80,
      fileName: 'JimengDemo-2.4.0.ipa',
      fileSize: 0,
      error: null,
    });
    try {
      const res = await fetch('/api/ipa/sample', { method: 'POST', credentials: 'same-origin' });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.ipa) {
        throw new Error(
          (typeof data?.error === 'string' && data.error) || `Failed to load sample IPA (HTTP ${res.status}).`,
        );
      }
      setInspectedIpa(data.ipa as unknown as ParsedIpaInfo);
      setActiveSignedApp(null);
      setUploadJob({
        active: false,
        statusLabel: 'Done',
        progress: 100,
        fileName: null,
        fileSize: 0,
        error: null,
      });
    } catch (err) {
      setUploadJob((prev) => ({
        ...prev,
        active: false,
        error: err instanceof Error ? err.message : 'Unable to generate sample IPA.',
      }));
    }
  };

  const handlePullRepoApp = async (entry: RepoAppEntry) => {
    if (!entry.downloadURL) return;
    setPullError(null);
    setPullingBundleId(entry.bundleIdentifier);
    setPullingAppName(entry.name);
    try {
      const res = await fetch('/api/ipa/from-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: entry.downloadURL,
          fileName: `${entry.name.replace(/\s+/g, '')}.ipa`,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.ipa) {
        throw new Error(
          (typeof data?.error === 'string' && data.error) || 'Unable to download .ipa from source.',
        );
      }
      setInspectedIpa(data.ipa as unknown as ParsedIpaInfo);
      setActiveSignedApp(null);
      setSection('signer');
    } catch (err) {
      setPullError(err instanceof Error ? err.message : 'Could not fetch remote .ipa.');
    } finally {
      setPullingBundleId(null);
      setPullingAppName(null);
    }
  };

  const handleSignIpa = async (options: SigningOptions) => {
    if (!inspectedIpa) return;
    if (!cert) {
      setCertModalOpen(true);
      return;
    }

    setSigning(true);
    setSigningError(null);
    try {
      const res = await fetch(`/api/apps/${inspectedIpa.ipaId}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ certId: cert.id, options }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.signedApp) {
        throw new Error(
          (typeof data?.error === 'string' && data.error) || 'Failed to sign .ipa package.',
        );
      }

      const signed = data.signedApp as unknown as SignedAppRecord;
      setActiveSignedApp(signed);
      setSignedHistory((prev) => [signed, ...prev]);
    } catch (err) {
      setSigningError(err instanceof Error ? err.message : 'Signing failed.');
    } finally {
      setSigning(false);
    }
  };

  const handleUpdateSignedUrls = (
    signedId: string,
    updated: { manifestUrl: string; itmsUrl: string; qrDataUrl: string },
  ) => {
    setSignedHistory((prev) =>
      prev.map((item) => (item.signedId === signedId ? { ...item, ...updated } : item)),
    );
    setActiveSignedApp((prev) => (prev?.signedId === signedId ? { ...prev, ...updated } : prev));
  };

  const handleDeleteSigned = async (signedId: string) => {
    await fetch(`/api/apps/${signedId}`, { method: 'DELETE' });
    setSignedHistory((prev) => prev.filter((item) => item.signedId !== signedId));
    if (activeSignedApp?.signedId === signedId) {
      setActiveSignedApp(null);
    }
  };

  const handleWipeCert = async (certId: string) => {
    await fetch(`/api/certs/${certId}`, { method: 'DELETE' });
    setCert(null);
  };

  const navItems: Array<{
    id: ActiveSection;
    label: string;
    icon: typeof SfSignature;
  }> = [
    { id: 'signer', label: 'Signer', icon: SfSignature },
    {
      id: 'builds',
      label: signedHistory.length > 0 ? `Builds (${signedHistory.length})` : 'Builds',
      icon: SfSquareStack,
    },
    { id: 'sources', label: 'Sources', icon: SfGlobe },
    { id: 'certificates', label: 'Certificates', icon: SfKey },
  ];

  const stepOneDone = Boolean(cert);
  const stepTwoDone = Boolean(inspectedIpa || activeSignedApp);
  const stepThreeDone = Boolean(activeSignedApp);

  const backgroundTaskMessage = uploadJob.active
    ? `${uploadJob.statusLabel}: ${uploadJob.fileName || '.ipa'} (${uploadJob.progress}%)`
    : pullingBundleId
      ? `Pulling ${pullingAppName || 'app'} .ipa in background…`
      : signing
        ? `Signing ${inspectedIpa?.appName || 'package'} with zsign…`
        : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f] flex flex-col">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-black/[0.06]">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <a
              href="#signer"
              onClick={(e) => {
                e.preventDefault();
                setSection('signer');
              }}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <span className="text-lg font-bold tracking-tight text-[#1d1d1f]">JimengSign</span>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
              {navItems.map((item) => {
                const isActive = section === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`relative py-2 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive ? 'text-[#1d1d1f]' : 'text-slate-500 hover:text-[#1d1d1f]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                    {isActive && (
                      <motion.span
                        layoutId="topNavUnderline"
                        className="absolute left-0 right-0 -bottom-px h-0.5 bg-[#0071e3] rounded-full"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center shrink-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setCertModalOpen(true)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cert
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                    : 'bg-[#1d1d1f] text-white hover:bg-black'
                }`}
              >
                {cert ? <SfCheckmarkSeal className="w-3.5 h-3.5" /> : <SfAppleLogo className="w-3.5 h-3.5" />}
                <span>{cert ? `Team ${cert.teamId}` : 'Apple Sign-In'}</span>
              </motion.button>
            </div>
          </div>

          <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto">
            {navItems.map((item) => {
              const isActive = section === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive ? 'bg-[#1d1d1f] text-white' : 'text-slate-600 hover:text-[#1d1d1f]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Persistent Background Job Banner when switching tabs */}
        <AnimatePresence>
          {backgroundTaskMessage && section !== 'signer' && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="bg-[#0071e3] text-white"
            >
              <div className="max-w-6xl mx-auto px-6 py-2.5 flex items-center justify-between gap-4 text-xs font-medium">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SfArrowClockwise className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate tabular-nums">{backgroundTaskMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('signer')}
                  className="px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View in Signer
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 sm:py-10 space-y-8">
          <AnimatePresence mode="wait">
            {section === 'signer' && (
              <motion.div
                key="signer-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-8"
              >
                <section className="bg-white border border-black/[0.08] rounded-[22px] p-6 sm:p-8">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="space-y-4 max-w-2xl">
                      <motion.div
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                        className="inline-block"
                      >
                        <Logo size={64} />
                      </motion.div>

                      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1d1d1f] text-balance">
                        Sign any .ipa with your Apple certificate source and install directly over the air.
                      </h1>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                        Authenticate with Apple Sign-In or import a <span className="font-mono text-xs text-[#1d1d1f]">.p12</span>{' '}
                        certificate, sign Mach-O executables natively with{' '}
                        <span className="font-mono text-xs text-[#1d1d1f]">zsign</span>, and generate an instant iOS{' '}
                        <span className="font-mono text-xs text-[#1d1d1f]">itms-services://</span> install link.
                      </p>
                    </div>

                    <div className="w-full lg:w-[348px] shrink-0 border border-slate-200/80 rounded-2xl divide-y divide-slate-100 bg-[#f5f5f7]/60 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setCertModalOpen(true)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#1d1d1f]">01. Apple Sign-In Cert Source</p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {cert ? `${cert.label} · ${cert.daysRemaining}d valid` : 'Connect Apple ID or .p12'}
                          </p>
                        </div>
                        {stepOneDone ? (
                          <SfCheckmarkCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <SfChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {(activeSignedApp?.iconUrl || inspectedIpa?.iconUrl) && (
                            <img
                              src={activeSignedApp?.iconUrl || inspectedIpa?.iconUrl || ''}
                              alt="App icon"
                              className="w-7 h-7 rounded-lg border border-slate-200/80 object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1d1d1f]">02. Inspect &amp; Sign .ipa</p>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {inspectedIpa ? `${inspectedIpa.appName} v${inspectedIpa.version}` : 'Upload any .ipa archive'}
                            </p>
                          </div>
                        </div>
                        {stepTwoDone && <SfCheckmarkCircle className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </div>

                      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#1d1d1f]">03. Direct OTA Install</p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {stepThreeDone ? 'OTA manifest & QR ready' : 'Install via Safari or QR scan'}
                          </p>
                        </div>
                        {stepThreeDone && <SfCheckmarkCircle className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </div>
                    </div>
                  </div>
                </section>

                {signingError && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
                  >
                    {signingError}
                  </motion.div>
                )}

                <AnimatePresence mode="wait">
                  {activeSignedApp ? (
                    <DirectInstallCard
                      key={activeSignedApp.signedId}
                      signedApp={activeSignedApp}
                      onSignAnother={() => {
                        setActiveSignedApp(null);
                        setInspectedIpa(null);
                      }}
                      onUpdateUrls={handleUpdateSignedUrls}
                    />
                  ) : inspectedIpa ? (
                    <AppInspectorPanel
                      key={inspectedIpa.ipaId}
                      ipa={inspectedIpa}
                      cert={cert}
                      onRequireCert={() => setCertModalOpen(true)}
                      onSign={handleSignIpa}
                      onReset={() => setInspectedIpa(null)}
                      signing={signing}
                    />
                  ) : (
                    <IpaDropzone
                      key="dropzone"
                      uploadJob={uploadJob}
                      onStartUpload={handleStartUpload}
                      onLoadSample={handleLoadSample}
                    />
                  )}
                </AnimatePresence>
              </motion.div>
            )}

            {section === 'builds' && (
              <motion.div
                key="builds-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <SignedLibrary
                  items={signedHistory}
                  onSelectApp={(app) => {
                    setActiveSignedApp(app);
                    setSection('signer');
                  }}
                  onDeleteApp={handleDeleteSigned}
                  onGoToSigner={() => setSection('signer')}
                />
              </motion.div>
            )}

            {section === 'sources' && (
              <motion.div
                key="sources-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <RepoSourcesView
                  cert={cert}
                  sourceData={sourceData}
                  onSourceLoaded={setSourceData}
                  pullingBundleId={pullingBundleId}
                  pullError={pullError}
                  onPullApp={handlePullRepoApp}
                  onRequireCert={() => setCertModalOpen(true)}
                />
              </motion.div>
            )}

            {section === 'certificates' && (
              <motion.div
                key="certs-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <CertWorkspaceView
                  cert={cert}
                  onConnectClick={() => setCertModalOpen(true)}
                  onWipeCert={handleWipeCert}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <footer className="border-t border-black/[0.06] bg-white">
          <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>JimengSign · Ephemeral in-memory IPA signing &amp; OTA distribution</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setCertModalOpen(true)}
                className="hover:text-[#1d1d1f] transition-colors cursor-pointer"
              >
                Certificate Source
              </button>
              <button
                type="button"
                onClick={() => setSection('sources')}
                className="hover:text-[#1d1d1f] transition-colors cursor-pointer"
              >
                AltStore / SideStore Feeds
              </button>
            </div>
          </div>
        </footer>

        <AppleCertModal
          open={certModalOpen}
          onClose={() => setCertModalOpen(false)}
          onCertReady={(newCert) => setCert(newCert)}
        />
      </div>
    </MotionConfig>
  );
}
