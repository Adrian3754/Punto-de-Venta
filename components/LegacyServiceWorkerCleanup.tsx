"use client";

import { useEffect } from "react";

export default function LegacyServiceWorkerCleanup() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const appScope = new URL("/", window.location.origin).href;
    const legacyWorkerUrl = new URL("/sw.js", window.location.origin).href;

    void navigator.serviceWorker
      .getRegistrations()
      .then(async (registrations) => {
        const legacyRegistrations = registrations.filter(
          (registration) =>
            registration.scope === appScope &&
            [registration.active, registration.waiting, registration.installing].some(
              (worker) => worker?.scriptURL === legacyWorkerUrl
            )
        );
        const results = await Promise.all(
          legacyRegistrations.map((registration) => registration.unregister())
        );
        if (results.some((unregistered) => !unregistered)) {
          console.warn("No se pudo retirar un service worker antiguo de Moto Repuestos.");
        }
      })
      .catch((error: unknown) => {
        console.error("No se pudo revisar el service worker anterior:", error);
      });
  }, []);

  return null;
}
