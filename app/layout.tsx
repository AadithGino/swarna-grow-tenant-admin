import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import { Providers } from "@/src/app/providers";
import {
  SPA_POPSTATE_GUARD,
  VINEXT_STATIC_LOCATION_BOOTSTRAP,
  VINEXT_STATIC_LOCATION_BOOTSTRAP_LATE,
} from "@/src/lib/vinext-static-location-bootstrap";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "SwarnaGrow — Gold Savings",
  description: "Secure jewellery savings and customer servicing portal",
  icons: {
    icon: [
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/brand/favicon-32.png",
    apple: "/brand/apple-touch-icon.png",
  },
  // Lets staff install the admin as an app (see public/manifest.webmanifest and public/sw.js).
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Swarna Grow", statusBarStyle: "default" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} antialiased`}>
        <Script id="sg-static-location-bootstrap" strategy="beforeInteractive">
          {VINEXT_STATIC_LOCATION_BOOTSTRAP}
        </Script>
        <Script id="sg-spa-popstate-guard" strategy="beforeInteractive">
          {SPA_POPSTATE_GUARD}
        </Script>
        <Providers>{children}</Providers>
        <Toaster richColors position="top-right" />
        <Script id="sg-static-location-bootstrap-late" strategy="afterInteractive">
          {VINEXT_STATIC_LOCATION_BOOTSTRAP_LATE}
        </Script>
      </body>
    </html>
  );
}
