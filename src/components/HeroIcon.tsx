import { useState } from 'react';
import type { Hero } from '../types';

export function HeroIcon({ hero, size = 48, className }: { hero?: Hero; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const style = className ? undefined : { width: size, height: size };
  const extra = className ? ` ${className}` : '';
  if (!hero || !hero.head || broken) {
    return (
      <span className={`hero-icon hero-icon--fallback${extra}`} style={style} aria-hidden>
        {hero ? hero.name.slice(0, 2) : '?'}
      </span>
    );
  }
  return (
    <img
      className={`hero-icon${extra}`}
      style={style}
      src={hero.head}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}
