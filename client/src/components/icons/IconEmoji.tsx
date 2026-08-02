import {
  LightIcon,
  DarkIcon,
  SearchIcon,
  BackIcon,
  ChevronDown,
  CloseIcon,
  CheckIcon,
  WarningIcon,
  InfoIcon,
  DownloadIcon,
  PublishIcon,
  DocumentIcon,
  BoltIcon,
  PuzzleIcon,
  ClipboardIcon,
  PlugIcon,
  ChartIcon,
  PackageIcon,
  FileTextIcon,
  DeviceIcon,
  ClockIcon,
  WrenchIcon,
  RocketIcon,
} from './Icons';

/* ------------------------------------------------------------------ */
/*  Icon name → component map                                         */
/* ------------------------------------------------------------------ */

const ICON_MAP: Record<string, typeof LightIcon> = {
  light: LightIcon,
  dark: DarkIcon,
  search: SearchIcon,
  back: BackIcon,
  chevronDown: ChevronDown,
  close: CloseIcon,
  check: CheckIcon,
  warning: WarningIcon,
  info: InfoIcon,
  download: DownloadIcon,
  publish: PublishIcon,
  document: DocumentIcon,
  bolt: BoltIcon,
  puzzle: PuzzleIcon,
  clipboard: ClipboardIcon,
  plug: PlugIcon,
  chart: ChartIcon,
  package: PackageIcon,
  fileText: FileTextIcon,
  device: DeviceIcon,
  clock: ClockIcon,
  wrench: WrenchIcon,
  rocket: RocketIcon,
};

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

interface IconEmojiProps {
  /** Icon name (kebab-case or camelCase keys are normalised). */
  name: string;
  /** Fallback emoji string rendered when the icon name is unknown. */
  emoji?: string;
  /** Icon size in px (default 16). */
  size?: number;
  /** Optional CSS class forwarded to the SVG or emoji span. */
  className?: string;
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export function IconEmoji({ name, emoji, size = 16, className }: IconEmojiProps) {
  const key = name.charAt(0).toLowerCase() + name.slice(1);
  const SvgIcon = ICON_MAP[key];

  if (SvgIcon) {
    return <SvgIcon size={size} className={className} />;
  }

  /* Fallback — render the emoji if provided */
  if (emoji) {
    return (
      <span
        className={className}
        role="img"
        aria-label={name}
        style={{ fontSize: size, lineHeight: 1, display: 'inline-block' }}
      >
        {emoji}
      </span>
    );
  }

  return null;
}
