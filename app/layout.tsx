import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "HIMS – Hospital Information Management System", description: "Hospital Information Management System (demo)" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b7a70" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
