import type { Metadata, Viewport } from "next";
import "./globals.css";
import { I18nProvider } from "@/components/i18n-provider";
import { getI18n } from "@/lib/i18n/server";
import { PwaProvider } from "@/components/pwa-provider";
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#246b55",
};
export const metadata: Metadata = {
  title: "Staydesk · Reservation manager",
  description:
    "One calm workspace for your properties, reservations, and channel calendars.",
  applicationName: "Staydesk",
  appleWebApp: { capable: true, title: "Staydesk", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  formatDetection: { telephone: false },
};
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { locale } = await getI18n();
  return (
    <html lang={locale}>
      <body>
        <I18nProvider initialLocale={locale}>
          <PwaProvider>{children}</PwaProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
