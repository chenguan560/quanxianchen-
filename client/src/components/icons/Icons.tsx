import type { SVGAttributes } from 'react';

interface IconProps extends SVGAttributes<SVGSVGElement> {
  size?: number;
}

/* ------------------------------------------------------------------ */
/*  Internal base — keeps stroke/width/height consistent               */
/* ------------------------------------------------------------------ */

const IconBase = ({
  children,
  size = 16,
  viewBox = '0 0 16 16',
  fill = 'none',
  stroke = 'currentColor',
  strokeWidth = 1.5,
  strokeLinecap = 'round',
  strokeLinejoin = 'round',
  className,
  ...rest
}: IconProps & { viewBox?: string; children: React.ReactNode }) => (
  <svg
    width={size}
    height={size}
    viewBox={viewBox}
    fill={fill}
    stroke={stroke}
    strokeWidth={strokeWidth}
    strokeLinecap={strokeLinecap}
    strokeLinejoin={strokeLinejoin}
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    {...rest}
  >
    {children}
  </svg>
);

/* ------------------------------------------------------------------ */
/*  Icons                                                              */
/* ------------------------------------------------------------------ */

export function LightIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <circle cx="8" cy="8" r="2.5" />
      <line x1="8" y1="0.5" x2="8" y2="2.5" />
      <line x1="8" y1="13.5" x2="8" y2="15.5" />
      <line x1="0.5" y1="8" x2="2.5" y2="8" />
      <line x1="13.5" y1="8" x2="15.5" y2="8" />
      <line x1="2.3" y1="2.3" x2="3.7" y2="3.7" />
      <line x1="12.3" y1="12.3" x2="13.7" y2="13.7" />
      <line x1="2.3" y1="13.7" x2="3.7" y2="12.3" />
      <line x1="12.3" y1="3.7" x2="13.7" y2="2.3" />
    </IconBase>
  );
}

export function DarkIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M9.8 1.2a6.5 6.5 0 1 0 5 5 5 5 0 0 1-5-5z" />
    </IconBase>
  );
}

export function SearchIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <circle cx="6.5" cy="6.5" r="4" />
      <line x1="9.5" y1="9.5" x2="14.5" y2="14.5" />
    </IconBase>
  );
}

export function BackIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <polyline points="10,3 5,8 10,13" />
    </IconBase>
  );
}

export function ChevronDown({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <polyline points="3,6 8,11 13,6" />
    </IconBase>
  );
}

export function CloseIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <line x1="3" y1="3" x2="13" y2="13" />
      <line x1="13" y1="3" x2="3" y2="13" />
    </IconBase>
  );
}

export function CheckIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <polyline points="2,8 6.5,13 14,3.5" />
    </IconBase>
  );
}

export function WarningIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M8 1.5L1 14.5h14L8 1.5z" />
      <line x1="8" y1="6" x2="8" y2="10" />
      <circle cx="8" cy="12" r="0.3" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function InfoIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <circle cx="8" cy="8" r="6.5" />
      <line x1="8" y1="7.5" x2="8" y2="12" />
      <circle cx="8" cy="4.5" r="0.4" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function DownloadIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <line x1="8" y1="1.5" x2="8" y2="10.5" />
      <polyline points="4.5,7 8,10.5 11.5,7" />
      <line x1="2" y1="13" x2="14" y2="13" />
    </IconBase>
  );
}

export function PublishIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <line x1="8" y1="10.5" x2="8" y2="1.5" />
      <polyline points="11.5,5 8,1.5 4.5,5" />
      <line x1="2" y1="13" x2="14" y2="13" />
    </IconBase>
  );
}

export function DocumentIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M4 1.5h5l4 4v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.5a1 1 0 0 1 1-1z" />
      <polyline points="9,1.5 9,5.5 13,5.5" />
    </IconBase>
  );
}

export function BoltIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <polygon points="7.5,0.5 2,9.5 7,9.5 6,15.5 13,6.5 8,6.5" />
    </IconBase>
  );
}

export function PuzzleIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M5.5 2.5a1.5 1.5 0 0 1 3 0V4h3a1 1 0 0 1 1 1v2h-1.5a1.5 1.5 0 0 0 0 3H12.5v2a1 1 0 0 1-1 1h-3v1.5a1.5 1.5 0 0 1-3 0V13h-3a1 1 0 0 1-1-1v-2h1.5a1.5 1.5 0 0 0 0-3H2.5V5a1 1 0 0 1 1-1h3V2.5z" />
    </IconBase>
  );
}

