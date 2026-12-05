import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export type Theme = 'dark' | 'light' | 'system';

interface ThemeCtx {
  theme: Theme;
  setTheme: (t: Theme, originEl?: HTMLElement | null) => void;
  resolvedTheme: 'light' | 'dark';
}

const Ctx = createContext<ThemeCtx>({
  theme: 'dark',
  setTheme: () => {},
  resolvedTheme: 'dark',
});

function resolve(t: Theme): 'light' | 'dark' {
  if (t === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return t;
}

function applyClass(isDark: boolean) {
  document.documentElement.classList.toggle('dark', isDark);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = typeof window !== 'undefined' && localStorage.getItem('theme');
    return (stored as Theme | null) ?? 'dark';
  });
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() => {
    const stored = typeof window !== 'undefined' && localStorage.getItem('theme');
    const t = (stored as Theme | null) ?? 'dark';
    return resolve(t);
  });

  // Apply on mount
  useEffect(() => {
    applyClass(resolve(theme) === 'dark');
  }, []);

  // Sync when theme changes
  useEffect(() => {
    const r = resolve(theme);
    setResolvedTheme(r);
    applyClass(r === 'dark');
  }, [theme]);

  // Follow OS changes when in system mode
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (theme === 'system') {
        const r = resolve('system');
        setResolvedTheme(r);
        applyClass(r === 'dark');
      }
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme]);

  const prefersReducedMotion = useRef(
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const setTheme = (t: Theme, originEl?: HTMLElement | null) => {
    const doSwitch = () => {
      setThemeState(t);
      try { localStorage.setItem('theme', t); } catch { /* ignore */ }
    };

    // View Transitions API circular reveal from toggle button
    const supportsVT = typeof document !== 'undefined' && 'startViewTransition' in document;
    if (supportsVT && !prefersReducedMotion.current && originEl) {
      const rect = originEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.hypot(
        Math.max(cx, window.innerWidth - cx),
        Math.max(cy, window.innerHeight - cy)
      );

      (document as Document & { startViewTransition: (cb: () => void) => { ready: Promise<void> } })
        .startViewTransition(doSwitch)
        .ready.then(() => {
          const isDark = resolve(t) === 'dark';
          const clip = `circle(${maxR}px at ${cx}px ${cy}px)`;
          const clip0 = `circle(0px at ${cx}px ${cy}px)`;
          document.documentElement.animate(
            { clipPath: isDark ? [clip0, clip] : [clip, clip0] },
            { duration: 400, easing: 'ease-in-out', pseudoElement: isDark ? '::view-transition-new(root)' : '::view-transition-old(root)' }
          );
        })
        .catch(() => { /* VT not ready */ });
    } else {
      doSwitch();
    }
  };

  return <Ctx.Provider value={{ theme, setTheme, resolvedTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
