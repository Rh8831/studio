
'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState, useTransition } from 'react';
import { KeyRound, Wifi, XCircle, Loader2, Info, ArrowRight, CheckCircle as LucideCheckCircle, ShieldCheck as LucideShieldCheck, Zap as LucideZap, Globe as LucideGlobe, ListChecks as LucideListChecks, Rocket, LockKeyhole, EyeOff, SlidersHorizontal, Server, Shuffle, Menu, UserCheck } from 'lucide-react';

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

    const [isAuthorizing, startAuthorizeTransition] = useTransition();
    const [dnsServers, setDnsServers] = useState<string[] | null>(null);
    const [authorizationError, setAuthorizationError] = useState<string | null>(null);
    const [authorizationMessage, setAuthorizationMessage] = useState<string | null>(null);
    const { toast } = useToast();
    const [currentYear, setCurrentYear] = useState(new Date().getFullYear());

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
                    setDnsServers(null);
                    toast({ title: 'Success', description: `${result.message || `IP ${ipToAuthorize} authorized for ${deviceName}`}. DNS server info for this profile might be incomplete.`, variant: 'default' });
                }
                if (result.message) { 
                   toast({ title: 'Success!', description: result.message });
                }
            } else {
                setAuthorizationError(result.message || 'Error authorizing IP.');
                toast({ title: 'Authorization Failed', description: result.message || `Error authorizing IP ${ipToAuthorize}.`, variant: 'destructive' });
            }
        });
    };

    const ipForButton = manualIp.trim() || detectedIp;
    const isLoading = ipLoading || loadingDevices;

    const features = [
        { title: "Unmatched Performance", description: "Fast IP authorization, global profile access for optimized routing.", icon: Rocket, metric: "Instant", metricColor: "text-nebula-primary" },
        { title: "Military-Grade Security", description: "Secure server-side API key management for your peace of mind.", icon: LockKeyhole, metric: "End-to-End", metricColor: "text-nebula-secondary" },
        { title: "True Privacy", description: "Your IP data handled with discretion. We facilitate your privacy through ControlD.", icon: EyeOff, metric: "Guaranteed", metricColor: "text-nebula-accent" },
        { title: "Flexible Control", description: "Multi-IP authorization per code, choice of device profiles.", icon: SlidersHorizontal, metricColor: "text-green-400", metricLabel: "Multi-IP" },
    ];

  return (
    <div className="font-sans bg-nebula-bg text-nebula-foreground min-h-screen overflow-x-hidden">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>

        {/* New Hero Section */}
        <section className="relative bg-nebula-grid-pattern overflow-hidden -mt-16 pt-32 md:pt-48 lg:pt-56 pb-20 md:pb-32 lg:pb-40">
          <div className="container mx-auto px-6 relative z-10">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              {/* Left Side: Text Content & CTAs */}
              <div className="text-center lg:text-left">
                <h1 className="text-5xl md:text-6xl lg:text-7xl font-heading mb-8">
                  <span className="block glow-text-primary">Revolutionize</span>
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

              {/* Right Side: Control Panel Visual */}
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
        <section id="activate" className="py-16 md:py-24 relative z-10">
            <div className="container mx-auto px-4 md:px-6 max-w-2xl">
                <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
                    <KeyRound className="h-12 w-12 text-nebula-primary glow-text-primary" />
                    <h2 className="text-3xl md:text-4xl font-heading tracking-tight text-white glow-text-primary">Activate Your Service</h2>
                    <p className="max-w-lg text-nebula-muted-foreground md:text-xl">
                        Enter your access code and the IP address. Your current IP is {isLoading ? 'detecting...' : (detectedIp ? <span className="text-nebula-primary font-mono">{` ${detectedIp}`}</span> : <span className="text-nebula-secondary">'not detected'</span>)}.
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
                            <ShadInput id="manualIp" type="text" placeholder={detectedIp ? `Current: ${detectedIp}` : 'Enter IP address'} value={manualIp} onChange={(e) => setManualIp(e.target.value)} className="input-nebula font-mono" disabled={isAuthorizing}/>
                            <p className="text-xs text-nebula-muted-foreground mt-1">Leave empty for detected IP ({isLoading ? '...' : detectedIp || 'None'}).</p>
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
                                    <SelectTrigger id="deviceSelect" className="input-nebula text-left h-auto py-3">
                                        <SelectValue placeholder="Select a profile..." />
                                    </SelectTrigger>
                                    <SelectContent> {/* RadixSelectContent applies theme styles from globals.css */}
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
                            : !ipForButton ? ( <><XCircle className="inline mr-2 h-4 w-4" /> IP Needed</> )
                            : deviceConfigs.length === 0 ? ( <><XCircle className="inline mr-2 h-4 w-4" /> No Profiles</>)
                            : !selectedDeviceId ? ( <><XCircle className="inline mr-2 h-4 w-4" /> Select Profile</>)
                            : ( <><Wifi className="inline mr-2 h-4 w-4" /> Authorize IP {ipForButton}</> )}
                        </button>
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
                                    <p className="font-medium mt-2">Use these DNS servers:</p>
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
                            <AlertDescription className="text-base">Your IP was not detected. Please enter it manually.</AlertDescription>
                        </Alert> 
                    )}
                </div>
                <p className="mt-8 text-center text-sm text-nebula-muted-foreground">Need an access code? Codes are provided by administrators or resellers.</p>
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
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 items-stretch">
                    {features.map((feature, index) => (
                        <div key={index} className="feature-card-nebula flex flex-col items-center text-center transition-all duration-300 hover:scale-105 hover:shadow-glow-primary h-full">
                           <div className={`p-3 rounded-full bg-nebula-primary/10 mb-5 border border-nebula-primary/30`}>
                             <feature.icon className={`h-8 w-8 ${index % 2 === 0 ? 'text-nebula-primary' : 'text-nebula-secondary'}`} />
                           </div>
                            <h3 className="text-xl font-heading mb-2 text-nebula-foreground">{feature.title}</h3>
                            <p className="text-nebula-muted-foreground text-sm mb-3 flex-grow">{feature.description}</p>
                            {feature.metric && (
                                <p className={`text-sm font-semibold ${feature.metricColor}`}>
                                    {feature.metricLabel || feature.title.split(' ')[0]}: {feature.metric}
                                </p>
                            )}
                        </div>
                    ))}
                </div>

                {/* Overall Metrics Display */}
                <div className="mt-16 max-w-3xl mx-auto p-6 bg-nebula-card-bg border border-nebula-border rounded-xl shadow-lg">
                    <h3 className="text-2xl font-heading mb-6 text-center text-nebula-primary glow-text-primary">Service Excellence Metrics</h3>
                    <div className="space-y-4">
                        {features.filter(f => f.metric).map((item, idx) => (
                            <div key={idx}>
                                <div className="flex justify-between text-sm font-medium text-nebula-foreground mb-1">
                                    <span>{item.metricLabel || item.title.split(' ')[0]}</span>
                                    <span className={item.metricColor}>{item.metric}</span>
                                </div>
                                <div className="w-full bg-nebula-bg h-3 rounded-full overflow-hidden border border-nebula-border/30">
                                    <div 
                                        className={`h-full rounded-full ${item.metric === "Instant" || item.metric === "End-to-End" || item.metric === "Guaranteed" || item.metric === "99.999%" ? "bg-gradient-to-r from-nebula-primary to-nebula-accent" : "bg-nebula-muted-foreground"}`}
                                        style={{ width: item.metric === "Instant" || item.metric === "End-to-End" || item.metric === "Guaranteed" || item.metric === "99.999%" ? '100%' : '70%' }}
                                    ></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>

        {/* Reliability & Uptime Section */}
        <section className="py-20 md:py-24 bg-nebula-grid-pattern relative z-10">
            <div className="container mx-auto px-6">
                <div className="flex flex-col lg:flex-row items-center gap-12">
                    <div className="lg:w-1/2">
                        <h2 className="text-4xl md:text-5xl font-heading mb-6 glow-text-secondary">
                           <span className="text-nebula-primary">99.999%</span> Uptime Guarantee
                        </h2>
                        <p className="text-nebula-muted-foreground text-lg mb-8">
                            Our service relies on ControlD's robust infrastructure, ensuring your IP authorizations are consistently applied and available when you need them most.
                        </p>
                        <div className="space-y-6">
                            <div className="flex items-start">
                                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-nebula-primary/10 flex items-center justify-center mr-4 border border-nebula-primary/30">
                                    <Server className="h-5 w-5 text-nebula-primary" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-heading text-nebula-foreground">ControlD Infrastructure</h3>
                                    <p className="text-nebula-muted-foreground text-sm">Leveraging multiple data centers for continuous availability of the underlying DNS service.</p>
                                </div>
                            </div>
                            <div className="flex items-start">
                                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-nebula-secondary/10 flex items-center justify-center mr-4 border border-nebula-secondary/30">
                                    <Shuffle className="h-5 w-5 text-nebula-secondary" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-heading text-nebula-foreground">Reliable API Interaction</h3>
                                    <p className="text-nebula-muted-foreground text-sm">Seamless API communication ensures your IP changes are processed promptly.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="lg:w-1/2 relative mt-10 lg:mt-0">
                        <div className="bg-nebula-card-bg rounded-xl p-6 md:p-8 shadow-xl glow-border-effect-primary">
                            <h3 className="text-xl font-heading mb-4 text-center text-nebula-primary">Global Profile Access Speed</h3>
                            <p className="text-xs text-nebula-muted-foreground text-center mb-6">IP authorization changes are propagated rapidly via ControlD's global network.</p>
                            <div className="h-48 md:h-64 bg-nebula-bg/50 rounded-lg p-4">
                                {/* Mocked Bar Chart */}
                                <div className="h-full flex items-end justify-around space-x-1 md:space-x-2">
                                    {[70, 90, 80, 95, 75].map((h, i) => (
                                        <div key={i} className="w-1/5 rounded-t-md bg-gradient-to-t from-nebula-primary/70 to-nebula-accent/70 animate-pulse-slow" style={{ height: `${h}%`, animationDelay: `${i * 0.1}s` }}></div>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2 md:gap-4 text-center mt-6">
                                <div>
                                    <div className="text-xl md:text-2xl font-bold font-heading text-nebula-primary">Fast</div>
                                    <div className="text-xs text-nebula-muted-foreground">North America</div>
                                </div>
                                <div>
                                    <div className="text-xl md:text-2xl font-bold font-heading text-nebula-primary">Fast</div>
                                    <div className="text-xs text-nebula-muted-foreground">Europe</div>
                                </div>
                                <div>
                                    <div className="text-xl md:text-2xl font-bold font-heading text-nebula-primary">Fast</div>
                                    <div className="text-xs text-nebula-muted-foreground">Asia</div>
                                </div>
                            </div>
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

