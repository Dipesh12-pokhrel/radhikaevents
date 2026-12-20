import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Radhika Events & Co. | Butwal",
  description: "Premium event planning and management in Nepal.",
  icons: { icon: "/radhika-logo.png" }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
