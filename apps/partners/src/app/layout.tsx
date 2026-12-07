import { getFieldModeBootstrap } from '@/lib/field-mode';
import { brand } from '@homental/shared';
import type { Metadata, Viewport } from 'next';
import { PartnerRoleGate } from '@/components/layout/PartnerRoleGate';
import { PartnersBottomNav } from '@/components/layout/PartnersBottomNav';
import { PartnersHeader } from '@/components/layout/PartnersHeader';
import { PwaRuntime } from '@homental/ui/pwa';
import './globals.css';

export const metadata: Metadata = {
  applicationName: 'هومنتال همکاران',
  title: 'هومنتال همکاران — پنل کارشناسان، فروشندگان و مدیریت',
  description:
    'سامانه یکپارچه همکاران هومنتال: پنل نصاب‌ها، تأمین کالا، فروشندگان، مدیریت شعب و ابرادمین.',
  appleWebApp: {
    capable: true,
    title: 'هومنتال همکاران',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: brand.ink,
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: getFieldModeBootstrap() }} /></head>
      <body className="min-h-[100dvh] font-sans">
        <a href="#portal-content" className="skip-link">رفتن به محتوای اصلی</a>
        <PwaRuntime />
        <PartnersHeader />
        <div id="portal-content" tabIndex={-1} className="safe-bottom-nav-offset">
          <PartnerRoleGate>{children}</PartnerRoleGate>
        </div>
        <PartnersBottomNav />
      </body>
    </html>
  );
}