export function RefreshIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <polyline points="13.5,2.5 14.5,8 9,8" />
      <path d="M2.5 13.5A7 7 0 0 0 12 14l2.5-6" />
      <polyline points="2.5,13.5 1.5,8 7,8" />
      <path d="M13.5 2.5A7 7 0 0 0 4 2L1.5 8" />
    </IconBase>
  );
}

export function GearIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <circle cx="8" cy="8" r="2.5" />
      <path d="M8 1.5l.8 1.2a4.5 4.5 0 0 1 1.6.6l1.3-.4.6 1.4-1 .9a4.5 4.5 0 0 1 0 1.6l1 .9-.6 1.4-1.3-.4a4.5 4.5 0 0 1-1.6.6L8 14.5h-1l-.8-1.2a4.5 4.5 0 0 1-1.6-.6l-1.3.4-.6-1.4 1-.9a4.5 4.5 0 0 1 0-1.6l-1-.9.6-1.4 1.3.4a4.5 4.5 0 0 1 1.6-.6L7 1.5h1z" />
    </IconBase>
  );
}

export function ClipboardIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M5.5 2.5h-2a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-10a1 1 0 0 0-1-1h-2" />
      <rect x="5.5" y="1.5" width="3" height="2" rx="0.5" />
      <line x1="4.5" y1="6.5" x2="11.5" y2="6.5" />
      <line x1="4.5" y1="9" x2="11.5" y2="9" />
      <line x1="4.5" y1="11.5" x2="9" y2="11.5" />
    </IconBase>
  );
}

export function PlugIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M4 6h8v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z" />
      <line x1="6" y1="1.5" x2="6" y2="4" />
      <line x1="10" y1="1.5" x2="10" y2="4" />
      <line x1="8" y1="12" x2="8" y2="14.5" />
      <line x1="5" y1="14.5" x2="11" y2="14.5" />
    </IconBase>
  );
}

export function ChartIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <line x1="2" y1="14" x2="14" y2="14" />
      <rect x="4" y="8" width="2" height="6" fill="currentColor" stroke="none" />
      <rect x="7" y="5" width="2" height="9" fill="currentColor" stroke="none" />
      <rect x="10" y="2" width="2" height="12" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function PackageIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M2.5 4.5l5.5-3 5.5 3v7l-5.5 3-5.5-3z" />
      <polyline points="8,1.5 8,8" />
      <line x1="2.5" y1="4.5" x2="8" y2="8" />
      <line x1="13.5" y1="4.5" x2="8" y2="8" />
    </IconBase>
  );
}

export function FileTextIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M4 1.5h5l4 4v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.5a1 1 0 0 1 1-1z" />
      <polyline points="9,1.5 9,5.5 13,5.5" />
      <line x1="5" y1="8" x2="11" y2="8" />
      <line x1="5" y1="10.5" x2="10" y2="10.5" />
    </IconBase>
  );
}

export function DeviceIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <rect x="3" y="3" width="10" height="10" rx="1" />
      <line x1="1" y1="5" x2="3" y2="5" />
      <line x1="1" y1="8" x2="3" y2="8" />
      <line x1="1" y1="11" x2="3" y2="11" />
      <line x1="13" y1="5" x2="15" y2="5" />
      <line x1="13" y1="8" x2="15" y2="8" />
      <line x1="13" y1="11" x2="15" y2="11" />
    </IconBase>
  );
}

export function ClockIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <circle cx="8" cy="8" r="6" />
      <polyline points="8,4.5 8,8 11,8" />
    </IconBase>
  );
}

export function WrenchIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M6.5 3.5l6 6a2 2 0 0 1-3 3l-6-6a3.5 3.5 0 1 1 3-3z" />
      <line x1="3.5" y1="9" x2="6" y2="11.5" />
    </IconBase>
  );
}

export function RocketIcon({ size, className, ...rest }: IconProps) {
  return (
    <IconBase size={size} className={className} {...rest}>
      <path d="M8 1.5c-2 3-3.5 5.5-3.5 8a3.5 3.5 0 0 0 7 0c0-2.5-1.5-5-3.5-8z" />
      <circle cx="8" cy="9.5" r="1.5" />
      <line x1="5" y1="13.5" x2="5" y2="14.5" />
      <line x1="8" y1="14" x2="8" y2="14.5" />
      <line x1="11" y1="13.5" x2="11" y2="14.5" />
    </IconBase>
  );
}
