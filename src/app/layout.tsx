
import type { Metadata } from 'next';
import { Inter, Rajdhani } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { Navigation } from '@/components/navigation';
import { ThemeProvider } from "@/components/theme-provider";

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter', // Using CSS variable for Inter
});

const rajdhani = Rajdhani({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-rajdhani', // Using CSS variable for Rajdhani
});

export const metadata: Metadata = {
  title: 'ControlD Manager Pro - Nebula Nexus',
  description: 'Revolutionize Your Internet: Advanced IP Authorization Services',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body className={`${inter.variable} ${rajdhani.variable} font-sans antialiased flex flex-col min-h-screen`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark" // Default to Nebula dark theme
          enableSystem
          disableTransitionOnChange
        >
          <Navigation />
          <main className="flex-grow"> {/* Removed pt-16, hero will manage its own top spacing */}
            {children}
          </main>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
