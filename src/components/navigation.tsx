'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Menu, ShieldCheck, LogOut, User } from 'lucide-react';
import { useAuth } from '@/context/auth-context'; // Import useAuth hook
import { auth } from '@/lib/firebase'; // Import potentially undefined auth for sign out
import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { ModeToggle } from './mode-toggle'; // Import ModeToggle

export function Navigation() {
  const { user, loading } = useAuth(); // Get user state and loading status
  const router = useRouter();
  const { toast } = useToast();

  const handleSignOut = async () => {
    if (!auth) {
      console.error('Sign out error: Firebase Auth is not initialized.');
      toast({ title: 'Error', description: 'Logout failed due to configuration issue.', variant: 'destructive' });
      return;
    }
    try {
      await signOut(auth);
      toast({ title: 'Logged Out', description: 'You have been successfully logged out.' });
      router.push('/'); // Redirect to homepage after logout
    } catch (error) {
      console.error('Sign out error:', error);
      toast({ title: 'Error', description: 'Failed to log out.', variant: 'destructive' });
    }
  };


  const navLinks = [
    { href: '/', label: 'Home' },
    ...(user
      ? [ // Links for logged-in users
          { href: '/dashboard', label: 'Dashboard' },
          { href: '/payment', label: 'Payment' },
          // Add admin link conditionally if user is admin (requires fetching admin status)
          // { href: '/admin', label: 'Admin' },
        ]
      : [ // Links for logged-out users
          { href: '/login', label: 'Login' },
          { href: '/signup', label: 'Sign Up' },
        ]),
      // TODO: Add Admin link dynamically based on user role from Firestore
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
          <ModeToggle /> {/* Add ModeToggle */}
          {!loading && user && (
             <>
               <span className="text-foreground/60 text-xs flex items-center gap-1">
                 <User className="h-3 w-3"/> {user.email}
               </span>
               <Button variant="ghost" size="sm" onClick={handleSignOut} className="text-foreground/60 hover:text-foreground/80">
                 <LogOut className="h-4 w-4 mr-1" /> Logout
               </Button>
             </>
          )}
        </nav>

        {/* Mobile Navigation */}
        <div className="md:hidden flex items-center gap-2">
            <ModeToggle /> {/* Add ModeToggle for mobile */}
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
                    >
                        {link.label}
                    </Link>
                    ))}
                    {!loading && user && (
                      <>
                        <div className="border-t pt-4 mt-4">
                             <span className="flex items-center gap-2 px-2.5 text-sm text-muted-foreground">
                               <User className="h-4 w-4"/> {user.email}
                             </span>
                            <Button variant="ghost" onClick={handleSignOut} className="w-full justify-start mt-2 text-muted-foreground hover:text-foreground">
                                <LogOut className="h-5 w-5 mr-2" /> Logout
                            </Button>
                        </div>
                      </>
                    )}
                </nav>
                </SheetContent>
            </Sheet>
        </div>
      </div>
    </header>
  );
}
