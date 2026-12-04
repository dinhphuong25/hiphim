"use client";

import { useEffect } from 'react';

export function PWAInstaller() {
  useEffect(() => {
    // Gỡ bỏ các Service Worker cũ/zombie để tránh kẹt request mạng hoặc treo điều hướng trang
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((r) => {
          r.unregister().catch(() => {});
        });
      }).catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => {
          keys.forEach((key) => {
            caches.delete(key).catch(() => {});
          });
        }).catch(() => {});
      }
    }
  }, []);

  return null;
}

export function PerformanceMonitor() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;

    const initVitals = () => {
      import('web-vitals').then(({ onCLS, onINP, onFCP, onLCP, onTTFB }) => {
        const report = (metric: { name: string; value: number }) => {
          console.log(`[Vitals] ${metric.name}:`, Math.round(metric.value), 'ms');
        };
        onCLS(report);
        onINP(report);
        onFCP(report);
        onLCP(report);
        onTTFB(report);
      }).catch(() => {});
    };

    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(initVitals, { timeout: 4000 });
    } else {
      setTimeout(initVitals, 2000);
    }
  }, []);

  return null;
}
