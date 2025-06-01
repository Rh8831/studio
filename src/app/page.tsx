
'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import {
  KeyRound,
  Wifi,
  XCircle,
  Loader2,
  Info,
  ArrowRight,
  CheckCircle as LucideCheckCircle,
  ShieldCheck as LucideShieldCheck,
  Zap as LucideZap,
  Globe as LucideGlobe,
  ListChecks,
  EyeOff,
  Rocket,
  LockKeyhole,
  SlidersHorizontal,
  ServerIcon,
  Shuffle,
  Gauge,
  X,
  Minus,
  Maximize2,
  Menu as MenuIcon,
  Github,
  Phone,
  Send,
} from 'lucide-react';

import { Button as ShadButton } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input as ShadInput } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useToast } from '@/hooks/use-toast';
import { authorizeIpWithCodeAction, getDeviceConfigsAction, type DeviceConfig } from '@/app/actions';

const IP_REGEX = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
const NUM_BARS = 20;
const MIN_BAR_HEIGHT = 20;
const MAX_BAR_HEIGHT = 95;

export default function Home() {
    const [detectedIp, setDetectedIp] = useState<string | null>(null);
    const [ipLoading, setIpLoading] = useState(true);
    const [manualIp, setManualIp] = useState<string>('');
    const [accessCode, setAccessCode] = useState('');
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
    const [deviceConfigs, setDeviceConfigs] = useState<DeviceConfig[]>([]);
    const [loadingDevices, setLoadingDevices] = useState(true);
    const [currentYear, setCurrentYear] = useState<number | null>(null);

    const [isAuthorizing, startAuthorizeTransition] = useTransition();
    const [dnsServers, setDnsServers] = useState<string[] | null>(null);
    const [authorizationError, setAuthorizationError] = useState<string | null>(null);
    const [authorizationMessage, setAuthorizationMessage] = useState<string | null>(null);
    const { toast } = useToast();

    const [barHeights, setBarHeights] = useState<number[]>([]);

    useEffect(() => {
        // Client-side only initializations
        const initializeClientSideState = () => {
            setCurrentYear(new Date().getFullYear());
            setBarHeights(
                Array(NUM_BARS).fill(0).map(() => Math.floor(Math.random() * (MAX_BAR_HEIGHT - MIN_BAR_HEIGHT + 1)) + MIN_BAR_HEIGHT)
            );
        };
        initializeClientSideState();

        const fetchIpAndDevices = async () => {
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
        fetchIpAndDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (barHeights.length === 0) {
          return;
        }

        const intervalId = setInterval(() => {
          setBarHeights((prevHeights) => {
            if (prevHeights.length === 0) return [];

            let newRandomHeight;
            const lastBarHeight = prevHeights[prevHeights.length - 1];
            do {
              newRandomHeight =
                Math.floor(Math.random() * (MAX_BAR_HEIGHT - MIN_BAR_HEIGHT + 1)) +
                MIN_BAR_HEIGHT;
            } while (prevHeights.length > 0 && newRandomHeight === lastBarHeight);

            return [...prevHeights.slice(1), newRandomHeight];
          });
        }, 10000);

        return () => clearInterval(intervalId);
      }, [barHeights.length]);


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
                     setDnsServers(null);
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

    const featureItems = [
      { icon: Rocket, title: "Unmatched Performance", description: "Fast IP authorization, global profile access for optimized connections." },
      { icon: LockKeyhole, title: "Military-Grade Security", description: "Your IP authorization is managed securely, with API keys handled server-side." },
      { icon: EyeOff, title: "True Privacy", description: "We facilitate your privacy through ControlD's robust features. Your IP, your control." },
    ];

    const performanceMetrics = [
        { label: "Speed", value: "Instant", colorClass: "bg-nebula-primary", valueColorClass: "text-nebula-primary" },
        { label: "Security", value: "Enhanced", colorClass: "bg-nebula-secondary", valueColorClass: "text-nebula-secondary" },
        { label: "Privacy", value: "Max Protected", colorClass: "bg-nebula-accent", valueColorClass: "text-nebula-accent" },
        { label: "Uptime", value: "99.999%", colorClass: "bg-green-500", valueColorClass: "text-green-400" },
    ];

  return (
    <div className="font-sans text-nebula-foreground min-h-screen overflow-x-hidden">
        <div className="orb orb-1 animate-float"></div>
        <div className="orb orb-2 animate-float" style={{animationDirection: 'reverse', animationDuration: '10s'}}></div>

        {/* Hero Section */}
        <section className="hero-background-fade relative overflow-hidden -mt-16 pt-28 md:pt-40 lg:pt-48 xl:pt-64 pb-8 md:pb-10 lg:pb-12 xl:pb-16">
          <div className="container mx-auto relative z-10">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              {/* Left Side: Text Content & CTAs */}
              <div className="text-center lg:text-left">
                <h1 className="text-5xl md:text-6xl lg:text-7xl font-heading mb-8">
                  <span className="block text-nebula-primary glow-text-primary gradient-text">Revolutionize</span>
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
                  <span className="h-3 w-3 bg-red-500 rounded-full flex items-center justify-center"><X className="h-2 w-2 text-black/60"/></span>
                  <span className="h-3 w-3 bg-yellow-400 rounded-full flex items-center justify-center"><Minus className="h-2 w-2 text-black/60"/></span>
                  <span className="h-3 w-3 bg-green-500 rounded-full flex items-center justify-center"><Maximize2 className="h-2 w-2 text-black/60"/></span>
                </div>
                <p className="text-xs text-nebula-muted-foreground text-right mb-4 mt-1">ControlD Manager Panel</p>

                <div className="space-y-6">
                  <div className="p-4 bg-black/20 rounded-lg">
                    <div className="flex items-center text-nebula-foreground mb-1">
                      <LucideZap className="text-nebula-primary h-5 w-5 mr-3 shrink-0" />
                      <span className="font-medium">Connection Speed</span>
                    </div>
                    <p className="text-green-400 font-semibold text-lg ml-8">Optimized</p>
                  </div>

                  <div className="p-4 bg-black/20 rounded-lg">
                    <div className="flex items-center text-nebula-foreground mb-1">
                      <LucideShieldCheck className="text-nebula-secondary h-5 w-5 mr-3 shrink-0" />
                      <span className="font-medium">Security Status</span>
                    </div>
                    <p className="text-green-400 font-semibold text-lg ml-8">Enhanced Protection</p>
                  </div>

                  <div className="p-4 bg-black/20 rounded-lg">
                    <div className="flex items-center text-nebula-foreground mb-1">
                      <EyeOff className="text-nebula-accent h-5 w-5 mr-3 shrink-0" />
                      <span className="font-medium">Privacy Level</span>
                    </div>
                    <p className="text-green-400 font-semibold text-lg ml-8">Maximized</p>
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
        <section id="activate" className="py-12 md:py-16 relative z-10">
            <div className="container mx-auto max-w-3xl">
                <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
                    <KeyRound className="h-12 w-12 text-nebula-primary glow-text-primary" />
                    <h2 className="text-3xl md:text-4xl font-heading tracking-tight text-white glow-text-primary">Activate Your Service</h2>
                    <p className="max-w-lg text-nebula-muted-foreground md:text-xl">
                        Enter your access code and the IP address you wish to authorize. Your current IP is {isLoading ? <><Loader2 className="inline mr-1 h-4 w-4 animate-spin" />detecting...</> : (detectedIp ? <span className="text-nebula-primary font-mono">{` ${detectedIp}`}</span> : <span className="text-red-400">'not detected'</span>)}.
                    </p>
                </div>

                <Card className="bg-nebula-card-bg p-6 md:p-8 rounded-xl border border-nebula-border shadow-xl glow-border-effect-secondary w-full">
                    <CardHeader className="p-0 mb-6">
                        <CardTitle className="text-xl font-heading text-center text-nebula-primary">Service Activation</CardTitle>
                        <CardDescription className="text-nebula-muted-foreground text-center text-sm">Use your code to authorize an IP on a selected profile.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="space-y-6">
                            <div>
                                <Label htmlFor="accessCode" className="block font-medium text-sm text-nebula-foreground mb-1">Access Code</Label>
                                <ShadInput id="accessCode" type="text" placeholder="Enter your access code (e.g., CD-XXXXXXXX)" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} className="input-nebula" disabled={isAuthorizing} />
                            </div>
                            <div>
                                <Label htmlFor="manualIp" className="block font-medium text-sm text-nebula-foreground mb-1">IP to Authorize (Optional)</Label>
                                <ShadInput id="manualIp" type="text" placeholder={detectedIp ? `Current public IP: ${detectedIp}` : 'Enter IP address'} value={manualIp} onChange={(e) => setManualIp(e.target.value)} className="input-nebula font-mono" disabled={isAuthorizing}/>
                                <p className="text-xs text-nebula-muted-foreground mt-1">Leave empty to use the detected IP ({isLoading ? <Loader2 className="inline h-3 w-3 animate-spin" /> : detectedIp || 'None'}).</p>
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
                            <ShadButton onClick={handleAuthorizeWithCode} className="w-full btn-nebula-primary py-3 text-base" disabled={isAuthorizing || isLoading || !ipForButton || deviceConfigs.length === 0 || !selectedDeviceId}>
                                {isAuthorizing ? ( <><Loader2 className="inline mr-2 h-4 w-4 animate-spin" /> Authorizing...</> )
                                : isLoading && !manualIp.trim() ? ( <><Loader2 className="inline mr-2 h-4 w-4 animate-spin" /> Detecting IP...</> )
                                : !ipForButton ? ( <><XCircle className="inline mr-2 h-4 w-4" /> Enter IP</> )
                                : deviceConfigs.length === 0 ? ( <><XCircle className="inline mr-2 h-4 w-4" /> No Profiles</>)
                                : !selectedDeviceId ? ( <><XCircle className="inline mr-2 h-4 w-4" /> Select Profile</>)
                                : ( <><Wifi className="inline mr-2 h-4 w-4" /> Authorize IP {ipForButton}</> )}
                            </ShadButton>
                        </div>

                        {authorizationError && (
                            <Alert variant="destructive" className="mt-6 p-4 alert-nebula-destructive">
                                <XCircle className="h-5 w-5 mr-2" />
                                <AlertTitle className="alert-title-nebula text-lg">Authorization Failed</AlertTitle>
                                <AlertDescription className="text-base">{authorizationError}</AlertDescription>
                            </Alert>
                        )}
                        {authorizationMessage && !authorizationError && (
                            <Alert variant="default" className="mt-6 p-4 alert-nebula-success">
                                <LucideCheckCircle className="h-5 w-5 mr-2" />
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
                                <Info className="h-5 w-5 mr-2" />
                                <AlertTitle className="alert-title-nebula text-lg">IP Detection Note</AlertTitle>
                                <AlertDescription className="text-base">Your IP was not detected. Please enter the desired IP manually.</AlertDescription>
                            </Alert>
                        )}
                    </CardContent>
                </Card>
                <p className="mt-8 text-center text-sm text-nebula-muted-foreground">Need an access code? Codes are provided by authorized administrators.</p>
            </div>
        </section>

        {/* "Why Choose Us?" / Features Section */}
        <section id="features" className="py-16 md:py-20 relative z-10">
            <div className="container mx-auto">
                <div className="text-center mb-16">
                    <h2 className="text-4xl md:text-5xl font-heading mb-4 text-nebula-foreground glow-text-primary">
                        Why Choose <span className="text-nebula-secondary">ControlD Manager?</span>
                    </h2>
                    <p className="text-nebula-muted-foreground max-w-2xl mx-auto text-lg">
                        Combining cutting-edge technology with user-friendly features for unparalleled IP authorization control.
                    </p>
                </div>

                <div className="grid md:grid-cols-2 gap-10 lg:gap-16 items-start">
                  {/* Left Column for textual features */}
                  <div className="space-y-12">
                    {featureItems.map((feature, index) => (
                      <div key={index} className="flex items-start gap-6">
                         <feature.icon className={`h-10 w-10 flex-shrink-0 ${
                            index % 3 === 0 ? 'text-nebula-primary' :
                            index % 3 === 1 ? 'text-nebula-secondary' :
                            'text-nebula-accent'
                         }`} />
                        <div>
                          <h3 className="text-2xl font-heading mb-2 text-nebula-foreground">{feature.title}</h3>
                          <p className="text-nebula-muted-foreground text-md">{feature.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Right Column for Performance Metrics Card */}
                  <div>
                    <Card className="bg-nebula-card-bg/80 border border-nebula-border/40 rounded-xl shadow-xl p-6 md:p-8 glow-border-effect-primary flex flex-col h-full">
                      <CardHeader className="p-0 mb-6 md:mb-8 text-center md:text-left">
                        <CardTitle className="text-2xl font-heading text-nebula-primary glow-text-primary">Performance Snapshot</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0 space-y-5 flex-grow">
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
                      </CardContent>
                    </Card>
                  </div>
                </div>
            </div>
        </section>


        {/* Reliability & Uptime Section */}
        <section className="py-16 md:py-20 relative z-10">
            <div className="container mx-auto">
                <div className="flex flex-col lg:flex-row items-center gap-12 lg:gap-16">
                    <div className="lg:w-1/2 text-center lg:text-left">
                        <h2 className="text-3xl md:text-4xl font-heading mb-6">
                            <span className="text-nebula-primary glow-text-primary">99.999%</span> Uptime Guarantee
                        </h2>
                        <p className="text-nebula-muted-foreground text-lg mb-8">
                            Our redundant infrastructure ensures your IP authorizations are processed promptly and reliably. We're so confident in our service, leveraging ControlD's robust network.
                        </p>
                        <div className="space-y-6">
                            <div className="flex items-center gap-4">
                                <div className="flex-shrink-0 w-12 h-12 rounded-full bg-nebula-primary/10 border border-nebula-primary/30 flex items-center justify-center">
                                    <ServerIcon className="w-6 h-6 text-nebula-primary" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-heading text-nebula-foreground">Redundant Systems</h3>
                                    <p className="text-nebula-muted-foreground text-sm">ControlD's infrastructure ensures high availability and fault tolerance for IP authorization.</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                <div className="flex-shrink-0 w-12 h-12 rounded-full bg-nebula-secondary/10 border border-nebula-secondary/30 flex items-center justify-center">
                                    <Shuffle className="w-6 h-6 text-nebula-secondary" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-heading text-nebula-foreground">Automatic Failover</h3>
                                    <p className="text-nebula-muted-foreground text-sm">Seamless routing via ControlD minimizes disruptions to your IP management.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="lg:w-1/2 relative mt-10 lg:mt-0">
                        <div className="bg-nebula-card-bg/80 backdrop-blur-md rounded-xl p-6 md:p-8 glow-border-effect-primary shadow-2xl">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-xl font-heading text-nebula-foreground">Global Authorization Speed</h3>
                                <span className="text-nebula-primary text-sm font-medium">Near Real-time</span>
                            </div>
                            { barHeights.length > 0 ? (
                            <div className="h-64 bg-nebula-bg/50 rounded-lg px-4 sm:px-6 py-4 mb-6 flex items-end space-x-1 md:space-x-2 justify-start">
                                {barHeights.map((height, i) => (
                                    <div
                                        key={i}
                                        className="w-3 md:w-4 bg-nebula-primary rounded-t"
                                        style={{ height: `${height}%` }}
                                    ></div>
                                ))}
                            </div>
                            ) : (
                                <div className="h-64 bg-nebula-bg/50 rounded-lg px-4 sm:px-6 py-4 mb-6 flex items-center justify-center text-nebula-muted-foreground">
                                    <Loader2 className="h-8 w-8 animate-spin" />
                                </div>
                            )}
                            <div className="grid grid-cols-3 gap-4 text-center">
                                <div>
                                    <div className="text-2xl font-heading text-nebula-primary">8ms</div>
                                    <div className="text-xs text-nebula-muted-foreground">North America</div>
                                </div>
                                <div>
                                    <div className="text-2xl font-heading text-nebula-primary">12ms</div>
                                    <div className="text-xs text-nebula-muted-foreground">Europe</div>
                                </div>
                                <div>
                                    <div className="text-2xl font-heading text-nebula-primary">16ms</div>
                                    <div className="text-xs text-nebula-muted-foreground">Asia</div>
                                </div>
                            </div>
                        </div>
                        <div className="absolute -bottom-6 -right-6 w-24 h-24 rounded-full bg-nebula-accent/20 flex items-center justify-center filter blur-md opacity-70">
                            <Gauge className="text-nebula-accent text-4xl opacity-50" />
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <footer className="py-12 md:py-16 border-t border-nebula-border/20 relative z-10 bg-background">
          <div className="container mx-auto">
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10 text-sm">
              {/* Column 1: About/Brand */}
              <div>
                <Link href="/" className="flex items-center gap-2 mb-2">
                  <LucideShieldCheck className="h-7 w-7 text-nebula-primary" />
                  <span className="text-xl font-heading text-nebula-foreground">
                    ControlD Manager
                  </span>
                </Link>
                <p className="text-nebula-muted-foreground mb-3">
                  Your personal dashboard for managing ControlD IP authorizations with enhanced speed and security.
                </p>
                {currentYear !== null && (
                  <p className="text-nebula-muted-foreground text-xs">
                    &copy; {currentYear} ControlD Manager. All rights reserved.
                  </p>
                )}
              </div>

              {/* Column 2: Quick Links */}
              <div className="lg:ml-16">
                <h3 className="text-base font-semibold text-nebula-primary mb-4 font-heading">Quick Links</h3>
                <ul className="space-y-2">
                  <li><Link href="/#activate" className="text-nebula-muted-foreground hover:text-nebula-primary transition-colors">Activate Code</Link></li>
                  <li><Link href="/#features" className="text-nebula-muted-foreground hover:text-nebula-primary transition-colors">Features</Link></li>
                </ul>
              </div>

              {/* Column 3: Contact */}
              <div>
                <h3 className="text-base font-semibold text-nebula-primary mb-4 font-heading">Connect & Contact</h3>
                <ul className="space-y-2">
                  <li>
                    <a href="https://github.com/Rh8831/" target="_blank" rel="noopener noreferrer" className="flex items-center text-nebula-muted-foreground hover:text-nebula-primary transition-colors">
                      <Github className="h-5 w-5 mr-2.5 text-nebula-accent" />
                      <span>GitHub: Rh8831</span>
                    </a>
                  </li>
                  <li>
                    <a href="tel:+989393139270" className="flex items-center text-nebula-muted-foreground hover:text-nebula-primary transition-colors">
                      <Phone className="h-5 w-5 mr-2.5 text-nebula-accent" />
                      <span>+98 939 313 9270</span>
                    </a>
                  </li>
                  <li>
                    <a href="https://t.me/h1h1h1" target="_blank" rel="noopener noreferrer" className="flex items-center text-nebula-muted-foreground hover:text-nebula-primary transition-colors">
                      <Send className="h-5 w-5 mr-2.5 text-nebula-accent" />
                      <span>Telegram: @h1h1h1</span>
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </footer>
    </div>
  );
}
