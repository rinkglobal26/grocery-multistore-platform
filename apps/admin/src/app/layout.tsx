import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'GroceryOS Admin',
  description: 'Run your store.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
