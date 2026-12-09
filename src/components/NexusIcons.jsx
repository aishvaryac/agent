export function NexusLogoMark({ className = 'w-11 h-10' }) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nLeftPurple" x1="6" y1="52" x2="26" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7c3aed" />
          <stop offset="55%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
        <linearGradient id="nMidBlue" x1="20" y1="8" x2="46" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="50%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id="nRightCyan" x1="38" y1="52" x2="58" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563eb" />
          <stop offset="55%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <path
        d="M5 51L17.5 10C18.3 7.3 20.8 5.5 23.6 5.5H29.4L16.4 47.2C15.5 49.9 13 51.8 10.2 51.8H6.5C5.2 51.8 4.5 51.2 5 51Z"
        fill="url(#nLeftPurple)"
      />
      <path
        d="M20.5 7.5C21.8 5.6 24.4 5.2 26.8 6.6L46.8 41.8C48 43.9 46.8 50.4 43.8 51L37.2 51.5L19.8 18.2L20.5 7.5Z"
        fill="url(#nMidBlue)"
      />
      <path
        d="M36.8 51.5L50 9.6C50.9 6.9 53.4 5.2 56.2 5.2H59.6L46.5 47.4C45.6 50.1 43.1 51.8 40.3 51.8H36.8V51.5Z"
        fill="url(#nRightCyan)"
      />
    </svg>
  );
}

export function HeroMetricIcon({ type, className = 'w-10 h-10' }) {
  switch (type) {
    case 'agents':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="hmChip" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="100%" stopColor="#2563eb" />
            </linearGradient>
          </defs>
          <g stroke="#7c3aed" strokeWidth="2.6" strokeLinecap="round">
            <line x1="18" y1="6" x2="18" y2="11" />
            <line x1="24" y1="6" x2="24" y2="11" />
            <line x1="30" y1="6" x2="30" y2="11" />
            <line x1="18" y1="37" x2="18" y2="42" />
            <line x1="24" y1="37" x2="24" y2="42" />
            <line x1="30" y1="37" x2="30" y2="42" />
            <line x1="6" y1="18" x2="11" y2="18" />
            <line x1="6" y1="24" x2="11" y2="24" />
            <line x1="6" y1="30" x2="11" y2="30" />
            <line x1="37" y1="18" x2="42" y2="18" />
            <line x1="37" y1="24" x2="42" y2="24" />
            <line x1="37" y1="30" x2="42" y2="30" />
          </g>
          <rect x="11" y="11" width="26" height="26" rx="6" fill="url(#hmChip)" />
          <rect x="17" y="17" width="14" height="14" rx="3" fill="#ede9fe" />
          <rect x="20.5" y="20.5" width="7" height="7" rx="1.5" fill="url(#hmChip)" />
        </svg>
      );
    case 'insights':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="hmClock" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="16" fill="url(#hmClock)" />
          <circle cx="24" cy="24" r="12" stroke="#dbeafe" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d="M24 14.5V24L30 27.5" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="24" r="2.2" fill="#38bdf8" />
        </svg>
      );
    case 'efficiency':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="hmBolt" x1="12" y1="6" x2="36" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="55%" stopColor="#4f46e5" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <path
            d="M27 6L12.5 26.5H23.5L19.5 42L36 21H25L27 6Z"
            fill="url(#hmBolt)"
            stroke="#c4b5fd"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

