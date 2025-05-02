import type { ReactNode } from 'react';

// Layout for authentication pages (Login, Sign Up)
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    // Removed the specific background gradient from here
    // The main layout or individual pages can handle background styling
    <div className="flex min-h-screen items-center justify-center">
      {children}
    </div>
  );
}
