/**
 * LexDetectors — Düz, Gradyansız Editoryal "LD" Amblemi
 * Koyu ve açık temada dengeli kontrast verir; neon/turkuaz gradyan parıltısı içermez.
 */
export default function Logo({ className = 'w-8 h-8' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="40"
        height="40"
        rx="6"
        style={{
          fill: 'var(--sk-text-strong)',
          stroke: 'var(--sk-border-strong)',
        }}
        strokeWidth="1.5"
      />
      <path
        d="M13 15.5V32.5H21.5"
        style={{ stroke: 'var(--sk-bg)' }}
        strokeWidth="3.8"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M25.5 15.5H29.2C33.4 15.5 36 18.6 36 24C36 29.4 33.4 32.5 29.2 32.5H25.5V15.5Z"
        style={{ stroke: 'var(--sk-bg)' }}
        strokeWidth="3.3"
        strokeLinejoin="miter"
      />
      <circle cx="30" cy="24" r="2.1" fill="#D97757" />
    </svg>
  );
}
