
'use client';

import Link from 'next/link';
// import Image from 'next/image'; // Not used in the hero as per new design
import { useEffect, useState, useTransition } from 'react';
import { KeyRound, Wifi, XCircle, Loader2, Info, ArrowRight, ShieldCheck as LucideShieldCheck, Zap as LucideZap, Globe as LucideGlobe, ListChecks as LucideListChecks, Rocket, LockKeyhole, EyeOff, ServerIcon, Shuffle, CheckCircle as LucideCheckCircle, UserCheck, SlidersHorizontal } from 'lucide-react';

import { Button as ShadButton } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input as ShadInput } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useToast } from '@/hooks/use-toast';
import { authorizeIpWithCodeAction, getDeviceConfigsAction, type DeviceConfig } from '@/app/actions';

const IP_REGEX = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;

export default function Home() {
    const [detectedIp, setDetectedIp] = useState<string | null>(null);
    const [ipLoading, setIpLoading] = useState(true);
    const [manualIp, setManualIp] = useState<string>('');
    const [accessCode, setAccessCode] = useState('');
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
    const [deviceConfigs, setDeviceConfigs] = useState<DeviceConfig[]>([]);
    const [loadingDevices, setLoadingDevices] = useState(true);
    const [currentYear, setCurrentYear] = useState(new Date().getFullYear());

    const [isAuthorizing, startAuthorizeTransition] = useTransition();
    const [dnsServers, setDnsServers] = useState<string[] | null>(null);
    const [authorizationError, setAuthorizationError] = useState<string | null>(null);
    const [authorizationMessage, setAuthorizationMessage] = useState<string | null>(null);
    const { toast } = useToast();

    useEffect(() => {
        setCurrentYear(new Date().getFullYear());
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
                toast({ title: 'IP Detection Error', description: 'Your IP address was not detected. Please enter it manually.', variant: 'warning' });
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
                    setDnsServers(null);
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

    const textFeatures = [
        { title: "Unmatched Performance", description: "Our global anycast network ensures your IP authorizations are processed swiftly, reducing latency and improving your connection speed through optimized routing.", icon: Rocket },
        { title: "Military-Grade Security", description: "We utilize secure server-side API key management and robust protocols to protect your connection details and authorization process from eavesdropping and man-in-the-middle attacks.", icon: LockKeyhole },
        { title: "True Privacy", description: "We don't log your IP authorization activities. Your connection history remains yours alone, with no tracking or selling of your data related to this service.", icon: EyeOff },
    ];
    
    const performanceMetrics = [
        { label: "Speed", value: "Instant", colorClass: "bg-nebula-primary", valueColorClass: "text-nebula-primary" },
        { label: "Security", value: "Enhanced", colorClass: "bg-nebula-secondary", valueColorClass: "text-nebula-secondary" },
        { label: "Privacy", value: "Max Protected", colorClass: "bg-nebula-green-accent", valueColorClass: "text-nebula-green-accent" },
        { label: "Uptime", value: "99.999%", colorClass: "bg-nebula-green-accent", valueColorClass: "text-nebula-green-accent" },
    ];


  return (
    <div className="font-sans bg-nebula-bg text-nebula-foreground min-h-screen overflow-x-hidden">
        <div className="orb orb-1 animate-float"></div>
        <div className="orb orb-2 animate-float" style={{animationDirection: 'reverse', animationDuration: '10s'}}></div>

        {/* Hero Section */}
        <section className="relative bg-nebula-grid-pattern overflow-hidden -mt-16 pt-32 md:pt-48 lg:pt-56 pb-20 md:pb-32 lg:pb-40">
          <div className="container mx-auto px-6 relative z-10">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              {/* Left Side: Text Content & CTAs */}
              <div className="text-center lg:text-left">
                <h1 className="text-5xl md:text-6xl lg:text-7xl font-heading mb-8">
                  <span className="block text-nebula-primary glow-text-primary">Revolutionize</span>
                  <span className="block text-nebula-foreground">Your Internet</span>
                  <span className="block text-nebula-foreground">Experience</span>
                </h1>
                <p className="text-lg md:text-xl text-nebula-muted-foreground mb-10 max-w-xl mx-auto lg:mx-0">
                  Take control with our advanced IP authorization services. Experience blazing speed, ironclad security, and complete privacy with our next-generation network management.
                </p>
                <div className="flex flex-col sm:flex-row justify-center lg:justify-start items-center gap-4">
                  <Link href="#activate" className="btn-nebula-primary w-full sm:w-auto py-3.5 px-8 text-lg">
                    Activate Your Code <ArrowRight className="inline ml-2 h-5 w-5" />
                  </Link>
                  <Link href="#features" className="btn-nebula-outline w-full sm:w-auto py-3.5 px-8 text-lg">
                    Explore Features
                  </Link>
                </div>
              </div>

              {/* Right Side: ControlD Manager Panel Visual */}
              <div className="bg-nebula-card-bg/80 backdrop-blur-sm border border-nebula-border/50 rounded-2xl p-6 md:p-8 shadow-xl glow-border-effect-secondary relative">
                <div className="absolute top-4 left-4 flex space-x-2">
                  <span className="h-3 w-3 bg-red-500 rounded-full"></span>
                  <span className="h-3 w-3 bg-yellow-400 rounded-full"></span>
                  <span className="h-3 w-3 bg-green-500 rounded-full"></span>
                </div>
                <p className="text-xs text-nebula-muted-foreground text-right mb-4 mt-1">ControlD Manager Panel</p>
                
                <div className="space-y-6">
                  <div className="p-4 bg-black/20 rounded-lg">
                    <div className="flex items-center text-nebula-foreground mb-1">
                      <LucideZap className="text-nebula-primary h-5 w-5 mr-3 shrink-0" />
                      <span className="font-medium">Connection Speed</span>
                    </div>
                    <p className="text-nebula-green-accent font-semibold text-lg ml-8">Optimized</p>
                  </div>

                  <div className="p-4 bg-black/20 rounded-lg">
                    <div className="flex items-center text-nebula-foreground mb-1">
                      <LucideShieldCheck className="text-nebula-secondary h-5 w-5 mr-3 shrink-0" />
                      <span className="font-medium">Security Status</span>
                    </div>
                    <p className="text-nebula-green-accent font-semibold text-lg ml-8">Enhanced Protection</p>
                  </div>

                  <div className="p-4 bg-black/20 rounded-lg">
                    <div className="flex items-center text-nebula-foreground mb-1">
                      <EyeOff className="text-nebula-accent h-5 w-5 mr-3 shrink-0" /> 
                      <span className="font-medium">Privacy Level</span>
                    </div>
                    <p className="text-nebula-green-accent font-semibold text-lg ml-8">Maximized</p>
                  </div>
                </div>
                <Link href="#activate" className="mt-8 block w-full text-center btn-nebula-primary py-3 text-base">
                    Activate Protection
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Activation Section */}
        <section id="activate" className="py-16 md:py-24 relative z-10">
            <div className="container mx-auto px-4 md:px-6 max-w-2xl">
                <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
                    <KeyRound className="h-12 w-12 text-nebula-primary glow-text-primary" />
                    <h2 className="text-3xl md:text-4xl font-heading tracking-tight text-white glow-text-primary">Activate Your Service</h2>
                    <p className="max-w-lg text-nebula-muted-foreground md:text-xl">
                        Enter your access code and the IP address you wish to authorize. Your current IP is {isLoading ? 'detecting...' : (detectedIp ? <span className="text-nebula-primary font-mono">{` ${detectedIp}`}</span> : <span className="text-nebula-secondary">'not detected'</span>)}.
                    </p>
                </div>

                <div className="bg-nebula-card-bg p-6 md:p-8 rounded-xl border border-nebula-border shadow-xl glow-border-effect-secondary w-full">
                    <h3 className="text-xl font-heading mb-1 text-center text-nebula-primary">Service Activation</h3>
                    <p className="text-nebula-muted-foreground text-center mb-6 text-sm">Use your code to authorize an IP on a selected profile.</p>
                    
                    <div className="space-y-6">
                        <div>
                            <Label htmlFor="accessCode" className="block font-medium text-sm text-nebula-foreground mb-1">Access Code</Label>
                            <ShadInput id="accessCode" type="text" placeholder="Enter your access code (e.g., CD-XXXXXXXX)" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} className="input-nebula" disabled={isAuthorizing} />
                        </div>
                        <div>
                            <Label htmlFor="manualIp" className="block font-medium text-sm text-nebula-foreground mb-1">IP to Authorize (Optional)</Label>
                            <ShadInput id="manualIp" type="text" placeholder={detectedIp ? `Current public IP: ${detectedIp}` : 'Enter IP address'} value={manualIp} onChange={(e) => setManualIp(e.target.value)} className="input-nebula font-mono" disabled={isAuthorizing}/>
                            <p className="text-xs text-nebula-muted-foreground mt-1">Leave empty to use the detected IP ({isLoading ? '...' : detectedIp || 'None'}).</p>
                        </div>
                        <div>
                            <Label htmlFor="deviceSelect" className="block font-medium text-sm text-nebula-foreground mb-1">Select Profile (ISP/Region)</Label>
                            {loadingDevices ? (
                                <div className="flex items-center space-x-2 text-nebula-muted-foreground">
                                    <Loader2 className="h-4 w-4 animate-spin mr-2 text-nebula-primary" /> <span>Loading profiles...</span>
                                </div>
                            ) : deviceConfigs.length === 0 ? (
                                <p className="text-sm text-red-400">No device profiles available.</p>
                            ) : (
                                <Select value={selectedDeviceId} onValueChange={setSelectedDeviceId} disabled={isAuthorizing || loadingDevices}>
                                    <SelectTrigger id="deviceSelect" className="nebula-select-trigger">
                                        <SelectValue placeholder="Select a profile..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {deviceConfigs.map((device) => (
                                            <SelectItem key={device.deviceId} value={device.deviceId} className="text-sm">
                                                {device.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                        <button onClick={handleAuthorizeWithCode} className="w-full btn-nebula-primary py-3 text-base" disabled={isAuthorizing || isLoading || !ipForButton || deviceConfigs.length === 0 || !selectedDeviceId}>
                            {isAuthorizing ? ( <><Loader2 className="inline mr-2 h-4 w-4 animate-spin" /> Authorizing...</> )
                            : isLoading && !manualIp.trim() ? ( <><Loader2 className="inline mr-2 h-4 w-4 animate-spin" /> Detecting IP...</> )
                            : !ipForButton ? ( <><XCircle className="inline mr-2 h-4 w-4" /> Enter IP</> )
                            : deviceConfigs.length === 0 ? ( <><XCircle className="inline mr-2 h-4 w-4" /> No Profiles</>)
                            : !selectedDeviceId ? ( <><XCircle className="inline mr-2 h-4 w-4" /> Select Profile</>)
                            : ( <><Wifi className="inline mr-2 h-4 w-4" /> Authorize IP {ipForButton}</> )}
                        </button>
                    </div>

                    {authorizationError && ( 
                        <Alert variant="destructive" className="mt-6 p-4 alert-nebula-destructive">
                            <XCircle className="h-5 w-5 mr-2" /> {/* Using Lucide icon */}
                            <AlertTitle className="alert-title-nebula text-lg">Authorization Failed</AlertTitle>
                            <AlertDescription className="text-base">{authorizationError}</AlertDescription>
                        </Alert> 
                    )}
                    {authorizationMessage && !authorizationError && (
                        <Alert variant="default" className="mt-6 p-4 alert-nebula-success">
                            <LucideCheckCircle className="h-5 w-5 mr-2" /> {/* Using Lucide icon */}
                            <AlertTitle className="alert-title-nebula font-semibold text-lg">Authorization Processed</AlertTitle>
                            <AlertDescription className="mt-2 space-y-1 text-base">
                                <p>{authorizationMessage}</p>
                                {dnsServers && dnsServers.length > 0 && (
                                    <>
                                    <p className="font-medium mt-2">Use these DNS servers for the selected device:</p>
                                    <ul className="list-disc list-inside pl-2 font-mono text-sm">{dnsServers.map((server) => (<li key={server}>{server}</li>))}</ul>
                                    </>
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {!detectedIp && !isLoading && !manualIp.trim() && ( 
                        <Alert variant="warning" className="mt-6 p-4 alert-nebula-warning">
                            <Info className="h-5 w-5 mr-2" /> {/* Using Lucide icon */}
                            <AlertTitle className="alert-title-nebula text-lg">IP Detection Note</AlertTitle>
                            <AlertDescription className="text-base">Your IP was not detected. Please enter the desired IP manually.</AlertDescription>
                        </Alert> 
                    )}
                </div>
                <p className="mt-8 text-center text-sm text-nebula-muted-foreground">Need an access code? Codes are provided by authorized administrators.</p>
            </div>
        </section>


        {/* "Why Choose Us?" / Features Section */}
        <section id="features" className="py-20 md:py-24 relative z-10">
            <div className="container mx-auto px-6">
                <div className="text-center mb-16">
                    <h2 className="text-4xl md:text-5xl font-heading mb-4 glow-text-primary">Why Choose <span className="text-nebula-secondary">ControlD Manager?</span></h2>
                    <p className="text-nebula-muted-foreground max-w-2xl mx-auto text-lg">
                        Combining cutting-edge technology with user-friendly features for unparalleled IP authorization control.
                    </p>
                </div>
                
                <div className="grid md:grid-cols-2 gap-10 items-start"> {/* Changed to md:grid-cols-2 for a 2-column layout */}
                    {/* Left Column: Textual Features */}
                    <div className="space-y-10">
                        {textFeatures.map((feature, index) => (
                            <div key={index} className="flex items-start gap-6">
                                <div className={`p-3 rounded-full bg-opacity-10 flex-shrink-0 ${
                                    index === 0 ? 'bg-nebula-primary' : index === 1 ? 'bg-nebula-secondary' : 'bg-nebula-accent'
                                }`}>
                                    <feature.icon className={`h-7 w-7 ${
                                        index === 0 ? 'text-nebula-primary' : index === 1 ? 'text-nebula-secondary' : 'text-nebula-accent'
                                    }`} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-heading mb-2 text-nebula-foreground">{feature.title}</h3>
                                    <p className="text-nebula-muted-foreground text-md">{feature.description}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Right Column: Performance Metrics Card */}
                    <div className="bg-nebula-card-bg border border-nebula-border/40 rounded-xl shadow-xl p-6 md:p-8 glow-border-effect">
                        <h3 className="text-2xl font-heading mb-8 text-center md:text-left text-nebula-primary glow-text-primary">Performance Metrics</h3>
                        <div className="space-y-5">
                            {performanceMetrics.map((metric) => (
                                <div key={metric.label}>
                                    <div className="flex justify-between items-center text-md mb-1.5">
                                        <span className="text-nebula-muted-foreground">{metric.label}</span>
                                        <span className={`font-semibold ${metric.valueColorClass}`}>{metric.value}</span>
                                    </div>
                                    <div className={`w-full bg-nebula-bg h-2.5 rounded-full overflow-hidden border border-nebula-border/20`}>
                                        <div className={`${metric.colorClass} h-full rounded-full`} style={{ width: '100%' }}></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>


                 {/* Reliability & Uptime Section - Simplified from original concept */}
                <div className="mt-16 md:mt-24 text-center">
                    <h3 className="text-3xl font-heading mb-4 text-nebula-primary glow-text-primary">Reliable Service & Uptime</h3>
                    <p className="text-nebula-muted-foreground max-w-3xl mx-auto text-lg mb-8">
                        Our infrastructure is designed for high availability, ensuring your IP authorizations are processed promptly. We leverage ControlD's robust network for dependable service.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 max-w-2xl mx-auto">
                        <div className="bg-nebula-card-bg/70 p-6 rounded-lg border border-nebula-border/30 feature-card-nebula">
                            <ServerIcon className="h-10 w-10 text-nebula-primary mx-auto mb-3" />
                            <h4 className="text-xl font-heading mb-2 text-nebula-foreground">Redundant Systems</h4>
                            <p className="text-sm text-nebula-muted-foreground">ControlD's infrastructure ensures high availability and fault tolerance.</p>
                        </div>
                        <div className="bg-nebula-card-bg/70 p-6 rounded-lg border border-nebula-border/30 feature-card-nebula">
                            <Shuffle className="h-10 w-10 text-nebula-secondary mx-auto mb-3" />
                            <h4 className="text-xl font-heading mb-2 text-nebula-foreground">Automatic Failover</h4>
                            <p className="text-sm text-nebula-muted-foreground">Seamless routing via ControlD minimizes disruptions.</p>
                        </div>
                    </div>
                </div>

            </div>
        </section>

        {/* Simplified Footer */}
        <footer className="bg-nebula-bg py-10 border-t border-nebula-border/20 relative z-10">
            <div className="container mx-auto px-6 text-center">
                <p className="text-nebula-muted-foreground text-sm">
                    &copy; {currentYear} ControlD Manager. All rights reserved.
                </p>
                 <p className="text-xs text-nebula-muted-foreground/50 mt-1">
                    This site provides a management interface for ControlD services. Not affiliated with Control D.
                </p>
            </div>
        </footer>
    </div>
  );
}

    