import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Staydesk · Reservation manager",
  description:
    "One calm workspace for your properties, reservations, and channel calendars.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
