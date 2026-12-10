import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '../components/Providers';
import '../index.css';

export const metadata: Metadata = {
  title: 'MEXICANA — More Than Friends.',
  description:
    'More Than Friends. Explore photographs, videos, trips, albums, and unforgettable memories of the MEXICANA crew.',
  icons: {
    icon: '/favicon.svg',
  },
  openGraph: {
    siteName: 'MEXICANA',
    title: 'MEXICANA — More Than Friends.',
    description:
      'Our people. Our story. Our memories. Explore the official digital friendship archive of MEXICANA.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MEXICANA — More Than Friends.',
    description:
      'Our people. Our story. Our memories. Explore the official digital friendship archive of MEXICANA.',
  },
};

export const viewport: Viewport = {
  themeColor: '#101010',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="bg-[#101010] text-[#F5F3EC]">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=JetBrains+Mono:wght@400;500&family=Manrope:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#101010] text-[#F5F3EC] antialiased selection:bg-[#E64C36]/30 selection:text-[#F5F3EC]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
