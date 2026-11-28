import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// ─── Fonts (include latin-ext for Azerbaijani ə ş ğ ı İ ç ö ü) ─
const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

// ─── Metadata ─────────────────────────────────────────────────
export const metadata: Metadata = {
  title: 'Meşə Yanğınları — İnteraktiv Simulyasiya | Mülki Müdafiə',
  description:
    'Meşə yanğınları ilə mübarizə mövzusunda interaktiv 3D təhsil simulyasiyası. ' +
    'Yanğın davranışını öyrənin, qərar qəbul edin və mülki müdafiə prosedurlarını kəşf edin.',
  keywords: [
    'mülki müdafiə',
    'meşə yanğını',
    'simulyasiya',
    'interaktiv',
    'Azərbaycan',
  ],
};

// ─── Root Layout ──────────────────────────────────────────────
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="az" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans bg-forest-950 text-text-primary antialiased overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
