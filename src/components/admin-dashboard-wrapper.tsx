'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ShieldAlert, KeyRound } from 'lucide-react';
import { verifyAdminCredentials } from '@/app/actions'; // Action to verify credentials
import AdminDashboardContent from './admin-dashboard-content'; // The actual dashboard UI

export default function AdminDashboardWrapper() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsChecking(true);
    const result = await verifyAdminCredentials(username, password);
    if (result.success) {
      setIsLoggedIn(true);
    } else {
      setError(result.message);
    }
    setIsChecking(false);
  };

  // If logged in, show the dashboard content
  if (isLoggedIn) {
    return <AdminDashboardContent />;
  }

  // Otherwise, show the login form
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
              {isChecking ? 'Checking...' : 'Login'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}