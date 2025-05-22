
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger, SheetClose } from '@/components/ui/sheet'; // Added SheetClose
import { Menu, ShieldCheck, KeyRound } from 'lucide-react';
import { ModeToggle } from './mode-toggle';
import { usePathname } from 'next/navigation'; // To close sheet on navigation

export function Navigation() {
  const pathname = usePathname();
  const navLinks = [
    { href: '/', label: 'Home / Activate' },
    { href: '/terms', label: 'Terms' },
    { href: '/privacy', label: 'Privacy' },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/80 bg-background/90 backdrop-blur-lg supports-[backdrop-filter]:bg-background/70">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2.5 font-semibold text-foreground">
          <ShieldCheck className="h-7 w-7 text-primary" />
          <span className="text-lg">ControlD Manager</span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`transition-colors hover:text-primary ${pathname === link.href ? 'text-primary font-semibold' : 'text-muted-foreground'}`}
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
                <Button variant="outline" size="icon" className="border-border hover:bg-accent/50">
                    <Menu className="h-6 w-6" />
                    <span className="sr-only">Toggle navigation menu</span>
                </Button>
                </SheetTrigger>
                <SheetContent side="right" className="bg-background text-foreground w-[280px] sm:w-[320px] p-6">
                    <div className="flex flex-col h-full">
                      <nav className="grid gap-4 text-base font-medium mt-8 flex-grow">
                          {navLinks.map((link) => (
                            <SheetClose asChild key={link.href}>
                              <Link
                                  href={link.href}
                                  className={`flex items-center gap-3 rounded-md px-3 py-2.5 transition-all hover:bg-accent/10 hover:text-primary ${pathname === link.href ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground'}`}
                              >
                                  {link.href === '/' && <KeyRound className="h-5 w-5" />}
                                  {link.label}
                              </Link>
                            </SheetClose>
                          ))}
                      </nav>
                      <div className="mt-auto border-t border-border pt-4">
                        <p className="text-xs text-muted-foreground text-center">&copy; {new Date().getFullYear()} ControlD Manager</p>
                      </div>
                    </div>
                </SheetContent>
            </Sheet>
        </div>
      </div>
    </header>
  );
}
