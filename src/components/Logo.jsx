/**
 * SözlükKalkanı — Özel Vektör Logo (Kalkan + Sözleşme Satırları)
 * Header, Empty State ve Favicon ile birebir uyumlu düşük doygunluklu marka ikonu.
 */
export default function Logo({ className = 'w-9 h-9' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sk-logo-bg" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E2D42" />
          <stop offset="100%" stopColor="#131A24" />
        </linearGradient>
        <linearGradient id="sk-logo-stroke" x1="8" y1="4" x2="32" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7AA2C9" />
          <stop offset="55%" stopColor="#3B6EA5" />
          <stop offset="100%" stopColor="#5FB38B" />
        </linearGradient>
      </defs>

      {/* Kalkan Silueti */}
      <path
        d="M20 3.5L33 8.5V19.2C33 27.4 27.4 33.9 20 36.5C12.6 33.9 7 27.4 7 19.2V8.5L20 3.5Z"
        fill="url(#sk-logo-bg)"
        stroke="url(#sk-logo-stroke)"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />

      {/* İç Sözleşme Belgesi */}
      <rect
        x="13.5"
        y="11"
        width="13"
        height="16.5"
        rx="2"
        fill="#0E1117"
        stroke="#344660"
        strokeWidth="1.2"
      />

      {/* Madde Satırları: Nötr (Mavi), Risk İşareti (Mercan), Koruyucu (Yeşil) */}
      <line
        x1="16.2"
        y1="15.2"
        x2="23.8"
        y2="15.2"
        stroke="#7AA2C9"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="16.2"
        y1="19.2"
        x2="21.5"
        y2="19.2"
        stroke="#E06C75"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="23.7" cy="19.2" r="1.1" fill="#E06C75" />
      <line
        x1="16.2"
        y1="23.2"
        x2="22.8"
        y2="23.2"
        stroke="#5FB38B"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
