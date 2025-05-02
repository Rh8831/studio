'use client'; // Need client component for IP fetching and form interaction

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle, ShieldCheck, Zap, Globe, MonitorSmartphone, ArrowRight, KeyRound } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label'; // Import Label
import { useToast } from '@/hooks/use-toast';
import { authorizeIpWithCodeAction } from '@/app/actions'; // Import the new action
import { useTransition } from 'react';
import { Loader2, Wifi, XCircle } from 'lucide-react';


// Basic IP validation regex (simplified)
const IP_REGEX = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;

export default function Home() {
    const [detectedIp, setDetectedIp] = useState<string | null>(null);
    const [ipLoading, setIpLoading] = useState(true);
    const [manualIp, setManualIp] = useState<string>(''); // State for manual IP input
    const [accessCode, setAccessCode] = useState('');
    const [isAuthorizing, startAuthorizeTransition] = useTransition();
    const [dnsServers, setDnsServers] = useState<string[] | null>(null);
    const [authorizationError, setAuthorizationError] = useState<string | null>(null);
    const { toast } = useToast();


    // Fetch client IP address
    useEffect(() => {
        const fetchIp = async () => {
        setIpLoading(true);
        try {
            // Using a simple, CORS-enabled IP detection service
            const response = await fetch('https://api.ipify.org?format=json');
            if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            setDetectedIp(data.ip);
        } catch (error) {
            console.error("Failed to fetch IP address:", error);
            toast({
                title: 'IP Detection Failed',
                description: 'Could not automatically detect your IP address. Please enter it manually.',
                variant: 'warning', // Use warning variant
                duration: 5000,
            });
            // Leave detectedIp as null, user needs to input manually
        } finally {
            setIpLoading(false);
        }
        };

        fetchIp();
    }, [toast]); // Add toast to dependency array

    const handleAuthorizeWithCode = () => {
        setDnsServers(null);
        setAuthorizationError(null);

        const ipToAuthorize = manualIp.trim() || detectedIp; // Prioritize manual IP

        if (!accessCode) {
            toast({ title: 'Error', description: 'Please enter your access code.', variant: 'destructive' });
            return;
        }
        if (!ipToAuthorize) {
            toast({ title: 'Error', description: 'IP address is required. Either enter it manually or allow detection.', variant: 'destructive' });
            return;
        }
        // Basic validation for manual IP
        if (manualIp.trim() && !IP_REGEX.test(manualIp.trim())) {
            toast({ title: 'Invalid IP', description: 'Please enter a valid IPv4 address format.', variant: 'destructive'});
            return;
        }


        startAuthorizeTransition(async () => {
            const result = await authorizeIpWithCodeAction(accessCode, ipToAuthorize);

            if (result.success) {
                setDnsServers(result.dnsServers || ['76.76.2.113', '76.76.10.113']); // Fallback just in case
                toast({
                    title: 'Success!',
                    description: result.message || `IP address ${ipToAuthorize} authorized successfully.`,
                    variant: 'default',
                });
            } else {
                setAuthorizationError(result.message || 'Failed to authorize IP address.');
                toast({
                    title: 'Authorization Failed',
                    description: result.message || `Failed to authorize IP address ${ipToAuthorize}.`,
                    variant: 'destructive',
                });
            }
        });
    };

    // Determine the IP being used for the button label
    const ipForButton = manualIp.trim() || detectedIp;


  return (
    <div className="flex flex-col min-h-screen">
      {/* Hero Section */}
      <section className="w-full py-12 md:py-24 lg:py-32 xl:py-48 bg-gradient-to-br from-background to-secondary">
        <div className="container px-4 md:px-6">
          <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:gap-12 xl:grid-cols-[1fr_600px]">
             <Image
              src="https://picsum.photos/600/400"
              alt="Hero Abstract Art"
              width={600}
              height={400}
              className="mx-auto aspect-video overflow-hidden rounded-xl object-cover sm:w-full lg:order-last lg:aspect-square shadow-lg"
              data-ai-hint="abstract network security"
              priority // Prioritize loading hero image
            />
            <div className="flex flex-col justify-center space-y-4">
              <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-tighter sm:text-5xl xl:text-6xl/none text-foreground">
                  Take Control of Your Internet Experience
                </h1>
                <p className="max-w-[600px] text-muted-foreground md:text-xl">
                  ControlD provides advanced DNS filtering, proxy services, and device management to enhance your online privacy, security, and freedom. Simple, code-based access.
                </p>
              </div>
               {/* Removed CTA buttons related to payment */}
              <div className="flex flex-col gap-2 min-[400px]:flex-row">
                 <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
                     <a href="#activate">
                         Activate Service
                         <KeyRound className="ml-2 h-5 w-5" />
                     </a>
                 </Button>
                 <Button asChild variant="outline" size="lg">
                  <a href="#features">
                    Learn More
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

        {/* Activate Service Section */}
        <section id="activate" className="w-full py-12 md:py-24 lg:py-32 bg-background border-t">
            <div className="container px-4 md:px-6 max-w-2xl mx-auto">
            <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
                <KeyRound className="h-12 w-12 text-accent" />
                <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl text-foreground">Activate Your Service</h2>
                <p className="max-w-[600px] text-muted-foreground md:text-xl/relaxed">
                    Enter your access code and the IP address you wish to authorize. Your current IP is {ipLoading ? 'detecting...' : (detectedIp ? `detected as ${detectedIp}` : 'not detected')}.
                </p>
            </div>

            <Card className="w-full shadow-md border border-border">
                <CardContent className="pt-6">
                     <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="accessCode">
                                Access Code
                            </Label>
                             <Input
                                id="accessCode"
                                type="text"
                                placeholder="Enter your access code (e.g., CD-XXXXXXXX)"
                                value={accessCode}
                                onChange={(e) => setAccessCode(e.target.value)}
                                className="text-foreground placeholder:text-muted-foreground"
                                disabled={isAuthorizing}
                             />
                        </div>

                         <div className="space-y-2">
                             <Label htmlFor="manualIp">
                                 IP Address to Authorize (Optional)
                             </Label>
                             <Input
                                 id="manualIp"
                                 type="text"
                                 placeholder={detectedIp ? `Detected: ${detectedIp}` : 'Enter IP address'}
                                 value={manualIp}
                                 onChange={(e) => setManualIp(e.target.value)}
                                 className="text-foreground placeholder:text-muted-foreground font-mono"
                                 disabled={isAuthorizing}
                             />
                             <p className="text-xs text-muted-foreground">
                                 Leave blank to use your detected IP ({ipLoading ? '...' : detectedIp || 'None'}).
                             </p>
                         </div>

                         <Button onClick={handleAuthorizeWithCode} className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isAuthorizing || ipLoading || !ipForButton}>
                             {isAuthorizing ? (
                             <>
                                 <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                 Authorizing...
                             </>
                             ) : ipLoading && !manualIp.trim() ? ( // Show loading only if no manual IP is entered
                             <>
                                 <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                 Detecting IP...
                             </>
                             ) : !ipForButton ? (
                              <>
                                <XCircle className="mr-2 h-4 w-4" />
                                Enter or Detect IP
                              </>
                             ) : (
                             <>
                                 <Wifi className="mr-2 h-4 w-4" />
                                 Authorize IP {ipForButton}
                             </>
                             )}
                         </Button>
                     </div>

                    {authorizationError && (
                        <Alert variant="destructive" className="mt-6">
                        <XCircle className="h-4 w-4" />
                        <AlertTitle>Authorization Failed</AlertTitle>
                        <AlertDescription>
                            {authorizationError}
                        </AlertDescription>
                        </Alert>
                    )}

                    {dnsServers && (
                        <Alert variant="default" className="mt-6 border-accent text-foreground">
                        <CheckCircle className="h-4 w-4 text-accent" />
                        <AlertTitle className="text-accent font-semibold">Authorization Successful!</AlertTitle>
                        <AlertDescription className="mt-2 space-y-1">
                            <p>Your IP <span className="font-medium">{ipForButton}</span> has been authorized. Use the following DNS servers:</p>
                            <ul className="list-disc list-inside pl-2 font-mono text-sm">
                            {dnsServers.map((server) => (
                                <li key={server}>{server}</li>
                            ))}
                            </ul>
                        </AlertDescription>
                        </Alert>
                    )}

                    {!detectedIp && !ipLoading && !manualIp.trim() && ( // Show only if no IP detected AND no manual IP entered
                         <Alert variant="warning" className="mt-6">
                           <XCircle className="h-4 w-4" />
                           <AlertTitle>IP Detection Failed</AlertTitle>
                           <AlertDescription>
                             Could not detect your IP address. Please enter the IP you wish to authorize manually above.
                           </AlertDescription>
                         </Alert>
                    )}

                </CardContent>
            </Card>

            <p className="mt-6 text-center text-sm text-muted-foreground">
                Need an access code? Obtain one from an authorized third-party seller.
            </p>
            </div>
        </section>


      {/* Features Section */}
      <section id="features" className="w-full py-12 md:py-24 lg:py-32 bg-secondary/50">
        <div className="container px-4 md:px-6">
          <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
            <div className="space-y-2">
              <div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm text-secondary-foreground">Key Features</div>
              <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl text-foreground">Why Choose ControlD?</h2>
              <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                Unlock a faster, safer, and more private internet with our powerful suite of tools.
              </p>
            </div>
          </div>
          <div className="mx-auto grid max-w-5xl items-start gap-8 sm:grid-cols-2 md:gap-12 lg:grid-cols-3">
             {/* Feature items remain the same */}
             <div className="grid gap-1 text-center">
               <ShieldCheck className="h-10 w-10 mx-auto text-accent" />
              <h3 className="text-lg font-bold text-foreground">Enhanced Privacy</h3>
              <p className="text-sm text-muted-foreground">
                Block trackers, ads, and malicious domains. Keep your browsing habits private with secure DNS.
              </p>
            </div>
             <div className="grid gap-1 text-center">
                <Zap className="h-10 w-10 mx-auto text-accent" />
              <h3 className="text-lg font-bold text-foreground">Faster Browsing</h3>
              <p className="text-sm text-muted-foreground">
                Optimized DNS resolution means quicker website loading times and a smoother online experience.
              </p>
            </div>
            <div className="grid gap-1 text-center">
               <Globe className="h-10 w-10 mx-auto text-accent" />
              <h3 className="text-lg font-bold text-foreground">Global Proxy Network</h3>
              <p className="text-sm text-muted-foreground">
                Bypass geo-restrictions and access content from anywhere in the world with our reliable proxy service.
              </p>
            </div>
             <div className="grid gap-1 text-center">
                <MonitorSmartphone className="h-10 w-10 mx-auto text-accent" />
              <h3 className="text-lg font-bold text-foreground">Single Device Simplicity</h3>
              <p className="text-sm text-muted-foreground">
                Authorize one IP address per access code. Perfect for personal use or securing your main connection.
              </p>
            </div>
             <div className="grid gap-1 text-center">
                <CheckCircle className="h-10 w-10 mx-auto text-accent" />
              <h3 className="text-lg font-bold text-foreground">Customizable Filters</h3>
              <p className="text-sm text-muted-foreground">
                Tailor your filtering rules to block specific content categories, services, or create custom rules via the ControlD dashboard.
              </p>
            </div>
             <div className="grid gap-1 text-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                   <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                 </svg>
              <h3 className="text-lg font-bold text-foreground">Reliable Infrastructure</h3>
              <p className="text-sm text-muted-foreground">
                Built on a robust global network ensuring high uptime and consistent performance.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* DNS Info Section - Remains the same */}
       <section className="w-full py-12 md:py-24 lg:py-32 bg-background">
         <div className="container grid items-center justify-center gap-4 px-4 text-center md:px-6">
           <div className="space-y-3">
             <h2 className="text-3xl font-bold tracking-tighter md:text-4xl/tight text-foreground">
               ControlD Public DNS
             </h2>
             <p className="mx-auto max-w-[600px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
               Use our free, secure DNS servers for a basic privacy boost. Obtain an access code for advanced features.
             </p>
             <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-4">
                <Card className="bg-secondary/50 shadow-md">
                    <CardHeader>
                        <CardTitle className="text-lg">Primary DNS</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-2xl font-mono font-semibold text-accent">76.76.2.113</p>
                    </CardContent>
                </Card>
                 <Card className="bg-secondary/50 shadow-md">
                    <CardHeader>
                        <CardTitle className="text-lg">Secondary DNS</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-2xl font-mono font-semibold text-accent">76.76.10.113</p>
                    </CardContent>
                </Card>
             </div>
           </div>
         </div>
       </section>

      {/* Footer - Remains the same */}
       <footer className="flex flex-col gap-2 sm:flex-row py-6 w-full shrink-0 items-center px-4 md:px-6 border-t bg-background">
        <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} ControlD Manager. All rights reserved.</p>
        <nav className="sm:ml-auto flex gap-4 sm:gap-6">
          <Link href="/terms" className="text-xs hover:underline underline-offset-4 text-muted-foreground">
            Terms of Service
          </Link>
          <Link href="/privacy" className="text-xs hover:underline underline-offset-4 text-muted-foreground">
            Privacy Policy
          </Link>
        </nav>
      </footer>
    </div>
  );
}
