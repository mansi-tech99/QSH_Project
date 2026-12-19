import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'QSH Store | Quick Solution Hub LLP',
    template: '%s | QSH Store',
  },
  description:
    'Shop curated electronics, workspace gear, and everyday lifestyle essentials from Quick Solution Hub LLP with secure payments and fast delivery across India.',
  icons: {
    icon: '/qsh-store-logo.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
