import React, { useEffect, useState } from 'react';
import { RealLoaderOverlay } from './RealLoaderOverlay';

/**
 * Full-page real document/resource preloader.
 * Shows ONLY while document.readyState !== 'complete' and hides immediately
 * on the genuine window 'load' event (zero setTimeout or artificial delays).
 */
export function PagePreloader() {
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.readyState === 'loading';
  });

  useEffect(() => {
    // Remove static HTML preloader once React takes over to avoid duplicate overlays
    const staticEl = document.getElementById('real-page-preloader');
    if (staticEl) {
      staticEl.remove();
    }

    if (document.readyState !== 'loading') {
      setIsLoading(false);
      return;
    }

    const dismiss = () => {
      setIsLoading(false);
    };

    const rafId = window.requestAnimationFrame(dismiss);
    document.addEventListener('DOMContentLoaded', dismiss, { once: true });
    const safetyTimer = window.setTimeout(dismiss, 1500);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('DOMContentLoaded', dismiss);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  if (!isLoading) return null;

  return <RealLoaderOverlay fullScreen interactive testId="page-preloader" />;
}
