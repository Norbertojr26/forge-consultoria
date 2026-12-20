"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "forge-install-dismissed-at";
const DISMISS_DAYS = 14;

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mql = window.matchMedia?.("(display-mode: standalone)");
  const iosStandalone = "standalone" in window.navigator && (window.navigator as { standalone?: boolean }).standalone === true;
  return (mql?.matches ?? false) || iosStandalone;
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
}

function wasDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

// Banner "Instalar app" — aparece na área do aluno quando o PWA é instalável
// (Android/Chrome/Edge dispara beforeinstallprompt) ou quando é iOS Safari
// (mostra o tutorial manual, já que iOS não expõe o prompt nativo).
export function InstallPrompt() {
  const [android, setAndroid] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (isStandalone() || wasDismissedRecently()) return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setAndroid(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    const iosCapable = isIos();
    if (iosCapable) {
      setIos(true);
      setHidden(false);
    }

    const onInstalled = () => {
      setHidden(true);
      setAndroid(null);
      try { localStorage.removeItem(DISMISS_KEY); } catch {}
    };
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
    setHidden(true);
  };

  const install = async () => {
    if (!android) return;
    await android.prompt();
    const { outcome } = await android.userChoice;
    if (outcome === "accepted") setHidden(true);
    else dismiss();
    setAndroid(null);
  };

  if (hidden) return null;

  return (
    <div className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl border border-white/10 bg-chumbo-900/95 p-4 shadow-2xl backdrop-blur-md md:left-auto md:right-6 md:bottom-6">
      <button
        type="button"
        onClick={dismiss}
        className="absolute right-2 top-2 rounded-full p-1.5 text-chumbo-100/60 hover:bg-white/5 hover:text-white"
        aria-label="Dispensar"
      >
        <X className="size-4" />
      </button>
      <div className="flex gap-3 pr-5">
        <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Instalar FORGE no celular</p>
          {ios ? (
            <p className="mt-1 text-xs leading-relaxed text-chumbo-100/70">
              No Safari toca em <span className="whitespace-nowrap font-semibold text-white">Compartilhar</span>
              <span aria-hidden> ↑</span> e depois em <span className="whitespace-nowrap font-semibold text-white">Adicionar à Tela de Início</span>.
            </p>
          ) : (
            <p className="mt-1 text-xs leading-relaxed text-chumbo-100/70">
              Abre em tela cheia, funciona offline e você recebe notificações de treino e check-in.
            </p>
          )}
          {android && (
            <button
              type="button"
              onClick={install}
              className="mt-3 rounded-full bg-orange px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-black hover:brightness-110"
            >
              Instalar agora
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
