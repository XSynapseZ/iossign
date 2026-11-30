import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Authentic Apple silhouette icon for Apple Sign-In buttons & headers */
export function SfAppleLogo({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className} {...props}>
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

/** SF Symbol: square.and.arrow.up (Upload / Export) */
export function SfSquareAndArrowUp({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 3v12" />
      <path d="M8.5 6.5 12 3l3.5 3.5" />
      <path d="M8 10H6.5A2.5 2.5 0 0 0 4 12.5v6A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-6A2.5 2.5 0 0 0 17.5 10H16" />
    </svg>
  );
}

/** SF Symbol: square.and.arrow.down (Download / Install package) */
export function SfSquareAndArrowDown({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 3v12" />
      <path d="M8.5 11.5 12 15l3.5-3.5" />
      <path d="M8 10H6.5A2.5 2.5 0 0 0 4 12.5v6A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-6A2.5 2.5 0 0 0 17.5 10H16" />
    </svg>
  );
}

/** SF Symbol: iphone (Direct device install) */
export function SfIphone({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.75" />
      <path d="M10.5 5.25h3" />
      <path d="M10.5 18.75h3" />
    </svg>
  );
}

/** SF Symbol: checkmark.seal (Verified signing certificate) */
export function SfCheckmarkSeal({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 2.75 14.35 4.2l2.75-.3.85 2.65 2.4 1.35-.6 2.7 1.4 2.4-1.85 2.05.25 2.75-2.65.85-1.35 2.4-2.7-.6-2.4 1.4-2.05-1.85-2.75.25-.85-2.65-2.4-1.35.6-2.7-1.4-2.4 1.85-2.05-.25-2.75 2.65-.85 1.35-2.4 2.7.6L12 2.75Z" />
      <path d="m9 12.2 2.1 2.1 4.1-4.3" />
    </svg>
  );
}

/** SF Symbol: checkmark.circle (Completed step / ready) */
export function SfCheckmarkCircle({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="9.25" />
      <path d="m8.75 12.25 2.25 2.25 4.5-4.75" />
    </svg>
  );
}

/** SF Symbol: key.fill-inspired geometric .p12 key */
export function SfKey({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="8" cy="14" r="4.25" />
      <path d="m11.2 11 8.55-8.55" />
      <path d="m17 5.2 2.2 2.2" />
      <path d="m14.5 7.7 1.8 1.8" />
    </svg>
  );
}

/** SF Symbol: lock.shield (Privacy & ephemeral session vault) */
export function SfLockShield({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 2.75 4.5 5.8v5.7c0 4.85 3.2 8.75 7.5 9.75 4.3-1 7.5-4.9 7.5-9.75V5.8L12 2.75Z" />
      <rect x="9.5" y="10.75" width="5" height="4.25" rx="1" />
      <path d="M10.5 10.75V9.25a1.5 1.5 0 0 1 3 0v1.5" />
    </svg>
  );
}

/** SF Symbol: signature / Mach-O zsign code signing */
export function SfSignature({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 16.5c2.2-4.5 4.1-7.5 5.2-7.5 1.2 0-.6 7 1 7 1.3 0 2.9-3.6 4.1-3.6 1 0 .6 2.8 1.8 2.8 1.1 0 2.4-1.5 5.9-1.5" />
      <path d="M3 19.75h18" />
    </svg>
  );
}

/** SF Symbol: qrcode */
export function SfQrcode({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.25" />
      <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.25" />
      <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.25" />
      <path d="M6.75 6.75h.01M17.25 6.75h.01M6.75 17.25h.01" strokeWidth={2.2} />
      <path d="M14 14h2.5v2.5H14zM18.5 14h2v2M14 19.5h2.5M19.5 18.5v2" />
    </svg>
  );
}

/** SF Symbol: shippingbox / app bundle archive (.ipa) */
export function SfAppArchive({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <path d="M12 7.5v9" />
      <path d="M7.5 12h9" />
    </svg>
  );
}

/** SF Symbol: square.stack.3d.up (Signed Builds library) */
export function SfSquareStack({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 3.5 4.25 7.5 12 11.5l7.75-4L12 3.5Z" />
      <path d="M4.25 12 12 16l7.75-4" />
      <path d="M4.25 16.5 12 20.5l7.75-4" />
    </svg>
  );
}

/** SF Symbol: globe (Repo Sources / Public Host) */
export function SfGlobe({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="9.25" />
      <ellipse cx="12" cy="12" rx="4" ry="9.25" />
      <path d="M3.25 9.25h17.5M3.25 14.75h17.5" />
    </svg>
  );
}

/** SF Symbol: server.rack (Anisette server) */
export function SfServerRack({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3.5" y="4" width="17" height="6.5" rx="2" />
      <rect x="3.5" y="13.5" width="17" height="6.5" rx="2" />
      <path d="M7 7.25h.01M7 16.75h.01" strokeWidth={2.2} />
      <path d="M11 7.25h6M11 16.75h6" />
    </svg>
  );
}

/** SF Symbol: doc.on.doc (Copy) */
export function SfDocOnDoc({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="8.5" y="7.5" width="11" height="13" rx="2" />
      <path d="M15.5 7.5V5.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2" />
    </svg>
  );
}

/** SF Symbol: doc.text (Inspect manifest.plist XML) */
export function SfDocText({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8L14 3.5Z" />
      <path d="M14 3.5V8h4.5" />
      <path d="M8.75 12.25h6.5M8.75 15.75h4.5" />
    </svg>
  );
}

/** SF Symbol: trash (Delete build / Wipe key) */
export function SfTrash({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4.5 6.5h15" />
      <path d="M9.25 6.5V4.75a1.25 1.25 0 0 1 1.25-1.25h3a1.25 1.25 0 0 1 1.25 1.25V6.5" />
      <path d="M6.5 6.5 7.4 18.5A2 2 0 0 0 9.4 20.5h5.2a2 2 0 0 0 2-2l.9-12" />
      <path d="M10.25 10.5v6M13.75 10.5v6" />
    </svg>
  );
}

/** SF Symbol: magnifyingglass */
export function SfMagnifyingGlass({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="10.75" cy="10.75" r="6.75" />
      <path d="m15.75 15.75 4.75 4.75" />
    </svg>
  );
}

/** SF Symbol: exclamationmark.triangle */
export function SfExclamationTriangle({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M10.35 4.35a1.9 1.9 0 0 1 3.3 0l7.15 12.6A1.9 1.9 0 0 1 19.15 19.75H4.85a1.9 1.9 0 0 1-1.65-2.8l7.15-12.6Z" />
      <path d="M12 9.5v4.25" />
      <circle cx="12" cy="16.5" r="0.65" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** SF Symbol: arrow.clockwise */
export function SfArrowClockwise({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M19.25 10.25A7.75 7.75 0 1 0 18.5 16.5" />
      <path d="M19.75 5.25v5h-5" />
    </svg>
  );
}

/** SF Symbol: chevron.right / chevron.left / arrow.up.right */
export function SfChevronRight({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function SfChevronLeft({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="m15 6-6 6 6 6" />
    </svg>
  );
}

export function SfArrowUpRight({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M7 17 17 7" />
      <path d="M8.5 7H17v8.5" />
    </svg>
  );
}

/** SF Symbol: xmark */
export function SfXmark({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M17.5 6.5 6.5 17.5" />
      <path d="m6.5 6.5 11 11" />
    </svg>
  );
}

/** SF Symbol: eye / eye.slash */
export function SfEye({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M2.5 12s3.6-6.25 9.5-6.25S21.5 12 21.5 12s-3.6 6.25-9.5 6.25S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  );
}

/** SF Symbol: sparkles / sample demo */
export function SfSparkles({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="m12 3 1.4 4.1L17.5 8.5l-4.1 1.4L12 14l-1.4-4.1L6.5 8.5l4.1-1.4L12 3Z" />
      <path d="m18.5 14 .7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1Z" />
    </svg>
  );
}

/** SF Symbol: checkmark */
export function SfCheckmark({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}
