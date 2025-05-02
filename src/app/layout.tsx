import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { Navigation } from '@/components/navigation';
import { ThemeProvider } from "@/components/theme-provider";
// import { AuthProvider } from '@/context/auth-context'; // No longer needed

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'ControlD Manager Pro', // Updated title
  description: 'Manage Your ControlD Service - Privacy, Security, Control', // Updated description
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning> {/* suppressHydrationWarning for next-themes */}
      {/* Removed whitespace here */}
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {/* AuthProvider removed */}
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <Navigation /> {/* Add Navigation */}
          <div className="pt-16"> {/* Add padding-top to avoid content overlap with fixed nav */}
              {children}
          </div>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
