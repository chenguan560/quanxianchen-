import React, { useState, useCallback, useRef } from 'react';
import { proxyImage, ProxyImageOptions } from '../utils/imageProxy';

/* ------------------------------------------------------------------ */
/*  Color palette & helpers (shared with PartAvatar)                   */
/* ------------------------------------------------------------------ */

const avatarColors = [
  '#667eea', '#f093fb', '#4facfe', '#43e97b',
  '#fa709a', '#a18cd1', '#fccb90', '#e0c3fc',
  '#ff6b6b', '#48dbfb', '#ff9ff3', '#54a0ff',
  '#5f27cd', '#01a3a4', '#f368e0', '#ff9f43',
];

function hashString(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = s.charCodeAt(i) + ((hash << 5) - hash);
  }
  return hash;
}

function getColor(name: string): string {
  return avatarColors[Math.abs(hashString(name || 'default')) % avatarColors.length];
}

function getInitial(name: string): string {
  return (name || '?').charAt(0).toUpperCase();
}

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

interface SafeImageProps {
  src?: string | null;
  alt: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  /** Custom fallback node — defaults to colored initial avatar */
  fallback?: React.ReactNode;
  /** Whether to show a CSS skeleton pulse while loading (default true) */
  showSkeleton?: boolean;
  /** Extra options passed to proxyImage (e.g. { w: 320 } for thumbnail resize) */
  proxyOptions?: ProxyImageOptions;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  size = 36,
  className = '',
  style,
  fallback,
  showSkeleton = true,
  proxyOptions,
}) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  // 失败后重试一次（应对代理瞬时 502 / CDN 抖动），仍失败才走兜底
  const attempt = useRef(0);

  const onLoad = useCallback(() => {
    attempt.current = 0;
    setStatus('loaded');
  }, []);

  const onError = useCallback(() => {
    if (attempt.current === 0) {
      attempt.current = 1;
      setStatus('loading'); // key 变化强制 img 重新挂载并重新请求
    } else {
      setStatus('error');
    }
  }, []);

  /* ---------- error state: fallback ---------- */
  if (status === 'error' || !src) {
    if (fallback !== undefined) {
      return <>{fallback}</>;
    }
    // Default fallback: colored initial avatar matching PartAvatar style
    const color = getColor(alt);
    const initial = getInitial(alt);
    return (
      <span
        className="safeimage-fallback"
        style={{
          width: size,
          height: size,
          borderRadius: 6,
          background: color,
          color: '#fff',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 600,
          fontSize: size * 0.45,
          flexShrink: 0,
          lineHeight: 1,
          userSelect: 'none',
          ...style,
        }}
      >
        {initial}
      </span>
    );
  }

  /* ---------- loading / loaded: 始终渲染 img，保证 onLoad/onError 触发 ---------- */
  return (
    <span
      className="safeimage-wrap"
      style={{
        position: 'relative',
        display: 'inline-flex',
        width: size,
        height: size,
        flexShrink: 0,
        ...style,
      }}
    >
      {status === 'loading' && showSkeleton && (
        <span
          className="safeimage-skeleton"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 6,
            background: 'var(--color-skeleton, #e2e8f0)',
            animation: 'skeletonPulse 1.5s ease-in-out infinite',
          }}
        />
      )}
      <img
        key={attempt.current}
        src={proxyImage(src, proxyOptions)}
        alt={alt}
        className={`safeimage-img ${className}`}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: 6,
          opacity: status === 'loaded' ? 1 : 0,
          transition: 'opacity 0.2s ease',
        }}
        loading="lazy"
        onLoad={onLoad}
        onError={onError}
      />
    </span>
  );
};

export default SafeImage;
