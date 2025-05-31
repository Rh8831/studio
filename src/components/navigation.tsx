
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger, SheetClose } from '@/components/ui/sheet';
import { Menu, ShieldCheck, HomeIcon, SparklesIcon, KeyIcon } from 'lucide-react';
import { ModeToggle } from './mode-toggle';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export function Navigation() {
  const pathname = usePathname();
  const [currentHash, setCurrentHash] = useState('');
  const [year, setYear] = useState(new Date().getFullYear()); 

  useEffect(() => {
    const updateHash = () => setCurrentHash(window.location.hash);
    updateHash(); 

    setYear(new Date().getFullYear()); 

    window.addEventListener('hashchange', updateHash);
    return () => {
      window.removeEventListener('hashchange', updateHash);
    };
  }, []); 

  const navLinks = [
    { href: '/', label: 'Home', icon: HomeIcon },
    { href: '/#activate', label: 'Activate', icon: KeyIcon },
    { href: '/#features', label: 'Features', icon: SparklesIcon },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-nebula-border/30 bg-nebula-bg/90 backdrop-blur-md supports-[backdrop-filter]:bg-nebula-bg/80">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-6 relative"> {/* Added justify-between and relative */}
        {/* Logo Area */}
        <Link href="/" className="flex items-center gap-2 text-nebula-foreground">
          <ShieldCheck className="h-7 w-7 text-nebula-primary" /> {/* Icon remains primary */}
          <span className="text-2xl font-heading text-nebula-foreground"> {/* Text uses foreground */}
            <span>ControlD</span>
            <span className="ml-1">Manager</span>
          </span>
        </Link>

        {/* Centered Navigation Links for Desktop */}
        <nav className="hidden md:flex absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 items-center gap-6 text-sm font-medium">
          {navLinks.map((link) => {
            const isActive = (pathname === link.href) || (link.href.includes('#') && (pathname + currentHash === link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`transition-colors ${isActive ? 'text-nebula-primary font-semibold glow-text-primary' : 'text-nebula-muted-foreground hover:text-nebula-primary'}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        
        {/* Right Side Controls: Mode Toggle & Mobile Menu */}
        <div className="flex items-center gap-2">
          <ModeToggle />
          <div className="md:hidden">
            <Sheet>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="text-nebula-foreground hover:bg-nebula-primary/10 hover:text-nebula-primary">
                      <Menu className="h-6 w-6" />
                      <span className="sr-only">Toggle navigation menu</span>
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="bg-nebula-card-bg text-nebula-foreground border-l border-nebula-border/50 w-[280px] sm:w-[320px] p-6">
                    <div className="flex flex-col h-full">
                      <nav className="grid gap-4 text-base font-medium mt-8 flex-grow">
                          {navLinks.map((link) => {
                             const isActive = (pathname === link.href) || (link.href.includes('#') && (pathname + currentHash === link.href));
                            return (
                                <SheetClose asChild key={link.href}>
                                  <Link
                                      href={link.href}
                                      className={`flex items-center gap-3 rounded-md px-3 py-2.5 transition-all hover:bg-nebula-primary/10 hover:text-nebula-primary ${isActive ? 'bg-nebula-primary/10 text-nebula-primary font-semibold' : 'text-nebula-muted-foreground'}`}
                                  >
                                      <link.icon className="h-5 w-5" />
                                      {link.label}
                                  </Link>
                                </SheetClose>
                            );
                          })}
                      </nav>
                      <div className="mt-auto border-t border-nebula-border/30 pt-4">
                        <p className="text-xs text-nebula-muted-foreground text-center">&copy; {year} ControlD Manager</p>
                      </div>
                    </div>
                </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}
