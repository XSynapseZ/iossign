import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { motion } from 'motion/react';
import { formatBytes } from './FormatUtils';
import { SfAppArchive, SfSparkles, SfSquareAndArrowUp } from './AppleIcons';

export interface UploadJobState {
  active: boolean;
  statusLabel: string;
  progress: number;
  fileName: string | null;
  fileSize: number;
  error: string | null;
}

interface IpaDropzoneProps {
  uploadJob: UploadJobState;
  onStartUpload: (file: File) => void;
  onLoadSample: () => void;
}

export default function IpaDropzone({ uploadJob, onStartUpload, onLoadSample }: IpaDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onStartUpload(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onStartUpload(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <motion.div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        animate={{
          scale: dragging ? 1.006 : 1,
          borderColor: dragging ? '#0071e3' : '#d2d2d7',
        }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={() => !uploadJob.active && inputRef.current?.click()}
        className={`relative flex flex-col items-center justify-center text-center p-10 sm:p-14 border-[1.5px] border-dashed rounded-[20px] cursor-pointer transition-colors ${
          dragging ? 'bg-[#0071e3]/[0.04]' : 'bg-white hover:bg-[#fafafa]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".ipa"
          onChange={handleFileChange}
          className="hidden"
        />

        <motion.div
          animate={{ y: dragging ? -4 : 0 }}
          transition={{ duration: 0.18 }}
          className={`w-14 h-14 rounded-[16px] flex items-center justify-center mb-4 border transition-colors ${
            dragging
              ? 'bg-[#0071e3] text-white border-[#0071e3]'
              : 'bg-[#f5f5f7] text-[#1d1d1f] border-slate-200/80'
          }`}
        >
          {uploadJob.active ? (
            <SfAppArchive className="w-6 h-6 text-[#0071e3]" />
          ) : (
            <SfSquareAndArrowUp className="w-6 h-6" />
          )}
        </motion.div>

        {uploadJob.active ? (
          <div className="w-full max-w-sm space-y-2.5">
            <p className="text-sm font-semibold text-[#1d1d1f] truncate">
              {uploadJob.statusLabel}: {uploadJob.fileName}
            </p>
            <div className="w-full h-2 bg-[#f5f5f7] rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-[#0071e3] rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${uploadJob.progress}%` }}
                transition={{ duration: 0.15 }}
              />
            </div>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {uploadJob.progress}% {uploadJob.fileSize > 0 ? `· ${formatBytes(uploadJob.fileSize)}` : ''}
            </p>
            <p className="text-[11px] text-slate-400">
              You can switch tabs freely — your upload continues in the background.
            </p>
          </div>
        ) : (
          <>
            <h3 className="text-base font-semibold text-[#1d1d1f]">
              Drop an .ipa package here to inspect and sign
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md">
              Supports large .ipa archives up to 500 MB. Reads{' '}
              <span className="font-mono text-xs text-slate-700">Info.plist</span>, extracts the app icon, signs natively
              with <span className="font-mono text-xs text-slate-700">zsign</span>, and publishes an OTA install link.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1d1d1f] hover:bg-black rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <SfSquareAndArrowUp className="w-4 h-4" />
                <span>Choose .ipa File</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onLoadSample();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1d1d1f] bg-[#f5f5f7] hover:bg-[#ebebf0] border border-slate-200/80 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <SfSparkles className="w-4 h-4 text-[#0071e3]" />
                <span>Try Sample .ipa</span>
              </motion.button>
            </div>
          </>
        )}
      </motion.div>

      {uploadJob.error && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl"
        >
          {uploadJob.error}
        </motion.div>
      )}
    </div>
  );
}
