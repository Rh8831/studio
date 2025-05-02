'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LayoutDashboard } from 'lucide-react';

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // If not loading and no user, redirect to login
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  // Optional: Show loading state or null while checking auth/redirecting
  if (loading || !user) {
    return null; // Or a loading spinner
  }

  // Render dashboard content if user is logged in
  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary">
       <Card className="w-full max-w-2xl shadow-lg rounded-xl border border-border">
         <CardHeader className="text-center">
           <div className="flex justify-center mb-4">
             <LayoutDashboard className="h-12 w-12 text-accent" />
           </div>
           <CardTitle className="text-2xl font-bold text-foreground">Dashboard</CardTitle>
           <CardDescription className="text-muted-foreground">Welcome, {user.email}!</CardDescription>
         </CardHeader>
         <CardContent>
           <p className="text-center text-foreground">
             This is your protected dashboard area. More features coming soon!
           </p>
           {/* Add more dashboard components here */}
           <div className="mt-6 p-4 border rounded-md bg-secondary/50">
                <h3 className="font-semibold text-foreground mb-2">Your Account Status:</h3>
                {/* TODO: Fetch user activation status from Firestore */}
                <p className="text-sm text-muted-foreground">Activation status will be shown here.</p>
           </div>
         </CardContent>
       </Card>
     </main>
  );
}
