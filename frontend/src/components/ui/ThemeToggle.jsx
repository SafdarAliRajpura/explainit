import { useState } from 'react';
import { readTheme } from '../../config/theme';
import { switchTheme } from '../../config/themeSwitch';
import { useLanguage } from '../../hooks/useLanguage';

/** Switches between dark (default) and light mode, like a light switch. */
export default function ThemeToggle({ className = '' }) {
  const { t } = useLanguage();
  const [theme, setTheme] = useState(readTheme);
  const light = theme === 'light';
  const label = light ? t('switchToDark') : t('switchToLight');

  return (
    <button
      type="button"
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        switchTheme(light ? 'dark' : 'light', { x: box.left + box.width / 2, y: box.top + box.height / 2 }, setTheme);
      }}
      aria-label={label}
      title={label}
      className={`inline-flex w-9 h-9 shrink-0 items-center justify-center rounded-full border border-border-dark bg-surface/70 text-text-muted hover:text-text-primary hover:border-accent/50 transition-colors cursor-pointer ${className}`}
    >
      <svg
        key={theme}
        viewBox="0 0 24 24"
        className="w-[18px] h-[18px] motion-safe:animate-[icon-turn_900ms_cubic-bezier(0.25,1.25,0.4,1)_both]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        {light ? (
          // moon: go back to dark
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        ) : (
          // sun: switch to light
          <>
            <circle cx="12" cy="12" r="4" />
            <path
              strokeLinecap="round"
              d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"
            />
          </>
        )}
      </svg>
    </button>
  );
}
