import React from 'react';

interface SkritchIconProps {
  size?: number;
  className?: string;
}

export const SkritchIcon: React.FC<SkritchIconProps> = ({
  size = 28,
  className = '',
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 64 64"
    width={size}
    height={size}
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M15 11 H40 L52 23 V55 Q52 57 50 57 H15 Q13 57 13 55 V13 Q13 11 15 11 Z"
      fill="#FFE599"
    />
    <path
      d="M11 8 Q24 7.2 37 8 L49 20 Q49.7 36.5 48.8 52 Q48.7 53.5 47 53.5 Q29 54.2 11.5 53.5 Q10 53.4 10 51.8 Q9.5 30.5 10.2 9.5 Q10.3 8 11 8 Z"
      fill="#FFFFFF"
      stroke="#1B1B1F"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M37 8 Q37.3 14 37.2 18.6 Q37.2 20 38.6 20 Q43.8 19.9 49 20 Z"
      fill="#FFE599"
      stroke="#1B1B1F"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="16.5" cy="14" r="1.2" fill="#C4BFAF" />
    <circle cx="22.5" cy="14" r="1.2" fill="#C4BFAF" />
    <circle cx="28.5" cy="14" r="1.2" fill="#C4BFAF" />
    <path
      d="M31 21.5 C23.5 19.5 17 23 19.8 27.8 C22.4 32.2 31.2 32.2 29.5 38.4 C27.8 44 19.5 44.2 17 40.8"
      fill="none"
      stroke="#1B1B1F"
      strokeWidth="6.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M31 21.5 C23.5 19.5 17 23 19.8 27.8 C22.4 32.2 31.2 32.2 29.5 38.4 C27.8 44 19.5 44.2 17 40.8"
      fill="none"
      stroke="#FFE599"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16 48 Q23 47.4 30 48"
      fill="none"
      stroke="#D4D0C5"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M35.5 27.5 L38 24.2 M39.5 29.8 L43 28.4"
      fill="none"
      stroke="#E5A92E"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M36.5 32.5 L36.5 50.5 L41.2 46.5 L44.6 54 L48 52.4 L44.6 45 L50.8 44.5 Z"
      fill="#FFE599"
      stroke="#1B1B1F"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
  </svg>
);

interface SkritchWordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  textColor?: string;
  showTagline?: boolean;
  className?: string;
}

export const SkritchWordmark: React.FC<SkritchWordmarkProps> = ({
  size = 'md',
  textColor = '#1B1B1F',
  showTagline = false,
  className = '',
}) => {
  const iconSize = size === 'sm' ? 24 : size === 'lg' ? 38 : 30;
  const textCls =
    size === 'sm'
      ? 'text-[17px]'
      : size === 'lg'
      ? 'text-[28px]'
      : 'text-[21px]';

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <SkritchIcon size={iconSize} className="shrink-0" />
      <span className="inline-flex flex-col items-start leading-none">
        <span className="relative inline-block">
          <span
            className={`font-hand font-bold tracking-tight ${textCls}`}
            style={{ color: textColor }}
          >
            Skritch
          </span>
          <span
            aria-hidden="true"
            className="block h-[3px] w-full rounded-full -mt-0.5"
            style={{
              background: 'linear-gradient(90deg, #FFE599 0%, #E5A92E 100%)',
            }}
          />
        </span>
        {showTagline && (
          <span
            className="text-[10.5px] font-medium mt-1 opacity-70"
            style={{ color: textColor }}
          >
            Infinite Sketch Canvas &amp; OpenUI Studio
          </span>
        )}
      </span>
    </span>
  );
};
