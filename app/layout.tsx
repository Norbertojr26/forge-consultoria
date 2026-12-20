import type { Metadata, Viewport } from "next";
import { Archivo_Black, Doto, Inter, JetBrains_Mono } from "next/font/google";
import { ptBR } from "@clerk/localizations";
import { ClerkProvider } from "@clerk/nextjs";
import { PwaRegister } from "@/components/app/pwa-register";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const archivoBlack = Archivo_Black({
  variable: "--font-archivo-black",
  weight: "400",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Fonte matricial (pontos) para os números de destaque do painel
const doto = Doto({
  variable: "--font-doto",
  weight: ["700", "900"],
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FORGE Consultoria",
  description: "Consultoria de treino e dieta com acompanhamento semanal.",
  applicationName: "FORGE",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "FORGE",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#111113",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body
        className={`${archivoBlack.variable} ${inter.variable} ${jetbrainsMono.variable} ${doto.variable}`}
      >
        <ClerkProvider
          localization={ptBR}
          appearance={{
            variables: {
              colorPrimary: "#ff5b14",
              colorBackground: "#111113",
              colorForeground: "#ffffff",
              colorInput: "#16161a",
              colorInputForeground: "#ffffff",
              colorNeutral: "#d4d4dc",
              borderRadius: "0.25rem",
            },
          }}
        >
          {children}
          <Toaster />
          <PwaRegister />
        </ClerkProvider>
      </body>
    </html>
  );
}