export function CapabilityGlossIcon({ type, className = 'w-11 h-11' }) {
  switch (type) {
    case 'unified':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="capCubeTop" x1="12" y1="8" x2="44" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <linearGradient id="capCubeLeft" x1="10" y1="20" x2="28" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6d28d9" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
            <linearGradient id="capCubeRight" x1="28" y1="20" x2="46" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
          </defs>
          <polygon points="28,8 46,18 28,28 10,18" fill="url(#capCubeTop)" />
          <polygon points="10,18 28,28 28,48 10,38" fill="url(#capCubeLeft)" />
          <polygon points="46,18 28,28 28,48 46,38" fill="url(#capCubeRight)" />
          <circle cx="28" cy="18" r="2.2" fill="#e0f2fe" />
          <circle cx="19" cy="33" r="2" fill="#c4b5fd" />
          <circle cx="37" cy="33" r="2" fill="#93c5fd" />
        </svg>
      );
    case 'agents':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="capUsers" x1="10" y1="10" x2="46" y2="46" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <circle cx="15" cy="21" r="5" fill="#60a5fa" />
          <path d="M7.5 39C7.5 33.8 11 30 15.5 30C18.4 30 20.5 31.4 21.8 33.6" fill="#60a5fa" />
          <circle cx="41" cy="21" r="5" fill="#60a5fa" />
          <path d="M48.5 39C48.5 33.8 45 30 40.5 30C37.6 30 35.5 31.4 34.2 33.6" fill="#60a5fa" />
          <circle cx="28" cy="18" r="6.8" fill="url(#capUsers)" />
          <path d="M16 42.5C16 35.5 21.4 30.5 28 30.5C34.6 30.5 40 35.5 40 42.5H16Z" fill="url(#capUsers)" />
        </svg>
      );
    case 'collaboration':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="capNodes" x1="10" y1="10" x2="46" y2="46" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#6d28d9" />
            </linearGradient>
          </defs>
          <g stroke="url(#capNodes)" strokeWidth="3.2" strokeLinecap="round">
            <line x1="28" y1="28" x2="15" y2="16" />
            <line x1="28" y1="28" x2="42" y2="15" />
            <line x1="28" y1="28" x2="14" y2="40" />
            <line x1="28" y1="28" x2="42" y2="41" />
            <line x1="28" y1="28" x2="28" y2="10" />
          </g>
          <circle cx="28" cy="28" r="6.5" fill="url(#capNodes)" />
          <circle cx="15" cy="16" r="4" fill="#3b82f6" />
          <circle cx="42" cy="15" r="4.2" fill="#0ea5e9" />
          <circle cx="14" cy="40" r="4" fill="#6366f1" />
          <circle cx="42" cy="41" r="4.2" fill="#2563eb" />
          <circle cx="28" cy="10" r="3.5" fill="#7c3aed" />
        </svg>
      );
    case 'simulator':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="capCalc" x1="14" y1="8" x2="42" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <rect x="13" y="8" width="30" height="40" rx="6" fill="url(#capCalc)" />
          <rect x="18" y="13.5" width="20" height="8" rx="2.5" fill="#e0f2fe" />
          <circle cx="20.5" cy="27.5" r="2.3" fill="#ffffff" />
          <circle cx="28" cy="27.5" r="2.3" fill="#ffffff" />
          <circle cx="35.5" cy="27.5" r="2.3" fill="#ffffff" />
          <circle cx="20.5" cy="34.5" r="2.3" fill="#ffffff" />
          <circle cx="28" cy="34.5" r="2.3" fill="#ffffff" />
          <circle cx="35.5" cy="34.5" r="2.3" fill="#ffffff" />
          <rect x="18.2" y="40" width="11.5" height="3.8" rx="1.8" fill="#bae6fd" />
          <circle cx="35.5" cy="41.9" r="2.3" fill="#38bdf8" />
        </svg>
      );
    case 'debate':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="capShield" x1="12" y1="8" x2="44" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <path
            d="M28 7L45 14V26.5C45 37.8 37.8 46.5 28 50C18.2 46.5 11 37.8 11 26.5V14L28 7Z"
            fill="url(#capShield)"
          />
          <path
            d="M21 28.5L26 33.5L36 22.5"
            stroke="#ffffff"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'automation':
      return (
        <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="capGear" x1="10" y1="10" x2="46" y2="46" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="55%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <path
            d="M24.2 8.5C24.6 7 25.9 6 27.5 6H28.5C30.1 6 31.4 7 31.8 8.5L32.6 11.7C34.1 12.2 35.5 12.8 36.8 13.7L39.6 12C41 11.2 42.7 11.4 43.8 12.5L44.5 13.2C45.6 14.3 45.8 16 45 17.4L43.3 20.2C44.2 21.5 44.8 22.9 45.3 24.4L48.5 25.2C50 25.6 51 26.9 51 28.5V29.5C51 31.1 50 32.4 48.5 32.8L45.3 33.6C44.8 35.1 44.2 36.5 43.3 37.8L45 40.6C45.8 42 45.6 43.7 44.5 44.8L43.8 45.5C42.7 46.6 41 46.8 39.6 46L36.8 44.3C35.5 45.2 34.1 45.8 32.6 46.3L31.8 49.5C31.4 51 30.1 52 28.5 52H27.5C25.9 52 24.6 51 24.2 49.5L23.4 46.3C21.9 45.8 20.5 45.2 19.2 44.3L16.4 46C15 46.8 13.3 46.6 12.2 45.5L11.5 44.8C10.4 43.7 10.2 42 11 40.6L12.7 37.8C11.8 36.5 11.2 35.1 10.7 33.6L7.5 32.8C6 32.4 5 31.1 5 29.5V28.5C5 26.9 6 25.6 7.5 25.2L10.7 24.4C11.2 22.9 11.8 21.5 12.7 20.2L11 17.4C10.2 16 10.4 14.3 11.5 13.2L12.2 12.5C13.3 11.4 15 11.2 16.4 12L19.2 13.7C20.5 12.8 21.9 12.2 23.4 11.7L24.2 8.5Z"
            fill="url(#capGear)"
          />
          <circle cx="28" cy="29" r="9" fill="#eff6ff" />
          <circle cx="28" cy="29" r="4.5" fill="#93c5fd" />
        </svg>
      );
    default:
      return null;
  }
}

