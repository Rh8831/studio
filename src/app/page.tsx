
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { CheckCircle, ShieldCheck, Zap, Globe, KeyRound, Wifi, XCircle, Loader2, Info, ListChecks } from 'lucide-react'; // Added ListChecks
import Image from 'next/image';
import { useEffect, useState, useTransition } from 'react';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { authorizeIpWithCodeAction, getDeviceConfigsAction, type DeviceConfig } from '@/app/actions';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";


const IP_REGEX = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;

export default function Home() {
    const [detectedIp, setDetectedIp] = useState<string | null>(null);
    const [ipLoading, setIpLoading] = useState(true);
    const [manualIp, setManualIp] = useState<string>('');
    const [accessCode, setAccessCode] = useState('');
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
    const [deviceConfigs, setDeviceConfigs] = useState<DeviceConfig[]>([]);
    const [loadingDevices, setLoadingDevices] = useState(true);

    const [isAuthorizing, startAuthorizeTransition] = useTransition();
    const [dnsServers, setDnsServers] = useState<string[] | null>(null);
    const [authorizationError, setAuthorizationError] = useState<string | null>(null);
    const [authorizationMessage, setAuthorizationMessage] = useState<string | null>(null);
    const { toast } = useToast();

    useEffect(() => {
        const fetchInitialData = async () => {
            setIpLoading(true);
            setLoadingDevices(true);
            try {
                const ipResponse = await fetch('https://api.ipify.org?format=json');
                if (!ipResponse.ok) throw new Error('IP detection failed');
                const ipData = await ipResponse.json();
                setDetectedIp(ipData.ip);
            } catch (error) {
                console.error("Failed to fetch IP:", error);
                toast({ title: 'IP Detection Error', description: 'Your IP was not detected. Please enter it manually.', variant: 'warning' });
            } finally {
                setIpLoading(false);
            }

            try {
                const devicesResult = await getDeviceConfigsAction();
                if (devicesResult.success) {
                    setDeviceConfigs(devicesResult.devices);
                    if (devicesResult.devices.length > 0) {
                        // setSelectedDeviceId(devicesResult.devices[0].deviceId); // Do not pre-select
                    }
                } else {
                    toast({ title: 'Error Loading Devices', description: devicesResult.message || 'Failed to load device list.', variant: 'destructive' });
                }
            } catch (error) {
                console.error("Failed to fetch devices:", error);
                toast({ title: 'Server Error', description: 'Error loading device list.', variant: 'destructive' });
            } finally {
                setLoadingDevices(false);
            }
        };
        fetchInitialData();
    }, [toast]);

    const handleAuthorizeWithCode = () => {
        setDnsServers(null);
        setAuthorizationError(null);
        setAuthorizationMessage(null);
        const ipToAuthorize = manualIp.trim() || detectedIp;

        if (!accessCode) { toast({ title: 'Error', description: 'Please enter an access code.', variant: 'destructive' }); return; }
        if (!ipToAuthorize) { toast({ title: 'Error', description: 'IP address is required.', variant: 'destructive' }); return; }
        if (manualIp.trim() && !IP_REGEX.test(manualIp.trim())) { toast({ title: 'Invalid IP', description: 'The IP address format is incorrect.', variant: 'destructive'}); return; }
        if (!selectedDeviceId) { toast({ title: 'Error', description: 'Please select a device (profile).', variant: 'destructive' }); return; }

        startAuthorizeTransition(async () => {
            const result = await authorizeIpWithCodeAction(accessCode, ipToAuthorize, selectedDeviceId);
            if (result.success) {
                setAuthorizationMessage(result.message || `IP address ${ipToAuthorize} authorized successfully.`);
                if (result.dnsServers && result.dnsServers.length > 0) {
                    setDnsServers(result.dnsServers);
                } else {
                     const selectedDevice = deviceConfigs.find(d => d.deviceId === selectedDeviceId);
                     const deviceName = selectedDevice ? selectedDevice.name : 'selected device';
                     setDnsServers(null); // Explicitly set to null or handle as needed
                     toast({ title: 'Success (DNS Info Missing)', description: `IP ${ipToAuthorize} authorized for ${deviceName}, but DNS server info for this device profile is incomplete. Please contact an administrator.`, variant: 'warning' });
                }
                toast({ title: 'Success!', description: result.message || `IP address ${ipToAuthorize} authorized successfully.` });
            } else {
                setAuthorizationError(result.message || 'Error authorizing IP.');
                toast({ title: 'Authorization Failed', description: result.message || `Error authorizing IP ${ipToAuthorize}.`, variant: 'destructive' });
            }
        });
    };

    const ipForButton = manualIp.trim() || detectedIp;
    const isLoading = ipLoading || loadingDevices;

  return (
    <div className="flex flex-col min-h-screen">
      <section className="w-full py-12 md:py-24 lg:py-32 xl:py-48 bg-gradient-to-br from-background to-secondary">
        <div className="container mx-auto px-4 md:px-6">
          <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:gap-12 xl:grid-cols-[1fr_600px]">
             <Image
              src="https://deerdesigner.com/wp-content/uploads/Image-1_1200x790-25.png"
              alt="Secure Internet Experience"
              width={600}
              height={450}
              className="mx-auto aspect-[4/3] overflow-hidden rounded-xl object-cover sm:w-full lg:order-last lg:aspect-square shadow-lg"
              priority
            />
            <div className="flex flex-col justify-center space-y-4">
              <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-tighter sm:text-5xl xl:text-6xl/none text-foreground">
                  Take Control of Your Internet Experience
                </h1>
                <p className="max-w-[600px] text-muted-foreground md:text-xl">
                  ControlD provides advanced DNS filtering, proxy services, and device management to enhance your online privacy, security, and freedom. Simple code-based access.
                </p>
              </div>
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

        <section id="activate" className="w-full py-12 md:py-24 lg:py-32 bg-background border-t">
            <div className="container mx-auto px-4 md:px-6 max-w-2xl"> 
            <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
                <KeyRound className="h-12 w-12 text-accent" />
                <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl text-foreground">Activate Your Service</h2>
                <p className="max-w-[600px] text-muted-foreground md:text-xl/relaxed">
                    Enter your access code and the IP address you wish to authorize. Your current IP is {isLoading ? 'detecting...' : (detectedIp ? ` detected as ${detectedIp}` : 'not detected')}.
                </p>
            </div>

            <Card className="w-full shadow-md border border-border">
                <CardHeader>
                    <CardTitle>Service Activation</CardTitle>
                    <CardDescription>Use your code to authorize an IP on a selected profile.</CardDescription>
                </CardHeader>
                <CardContent>
                     <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="accessCode">Access Code</Label>
                             <Input id="accessCode" type="text" placeholder="Enter your access code (e.g., CD-XXXXXXXX)" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} className="text-foreground placeholder:text-muted-foreground" disabled={isAuthorizing} />
                        </div>
                         <div className="space-y-2">
                             <Label htmlFor="manualIp">IP to Authorize (Optional)</Label>
                             <Input id="manualIp" type="text" placeholder={detectedIp ? `Current public IP: ${detectedIp}` : 'Enter IP address'} value={manualIp} onChange={(e) => setManualIp(e.target.value)} className="text-foreground placeholder:text-muted-foreground font-mono" disabled={isAuthorizing}/>
                             <p className="text-xs text-muted-foreground">Leave empty to use the detected IP ({isLoading ? '...' : detectedIp || 'None'}).</p>
                         </div>
                         <div className="space-y-2">
                            <Label htmlFor="deviceSelect">Select Profile (ISP/Region)</Label>
                            {loadingDevices ? (
                                <div className="flex items-center space-x-2 text-muted-foreground">
                                    <Loader2 className="h-4 w-4 animate-spin mr-2" /> <span>Loading profiles...</span>
                                </div>
                            ) : deviceConfigs.length === 0 ? (
                                <p className="text-sm text-destructive">No device profiles configured. Please contact an administrator.</p>
                            ) : (
                                <Select value={selectedDeviceId} onValueChange={setSelectedDeviceId} disabled={isAuthorizing || loadingDevices} dir="ltr">
                                    <SelectTrigger id="deviceSelect" className="w-full">
                                        <SelectValue placeholder="Select a profile..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {deviceConfigs.map((device) => (
                                            <SelectItem key={device.deviceId} value={device.deviceId}>
                                                {device.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                         </div>
                         <Button onClick={handleAuthorizeWithCode} className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isAuthorizing || isLoading || !ipForButton || deviceConfigs.length === 0 || !selectedDeviceId}>
                             {isAuthorizing ? ( <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Authorizing...</> )
                              : isLoading && !manualIp.trim() ? ( <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Detecting IP...</> )
                              : !ipForButton ? ( <><XCircle className="mr-2 h-4 w-4" /> Enter or Detect IP</> )
                              : deviceConfigs.length === 0 ? ( <><XCircle className="mr-2 h-4 w-4" /> No Profile Available</>)
                              : !selectedDeviceId ? ( <><XCircle className="mr-2 h-4 w-4" /> Select Profile</>)
                              : ( <><Wifi className="mr-2 h-4 w-4" /> Authorize IP {ipForButton}</> )}
                         </Button>
                     </div>

                    {authorizationError && ( <Alert variant="destructive" className="mt-6"><XCircle className="h-4 w-4 mr-2" /><AlertTitle>Authorization Failed</AlertTitle><AlertDescription>{authorizationError}</AlertDescription></Alert> )}
                    
                    {authorizationMessage && !authorizationError && (
                        <Alert variant="default" className="mt-6 border-accent text-foreground">
                            <CheckCircle className="h-4 w-4 mr-2 text-accent" />
                            <AlertTitle className="text-accent font-semibold">Authorization Processed</AlertTitle>
                            <AlertDescription className="mt-2 space-y-1">
                                <p>{authorizationMessage}</p>
                                {dnsServers && dnsServers.length > 0 && (
                                    <>
                                    <p className="font-medium mt-2">Use the following DNS servers for the selected device:</p>
                                    <ul className="list-disc list-inside pl-2 font-mono text-sm">{dnsServers.map((server) => (<li key={server}>{server}</li>))}</ul>
                                    </>
                                )}
                            </AlertDescription>
                        </Alert>
                    )}

                    {!detectedIp && !isLoading && !manualIp.trim() && ( <Alert variant="warning" className="mt-6"><Info className="h-4 w-4 mr-2" /><AlertTitle>IP Detection Note</AlertTitle><AlertDescription>Your IP was not detected. Please enter the desired IP manually.</AlertDescription></Alert> )}
                </CardContent>
            </Card>
            <p className="mt-6 text-center text-sm text-muted-foreground">Need an access code? Obtain one from authorized resellers.</p>
            </div>
        </section>

      <section id="features" className="w-full py-12 md:py-24 lg:py-32 bg-secondary/50">
        <div className="container mx-auto px-4 md:px-6 text-center"> 
          <div className="flex flex-col items-center justify-center space-y-4 mb-12">
            <div className="space-y-2"><div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm text-secondary-foreground">Key Features</div>
              <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl text-foreground">Why Choose ControlD?</h2>
              <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">Experience a faster, safer, and more private internet with our powerful suite of tools.</p>
            </div>
          </div>
          <div className="mx-auto grid max-w-5xl items-start gap-8 sm:grid-cols-2 md:gap-12 lg:grid-cols-3">
             <div className="grid gap-1 text-center"><ShieldCheck className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">Enhanced Privacy</h3><p className="text-sm text-muted-foreground">Block trackers, ads, and malicious domains. Keep your browsing habits private with secure DNS.</p></div>
             <div className="grid gap-1 text-center"><Zap className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">Faster Browsing</h3><p className="text-sm text-muted-foreground">Optimized DNS resolution means quicker website loading times and a smoother online experience.</p></div>
            <div className="grid gap-1 text-center"><Globe className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">Global Proxy Network</h3><p className="text-sm text-muted-foreground">Bypass geo-restrictions and access content from anywhere in the world with our reliable proxy service.</p></div>
             <div className="grid gap-1 text-center">
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <ListChecks className="h-10 w-10 mx-auto text-accent" />
                        </TooltipTrigger>
                        <TooltipContent><p>Multi-IP Support</p></TooltipContent>
                    </Tooltip>
                </TooltipProvider>
                <h3 className="text-lg font-bold text-foreground">Multi-IP Flexibility</h3>
                <p className="text-sm text-muted-foreground">Authorize multiple IP addresses per access code, each potentially on different device profiles. Manage your connections seamlessly.</p>
            </div>
             <div className="grid gap-1 text-center"><CheckCircle className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">Customizable Filters</h3><p className="text-sm text-muted-foreground">Tailor your filtering rules to block specific content categories, services, or create custom rules via the ControlD dashboard.</p></div>
             <div className="grid gap-1 text-center"><svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg><h3 className="text-lg font-bold text-foreground">Reliable Infrastructure</h3><p className="text-sm text-muted-foreground">Built on a robust global network ensuring high uptime and consistent performance.</p></div>
          </div>
        </div>
      </section>

       <footer className="flex flex-col gap-2 sm:flex-row py-6 w-full shrink-0 items-center border-t bg-background">
        <div className="container mx-auto px-4 md:px-6 flex flex-col sm:flex-row items-center justify-between"> 
            <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} ControlD Manager. All rights reserved.</p>
            <nav className="flex gap-4 sm:gap-6"> 
            <Link href="/terms" className="text-xs hover:underline underline-offset-4 text-muted-foreground">Terms of Service</Link>
            <Link href="/privacy" className="text-xs hover:underline underline-offset-4 text-muted-foreground">Privacy Policy</Link>
            </nav>
        </div>
      </footer>
    </div>
  );
}

