
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ShieldAlert, KeyRound, Loader2 } from 'lucide-react';
import { verifyAdminCredentials, type AdminSessionData } from '@/app/actions'; // AdminSessionData
import AdminDashboardContent from './admin-dashboard-content';

const ADMIN_SESSION_KEY = 'admin_session_data_v2'; // Changed key to avoid conflicts with old structure

export default function AdminDashboardWrapper() {
  const [loggedInAdmin, setLoggedInAdmin] = useState<AdminSessionData | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(true);


  useEffect(() => {
    // Try to load session from localStorage on initial mount
    try {
        const storedSession = localStorage.getItem(ADMIN_SESSION_KEY);
        if (storedSession) {
            const sessionData = JSON.parse(storedSession) as AdminSessionData;
            // Basic validation: check if essential fields exist
            if (sessionData && sessionData.id && sessionData.username && sessionData.role) {
                 setLoggedInAdmin(sessionData);
            } else {
                localStorage.removeItem(ADMIN_SESSION_KEY); // Clear invalid session
            }
        }
    } catch (e) {
        console.error("Error loading admin session from localStorage:", e);
        localStorage.removeItem(ADMIN_SESSION_KEY);
    }
    setIsLoadingSession(false);
  }, []);

  const updateAdminSession = (updatedAdminData: AdminSessionData) => {
    setLoggedInAdmin(updatedAdminData);
     try {
          localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(updatedAdminData));
      } catch (e) {
          console.error("Error updating admin session in localStorage:", e);
      }
  };


  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsChecking(true);
    const result = await verifyAdminCredentials(username, password);
    if (result.success && result.admin) {
      // result.admin is already AdminSessionData (password omitted by server action)
      setLoggedInAdmin(result.admin);
      try {
          localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(result.admin));
      } catch (e) {
          console.error("Error saving admin session to localStorage:", e);
          // Proceed without localStorage if it fails
      }
    } else {
      setError(result.message);
      localStorage.removeItem(ADMIN_SESSION_KEY);
    }
    setIsChecking(false);
  };

  const handleLogout = () => {
    setLoggedInAdmin(null);
    setUsername('');
    setPassword('');
    setError(null);
    localStorage.removeItem(ADMIN_SESSION_KEY);
  };

  if (isLoadingSession) {
      return (
        <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 bg-gradient-to-br from-background to-secondary/30">
            <Loader2 className="h-12 w-12 animate-spin text-accent" />
            <p className="mt-4 text-muted-foreground">Loading session...</p>
        </main>
      );
  }


  if (loggedInAdmin) {
    return <AdminDashboardContent loggedInAdmin={loggedInAdmin} onLogout={handleLogout} onSessionUpdate={updateAdminSession} />;
  }

  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 bg-gradient-to-br from-background to-secondary/30">
      <Card className="w-full max-w-md shadow-lg border border-border">
        <CardHeader className="text-center">
          <KeyRound className="h-12 w-12 mx-auto text-accent" />
          <CardTitle>Admin Access</CardTitle>
          <CardDescription>Please log in to access the dashboard.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={isChecking}
                className="text-foreground"
                autoComplete="username"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isChecking}
                className="text-foreground"
                autoComplete="current-password"
              />
            </div>
            {error && (
              <Alert variant="destructive">
                <ShieldAlert className="h-4 w-4" />
                <AlertTitle>Login Failed</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isChecking}>
              {isChecking ? <><Loader2 className="mr-2 h-4 w-4 animate-spin"/>Checking...</> : 'Login'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