export function HighlightGlossIcon({ type, className = 'w-10 h-10' }) {
  switch (type) {
    case 'analytics':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="25" width="7" height="15" rx="2.5" fill="#7c3aed" />
          <rect x="19" y="18" width="7" height="22" rx="2.5" fill="#3b82f6" />
          <rect x="30" y="11" width="7" height="29" rx="2.5" fill="#0ea5e9" />
          <rect x="39" y="21" width="4" height="19" rx="2" fill="#818cf8" />
        </svg>
      );
    case 'predictive':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="hlBrain" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="55%" stopColor="#4f46e5" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <path
            d="M23 11C18.5 11 15.5 13.6 15 17C11.8 17.8 10 20.6 10 23.8C10 27 11.8 29.6 14.6 30.5C15 34.4 18.4 37 23 37V11Z"
            fill="url(#hlBrain)"
          />
          <path
            d="M25 11C29.5 11 32.5 13.6 33 17C36.2 17.8 38 20.6 38 23.8C38 27 36.2 29.6 33.4 30.5C33 34.4 29.6 37 25 37V11Z"
            fill="url(#hlBrain)"
            fillOpacity="0.86"
          />
          <circle cx="18" cy="21" r="2" fill="#e0f2fe" />
          <circle cx="30" cy="21" r="2" fill="#e0f2fe" />
          <circle cx="19" cy="29" r="1.8" fill="#ddd6fe" />
          <circle cx="29" cy="29" r="1.8" fill="#ddd6fe" />
        </svg>
      );
    case 'risk':
      return <CapabilityGlossIcon type="debate" className={className} />;
    case 'growth':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="9" y="29" width="6.5" height="11" rx="2" fill="#6366f1" />
          <rect x="19" y="23" width="6.5" height="17" rx="2" fill="#3b82f6" />
          <rect x="29" y="16" width="6.5" height="24" rx="2" fill="#0ea5e9" />
          <path d="M11 22L22 14L35 9" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
          <path d="M29.5 8.5H36V15" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'alerts':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="hlBell" x1="12" y1="8" x2="36" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#6d28d9" />
            </linearGradient>
          </defs>
          <path
            d="M24 9C17.4 9 12.5 14 12.5 20.6V28.2L9.5 32.5C9 33.3 9.5 34.4 10.5 34.4H37.5C38.5 34.4 39 33.3 38.5 32.5L35.5 28.2V20.6C35.5 14 30.6 9 24 9Z"
            fill="url(#hlBell)"
          />
          <path d="M20 36.5C20.7 38.6 22.2 40 24 40C25.8 40 27.3 38.6 28 36.5H20Z" fill="#4f46e5" />
        </svg>
      );
    default:
      return null;
  }
}

export function WhyChooseGlossIcon({ type, className = 'w-10 h-10' }) {
  switch (type) {
    case 'faster':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="wcRocket" x1="12" y1="36" x2="38" y2="10" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="55%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <path
            d="M37 11C30 11.2 23.4 14.5 19.2 20L13 21.5L16.8 25.5L22.5 31.2L26.5 35L28 28.8C33.5 24.6 36.8 18 37 11Z"
            fill="url(#wcRocket)"
          />
          <circle cx="28" cy="20" r="3" fill="#e0f2fe" />
          <path d="M12 36C12 33 14.5 30.8 17 31C17.2 33.5 15 36 12 36Z" fill="#38bdf8" />
        </svg>
      );
    case 'productivity':
      return <HighlightGlossIcon type="analytics" className={className} />;
    case 'bottlenecks':
      return <CapabilityGlossIcon type="debate" className={className} />;
    case 'scalable':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="wcCloud" x1="8" y1="12" x2="42" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="55%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <path
            d="M15 36H35.5C39.6 36 43 32.6 43 28.5C43 24.6 40 21.4 36.2 21C35 14.8 29.5 10 23 10C15.5 10 9.5 15.8 9.4 23.1C6.7 24.2 5 26.8 5 29.8C5 33.2 7.8 36 11.2 36H15Z"
            fill="url(#wcCloud)"
          />
          <path d="M24 30V20M24 20L19.5 24.5M24 20L28.5 24.5" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'seamless':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="wcInf" x1="6" y1="24" x2="42" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <path
            d="M17.5 17C13.5 17 10.5 20.1 10.5 24C10.5 27.9 13.5 31 17.5 31C22.2 31 25.8 17 30.5 17C34.5 17 37.5 20.1 37.5 24C37.5 27.9 34.5 31 30.5 31C25.8 31 22.2 17 17.5 17Z"
            stroke="url(#wcInf)"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return null;
  }
}
