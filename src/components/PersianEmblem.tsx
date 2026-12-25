export function ShamsehEmblem({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <circle cx="40" cy="40" r="36" fill="#18120c" fillOpacity="0.82" stroke="#e4b54f" strokeWidth="2" />
      <g transform="translate(40 40)">
        <rect
          x="-20"
          y="-20"
          width="40"
          height="40"
          fill="none"
          stroke="#f8d47b"
          strokeWidth="2.2"
        />
        <rect
          x="-20"
          y="-20"
          width="40"
          height="40"
          fill="none"
          stroke="#49d1cf"
          strokeWidth="2.2"
          transform="rotate(45)"
        />
        <circle cx="0" cy="0" r="10" fill="#1c8f91" stroke="#f8d47b" strokeWidth="2" />
        <polygon points="0,-6 4,0 0,6 -4,0" fill="#ffe699" />
      </g>
    </svg>
  );
}

export function SealIcon({ filled = true, className = 'w-5 h-5' }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="10"
        fill={filled ? '#e4b54f' : '#1b140e'}
        stroke={filled ? '#fff0bd' : '#6e5737'}
        strokeWidth="1.6"
      />
      <rect
        x="7.5"
        y="7.5"
        width="9"
        height="9"
        fill={filled ? '#1f9a9c' : 'none'}
        stroke={filled ? '#fff0bd' : '#57452c'}
        strokeWidth="1.2"
        transform="rotate(45 12 12)"
      />
      {filled && <circle cx="12" cy="12" r="2.2" fill="#fff6d6" />}
    </svg>
  );
}

export function SunLightIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="5" fill="#f8d47b" stroke="#241a0d" strokeWidth="1.2" />
      <g stroke="#f8d47b" strokeWidth="2" strokeLinecap="round">
        <line x1="12" y1="2.5" x2="12" y2="5" />
        <line x1="12" y1="19" x2="12" y2="21.5" />
        <line x1="2.5" y1="12" x2="5" y2="12" />
        <line x1="19" y1="12" x2="21.5" y2="12" />
        <line x1="5.2" y1="5.2" x2="7" y2="7" />
        <line x1="17" y1="17" x2="18.8" y2="18.8" />
        <line x1="18.8" y1="5.2" x2="17" y2="7" />
        <line x1="7" y1="17" x2="5.2" y2="18.8" />
      </g>
    </svg>
  );
}

export function PauseIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" />
      <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" />
    </svg>
  );
}

export function SoundIcon({ muted, className = 'w-4 h-4' }: { muted: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4V9z" fill="currentColor" />
      {muted ? (
        <path d="M16 9l5 6m0-6l-5 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <path
          d="M16 8.5a5 5 0 0 1 0 7m2.8-9.8a9 9 0 0 1 0 12.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function BagIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M7 9V7a5 5 0 0 1 10 0v2h3v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9h3zm2 0h6V7a3 3 0 0 0-6 0v2z"
        fill="currentColor"
      />
    </svg>
  );
}

export function RestartIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M17.65 6.35A8 8 0 1 0 20 12h-2.2a5.8 5.8 0 1 1-1.7-4.1L13 11h7V4l-2.35 2.35z"
        fill="currentColor"
      />
    </svg>
  );
}
