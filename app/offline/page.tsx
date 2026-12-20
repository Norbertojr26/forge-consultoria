import Image from "next/image";

// Fallback servido pelo Service Worker quando a navegação falha offline.
// Precisa ser auto-contido (nenhuma chamada de rede): texto estático + logo.
export const metadata = { title: "Sem conexão · FORGE" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#111113] px-6 text-center text-white">
      <Image src="/assets/forge-logo.svg" alt="FORGE" width={72} height={132} priority />
      <div className="max-w-sm space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Você está offline</h1>
        <p className="text-sm text-chumbo-100/70">
          O app precisa de internet pra carregar essa tela. Verifica o Wi-Fi ou os dados móveis
          e tenta de novo.
        </p>
      </div>
      <p className="text-xs text-chumbo-100/50">O treino que você já abriu hoje continua disponível na aba Treino.</p>
    </main>
  );
}
