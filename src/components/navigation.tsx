'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Menu, ShieldCheck, KeyRound } from 'lucide-react'; // Removed Settings
import { ModeToggle } from './mode-toggle';

export function Navigation() {
  // Admin link is removed. Access is via the secret path directly.
  const navLinks = [
    { href: '/', label: 'Home / Activate' },
    // { href: `/${process.env.NEXT_PUBLIC_ADMIN_ROUTE_SECRET}`, label: 'Admin' }, // Removed dynamic link too for security
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold text-foreground">
          <ShieldCheck className="h-6 w-6 text-accent" />
          <span>ControlD Manager</span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="transition-colors hover:text-foreground/80 text-foreground/60"
            >
              {link.label}
            </Link>
          ))}
          <ModeToggle />
        </nav>

        {/* Mobile Navigation */}
        <div className="md:hidden flex items-center gap-2">
            <ModeToggle />
            <Sheet>
                <SheetTrigger asChild>
                <Button variant="outline" size="icon">
                    <Menu className="h-6 w-6" />
                    <span className="sr-only">Toggle navigation menu</span>
                </Button>
                </SheetTrigger>
                <SheetContent side="right">
                    <nav className="grid gap-6 text-lg font-medium mt-8">
                        {navLinks.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                             onClick={() => {
                               // Close sheet on navigation
                                const closeButton = document.querySelector('[data-radix-dialog-close]');
                                if (closeButton instanceof HTMLElement) {
                                  closeButton.click();
                                }
                              }}
                        >
                            {link.href === '/' && <KeyRound className="h-5 w-5" />}
                            {/* {link.href.includes(process.env.NEXT_PUBLIC_ADMIN_ROUTE_SECRET || 'fallback-admin') && <Settings className="h-5 w-5" />} Removed */}
                            {link.label}
                        </Link>
                        ))}
                    </nav>
                </SheetContent>
            </Sheet>
        </div>
      </div>
    </header>
  );
}