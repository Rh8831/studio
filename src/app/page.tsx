
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { CheckCircle, ShieldCheck, Zap, Globe, KeyRound, Wifi, XCircle, Loader2, Info, ListChecks, ArrowRight } from 'lucide-react';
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
                     setDnsServers(null); // Clear any previous DNS servers
                     toast({ title: 'Success', description: `${result.message || `IP ${ipToAuthorize} authorized for ${deviceName}`}. DNS server info for this profile might be incomplete.`, variant: 'default' });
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
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      {/* Hero Section */}
      <section className="relative w-full min-h-[70vh] md:min-h-[80vh] flex items-center justify-center text-center py-12 md:py-24 lg:py-32 xl:py-48 overflow-hidden">
        <div className="absolute inset-0 z-0 hidden dark:block"> {/* Conditional rendering for dark theme */}
          <Image
            src="https://i.postimg.cc/t4cz6R45/11-1-3-11zon.jpg"
            alt="Abstract Network"
            layout="fill"
            objectFit="cover"
            className="opacity-70" // Slightly reduced opacity for dark theme
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent z-10"></div>
        </div>
        {/* Light theme background */}
        <div className="absolute inset-0 z-0 dark:hidden bg-gradient-to-br from-slate-100 to-sky-100"></div>


        <div className="container relative z-20 mx-auto px-4 md:px-6"> {/* Increased z-index for content */}
          <div className="max-w-3xl mx-auto space-y-6">
            <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl md:text-7xl lg:text-8xl text-foreground">
              Secure, Control, <span className="text-primary">Accelerate.</span>
            </h1>
            <p className="max-w-xl mx-auto text-lg text-muted-foreground md:text-xl lg:text-2xl">
              Unlock a new era of internet with ControlD. Advanced DNS filtering, robust privacy, and seamless device management.
            </p>
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
               <Button asChild size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg hover:shadow-xl transition-shadow duration-300 transform hover:scale-105 px-8 py-4 text-lg w-full sm:w-auto">
                   <a href="#activate">
                       Activate Your Code
                       <KeyRound className="ml-2 h-5 w-5" />
                   </a>
               </Button>
               <Button asChild variant="outline" size="lg" className="border-primary text-primary hover:bg-primary/10 hover:text-primary shadow-md hover:shadow-lg transition-shadow duration-300 transform hover:scale-105 px-8 py-4 text-lg w-full sm:w-auto">
                <a href="#features">
                  Explore Features
                  <ArrowRight className="ml-2 h-5 w-5" />
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Activation Section */}
      <section id="activate" className="w-full py-16 md:py-24 lg:py-32 bg-secondary/30 border-t border-border">
        <div className="container mx-auto px-4 md:px-6 max-w-2xl">
          <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
              <KeyRound className="h-12 w-12 text-primary" />
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl text-foreground">Activate Your Service</h2>
              <p className="max-w-lg text-muted-foreground md:text-xl/relaxed">
                  Enter your access code and the IP address you wish to authorize. Your current IP is {isLoading ? 'detecting...' : (detectedIp ? ` detected as ${detectedIp}` : 'not detected')}.
              </p>
          </div>

          <Card className="w-full shadow-xl border-border bg-card rounded-xl">
              <CardHeader>
                  <CardTitle className="text-xl font-semibold">Service Activation</CardTitle>
                  <CardDescription>Use your code to authorize an IP on a selected profile.</CardDescription>
              </CardHeader>
              <CardContent>
                   <div className="space-y-8"> {/* Increased spacing */}
                      <div className="space-y-2">
                          <Label htmlFor="accessCode" className="font-medium text-base">Access Code</Label>
                           <Input id="accessCode" type="text" placeholder="Enter your access code (e.g., CD-XXXXXXXX)" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} className="text-foreground placeholder:text-muted-foreground focus:ring-primary focus:border-primary text-base p-3" disabled={isAuthorizing} />
                      </div>
                       <div className="space-y-2">
                           <Label htmlFor="manualIp" className="font-medium text-base">IP to Authorize (Optional)</Label>
                           <Input id="manualIp" type="text" placeholder={detectedIp ? `Current public IP: ${detectedIp}` : 'Enter IP address'} value={manualIp} onChange={(e) => setManualIp(e.target.value)} className="text-foreground placeholder:text-muted-foreground font-mono focus:ring-primary focus:border-primary text-base p-3" disabled={isAuthorizing}/>
                           <p className="text-sm text-muted-foreground">Leave empty to use the detected IP ({isLoading ? '...' : detectedIp || 'None'}).</p>
                       </div>
                       <div className="space-y-2">
                          <Label htmlFor="deviceSelect" className="font-medium text-base">Select Profile (ISP/Region)</Label>
                          {loadingDevices ? (
                              <div className="flex items-center space-x-2 text-muted-foreground">
                                  <Loader2 className="h-4 w-4 animate-spin mr-2" /> <span>Loading profiles...</span>
                              </div>
                          ) : deviceConfigs.length === 0 ? (
                              <p className="text-sm text-destructive">No device profiles configured. Please contact an administrator.</p>
                          ) : (
                              <Select value={selectedDeviceId} onValueChange={setSelectedDeviceId} disabled={isAuthorizing || loadingDevices} dir="ltr">
                                  <SelectTrigger id="deviceSelect" className="w-full focus:ring-primary focus:border-primary text-base p-3 h-auto">
                                      <SelectValue placeholder="Select a profile..." />
                                  </SelectTrigger>
                                  <SelectContent>
                                      {deviceConfigs.map((device) => (
                                          <SelectItem key={device.deviceId} value={device.deviceId} className="text-base">
                                              {device.name}
                                          </SelectItem>
                                      ))}
                                  </SelectContent>
                              </Select>
                          )}
                       </div>
                       <Button onClick={handleAuthorizeWithCode} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground text-lg py-6 shadow-md hover:shadow-lg transition-shadow transform hover:scale-105" disabled={isAuthorizing || isLoading || !ipForButton || deviceConfigs.length === 0 || !selectedDeviceId}>
                           {isAuthorizing ? ( <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Authorizing...</> )
                            : isLoading && !manualIp.trim() ? ( <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Detecting IP...</> )
                            : !ipForButton ? ( <><XCircle className="mr-2 h-4 w-4" /> Enter or Detect IP</> )
                            : deviceConfigs.length === 0 ? ( <><XCircle className="mr-2 h-4 w-4" /> No Profile Available</>)
                            : !selectedDeviceId ? ( <><XCircle className="mr-2 h-4 w-4" /> Select Profile</>)
                            : ( <><Wifi className="mr-2 h-4 w-4" /> Authorize IP {ipForButton}</> )}
                       </Button>
                   </div>

                  {authorizationError && ( <Alert variant="destructive" className="mt-6 p-4"><XCircle className="h-5 w-5 mr-2" /><AlertTitle className="text-lg">Authorization Failed</AlertTitle><AlertDescription className="text-base">{authorizationError}</AlertDescription></Alert> )}
                  
                  {authorizationMessage && !authorizationError && (
                      <Alert variant="default" className="mt-6 border-green-500 bg-green-50 dark:bg-green-900/20 dark:border-green-700 text-foreground p-4">
                          <CheckCircle className="h-5 w-5 mr-2 text-green-600 dark:text-green-400" />
                          <AlertTitle className="text-green-700 dark:text-green-300 font-semibold text-lg">Authorization Processed</AlertTitle>
                          <AlertDescription className="mt-2 space-y-1 text-base">
                              <p>{authorizationMessage}</p>
                              {dnsServers && dnsServers.length > 0 && (
                                  <>
                                  <p className="font-medium mt-2">Use the following DNS servers for the selected device:</p>
                                  <ul className="list-disc list-inside pl-2 font-mono text-base">{dnsServers.map((server) => (<li key={server}>{server}</li>))}</ul>
                                  </>
                              )}
                          </AlertDescription>
                      </Alert>
                  )}

                  {!detectedIp && !isLoading && !manualIp.trim() && ( <Alert variant="warning" className="mt-6 p-4"><Info className="h-5 w-5 mr-2" /><AlertTitle className="text-lg">IP Detection Note</AlertTitle><AlertDescription className="text-base">Your IP was not detected. Please enter the desired IP manually.</AlertDescription></Alert> )}
              </CardContent>
          </Card>
          <p className="mt-8 text-center text-sm text-muted-foreground">Need an access code? Codes are provided by authorized administrators or resellers.</p>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="w-full py-16 md:py-24 lg:py-32 bg-background border-t border-border">
        <div className="container mx-auto px-4 md:px-6 text-center">
          <div className="flex flex-col items-center justify-center space-y-4 mb-16">
            <div className="inline-block rounded-lg bg-accent/10 px-4 py-2 text-sm font-medium text-accent border border-accent/20">Key Advantages</div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-5xl text-foreground">Why ControlD is Your Best Choice</h2>
            <p className="max-w-2xl text-muted-foreground md:text-xl/relaxed lg:text-xl">Experience a faster, safer, and more private internet with our powerful suite of tools.</p>
          </div>
          <div className="mx-auto grid max-w-5xl items-stretch gap-8 sm:grid-cols-2 lg:grid-cols-3"> {/* Changed items-start to items-stretch */}
             {[
               { icon: ShieldCheck, title: "Enhanced Privacy", description: "Block trackers, ads, and malicious domains. Keep your browsing habits private with secure DNS." },
               { icon: Zap, title: "Faster Browsing", description: "Optimized DNS resolution means quicker website loading times and a smoother online experience." },
               { icon: Globe, title: "Global Proxy Network", description: "Bypass geo-restrictions and access content from anywhere in the world with our reliable proxy service." },
               { icon: ListChecks, title: "Multi-IP Flexibility", description: "Authorize multiple IP addresses per access code, each potentially on different device profiles. Manage connections seamlessly." },
               { icon: CheckCircle, title: "Customizable Filters", description: "Tailor your filtering rules to block specific content categories, services, or create custom rules via the ControlD dashboard." },
               { icon: () => <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>, title: "Reliable Infrastructure", description: "Built on a robust global network ensuring high uptime and consistent performance." },
             ].map((feature, index) => (
                <Card key={index} className="bg-card/70 hover:bg-card border-border/70 hover:border-primary/50 shadow-xl hover:shadow-2xl transition-all duration-300 rounded-xl p-8 flex flex-col items-center text-center transform hover:-translate-y-1 h-full"> {/* Added h-full */}
                  <div className="p-4 rounded-full bg-primary/10 mb-6 shadow-inner"> {/* Increased padding and margin */}
                    <feature.icon className="h-10 w-10 text-primary" /> {/* Increased icon size */}
                  </div>
                  <h3 className="text-2xl font-semibold text-foreground mb-3">{feature.title}</h3> {/* Increased title size */}
                  <p className="text-md text-muted-foreground">{feature.description}</p> {/* Increased description size */}
                </Card>
             ))}
          </div>
        </div>
      </section>

      {/* Footer */}
       <footer className="flex flex-col gap-2 sm:flex-row py-10 w-full shrink-0 items-center border-t bg-secondary/50 text-muted-foreground"> {/* Increased padding */}
        <div className="container mx-auto px-4 md:px-6 flex flex-col sm:flex-row items-center justify-between text-md"> {/* Increased text size */}
            <p>&copy; {new Date().getFullYear()} ControlD Manager. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
