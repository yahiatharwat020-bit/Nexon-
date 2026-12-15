import React from 'react';

interface LogoProps {
  variant?: 'full' | 'symbol' | 'icon';
  collapsed?: boolean;
  className?: string;
}

export const NexusLogo: React.FC<LogoProps> = ({
  variant = 'full',
  collapsed = false,
  className = '',
}) => {
  const showWordmark = variant === 'full' && !collapsed;

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <svg
        width={variant === 'icon' ? 32 : 34}
        height={variant === 'icon' ? 32 : 34}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="NEXUS emblem"
        className="shrink-0"
      >
        {/* Architectural rounded square base in Deep Burgundy */}
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          fill="var(--nexus-accent, #641F35)"
        />
        {/* Subtle inner balance frame */}
        <rect
          x="8"
          y="8"
          width="48"
          height="48"
          rx="10"
          stroke="#F7F1E8"
          strokeOpacity="0.22"
          strokeWidth="1.25"
        />
        {/* Connected geometric N-axis representing structure, connection, and upward growth */}
        <path
          d="M19 45V21L45 43V19"
          stroke="#F7F1E8"
          strokeWidth="4.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Growth pinnacle & origin nodes */}
        <circle cx="19" cy="45" r="2.75" fill="#E9D9C7" />
        <circle cx="45" cy="19" r="2.75" fill="#E9D9C7" />
        {/* Central Nexus convergence diamond/node */}
        <circle
          cx="32"
          cy="32"
          r="5"
          fill="var(--nexus-accent, #641F35)"
          stroke="#F7F1E8"
          strokeWidth="2.75"
        />
      </svg>

      {showWordmark && (
        <span className="text-[19px] font-semibold tracking-[0.14em] text-[#332823] dark:text-[#F7F1E8] whitespace-nowrap">
          NEXUS
        </span>
      )}
    </div>
  );
};
