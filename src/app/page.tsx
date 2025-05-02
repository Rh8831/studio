import { headers } from 'next/headers';
import { IpAuthorizationForm } from '@/components/ip-authorization-form';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Wifi } from 'lucide-react';

// Function to get client IP address from headers
function getClientIp(): string | null {
  const headersList = headers();
  // Check standard headers first
  let ip = headersList.get('x-forwarded-for')?.split(',')[0].trim();
  if (ip) return ip;

  ip = headersList.get('x-real-ip');
  if (ip) return ip;

  // Fallback for development or direct connections
  ip = headersList.get('remote-addr');
  if (ip) return ip;

  // Cloudflare specific header
  ip = headersList.get('cf-connecting-ip');
  if (ip) return ip;

  // Vercel specific header (might be deprecated)
  ip = headersList.get('x-vercel-forwarded-for');
   if (ip) return ip;

  // If running locally without reverse proxy, this might be ::1 or 127.0.0.1
  // This might not be the *public* IP, but it's the best guess from headers.
  // A client-side fetch might be needed for the *public* IP in some scenarios,
  // but we'll rely on server headers for now.
  return null;
}


export default function Home() {
  const clientIp = getClientIp();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary">
      <Card className="w-full max-w-md shadow-lg rounded-xl border border-border">
        <CardHeader className="text-center">
           <div className="flex justify-center mb-4">
             <Wifi className="h-12 w-12 text-accent" />
           </div>
          <CardTitle className="text-2xl font-bold text-foreground">ControlD Manager</CardTitle>
          <CardDescription className="text-muted-foreground">Authorize your IP Address</CardDescription>
        </CardHeader>
        <CardContent>
          <IpAuthorizationForm detectedIp={clientIp} />
        </CardContent>
      </Card>
      <footer className="mt-8 text-center text-muted-foreground text-sm">
        Powered by Firebase Studio & Next.js
      </footer>
    </main>
  );
}
