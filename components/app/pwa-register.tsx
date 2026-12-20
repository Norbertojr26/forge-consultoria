"use client";

import { useEffect } from "react";

// Registra o Service Worker no primeiro mount. Passado uma vez via layout,
// fica em sessão em qualquer página do app. No desenvolvimento (localhost http)
// os navegadores aceitam SW; em produção o HTTPS é obrigatório e já é atendido.
export function PwaRegister() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

        // Se já tem um SW esperando ativação (versão nova baixada), aplica logo.
        if (reg.waiting) reg.waiting.postMessage("SKIP_WAITING");

        reg.addEventListener("updatefound", () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.addEventListener("statechange", () => {
            // Nova versão instalada enquanto a antiga ainda controla a aba → ativa.
            if (sw.state === "installed" && navigator.serviceWorker.controller) {
              sw.postMessage("SKIP_WAITING");
            }
          });
        });
      } catch (err) {
        // Falha de registro não deve quebrar a app — só loga no console pra debug.
        console.warn("[pwa] Service worker falhou ao registrar:", err);
      }
    };

    // Registra depois do load pra não concorrer com o primeiro paint.
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
