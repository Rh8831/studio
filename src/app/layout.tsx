
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { Navigation } from '@/components/navigation';
import { ThemeProvider } from "@/components/theme-provider";

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'], // Keep latin for font characters, actual text is handled by content
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'], // Keep latin for font characters
});

export const metadata: Metadata = {
  title: 'ControlD Manager Pro | مدیر کنترل دی پرو', // Updated title
  description: 'سرویس خود را مدیریت کنید - حریم خصوصی، امنیت، کنترل | Manage Your ControlD Service - Privacy, Security, Control', // Updated description
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning> {/* Set lang="fa" and dir="rtl" */}
      {/* Removed whitespace here */}
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <Navigation />
          <div className="pt-16">
              {children}
          </div>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}

    