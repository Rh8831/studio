
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'; // Removed CardDescription, CardFooter
import { CheckCircle, ShieldCheck, Zap, Globe, MonitorSmartphone, KeyRound, Wifi, XCircle, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState, useTransition } from 'react';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { authorizeIpWithCodeAction, getDeviceConfigsAction, DeviceConfig } from '@/app/actions';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
                toast({ title: 'خطا در تشخیص IP', description: 'IP شما شناسایی نشد. لطفا دستی وارد کنید.', variant: 'warning' });
            } finally {
                setIpLoading(false);
            }

            try {
                const devicesResult = await getDeviceConfigsAction();
                if (devicesResult.success) {
                    setDeviceConfigs(devicesResult.devices);
                    if (devicesResult.devices.length > 0) {
                        setSelectedDeviceId(devicesResult.devices[0].deviceId);
                    }
                } else {
                    toast({ title: 'خطا در بارگیری دستگاه‌ها', description: devicesResult.message || 'لیست دستگاه‌ها بارگیری نشد.', variant: 'destructive' });
                }
            } catch (error) {
                console.error("Failed to fetch devices:", error);
                toast({ title: 'خطای سرور', description: 'خطا در بارگیری لیست دستگاه‌ها.', variant: 'destructive' });
            } finally {
                setLoadingDevices(false);
            }
        };
        fetchInitialData();
    }, [toast]);

    const handleAuthorizeWithCode = () => {
        setDnsServers(null);
        setAuthorizationError(null);
        const ipToAuthorize = manualIp.trim() || detectedIp;

        if (!accessCode) { toast({ title: 'خطا', description: 'لطفا کد دسترسی را وارد کنید.', variant: 'destructive' }); return; }
        if (!ipToAuthorize) { toast({ title: 'خطا', description: 'آدرس IP الزامی است.', variant: 'destructive' }); return; }
        if (manualIp.trim() && !IP_REGEX.test(manualIp.trim())) { toast({ title: 'IP نامعتبر', description: 'فرمت آدرس IP صحیح نیست.', variant: 'destructive'}); return; }
        if (!selectedDeviceId) { toast({ title: 'خطا', description: 'لطفا یک دستگاه (پروفایل) را انتخاب کنید.', variant: 'destructive' }); return; }

        startAuthorizeTransition(async () => {
            const result = await authorizeIpWithCodeAction(accessCode, ipToAuthorize, selectedDeviceId);
            if (result.success) {
                if (result.dnsServers && result.dnsServers.length > 0) {
                    setDnsServers(result.dnsServers);
                } else {
                    // Handle case where DNS servers might not be configured for the device, though UI should prevent this
                    const selectedDeviceName = deviceConfigs.find(d => d.deviceId === selectedDeviceId)?.name || 'انتخاب شده';
                    setDnsServers(null); // Explicitly set to null if no DNS servers
                    toast({ title: 'موفقیت (بدون DNS)', description: `IP ${ipToAuthorize} تایید شد اما DNS برای دستگاه ${selectedDeviceName} تنظیم نشده است.`, variant: 'warning' });
                }
                toast({ title: 'موفقیت!', description: result.message || `آدرس IP ${ipToAuthorize} با موفقیت تایید شد.` });
            } else {
                setAuthorizationError(result.message || 'خطا در تایید IP.');
                toast({ title: 'تایید ناموفق', description: result.message || `خطا در تایید IP ${ipToAuthorize}.`, variant: 'destructive' });
            }
        });
    };

    const ipForButton = manualIp.trim() || detectedIp;
    const isLoading = ipLoading || loadingDevices;

  return (
    <div className="flex flex-col min-h-screen">
      <section className="w-full py-12 md:py-24 lg:py-32 xl:py-48 bg-gradient-to-br from-background to-secondary">
        <div className="container px-4 md:px-6">
          <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:gap-12 xl:grid-cols-[1fr_600px]">
             <Image
              src="https://placehold.co/600x400.png"
              alt="تجربه اینترنت امن"
              width={600}
              height={400}
              className="mx-auto aspect-video overflow-hidden rounded-xl object-cover sm:w-full lg:order-last lg:aspect-square shadow-lg"
              data-ai-hint="network security"
              priority
            />
            <div className="flex flex-col justify-center space-y-4 text-right">
              <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-tighter sm:text-5xl xl:text-6xl/none text-foreground">
                  کنترل تجربه اینترنت خود را بدست بگیرید
                </h1>
                <p className="max-w-[600px] text-muted-foreground md:text-xl">
                  ControlD فیلترینگ DNS پیشرفته، خدمات پروکسی و مدیریت دستگاه را برای افزایش حریم خصوصی، امنیت و آزادی آنلاین شما ارائه می‌دهد. دسترسی ساده مبتنی بر کد.
                </p>
              </div>
              <div className="flex flex-col gap-2 min-[400px]:flex-row justify-end">
                 <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
                     <a href="#activate">
                         فعال سازی سرویس
                         <KeyRound className="ml-2 h-5 w-5" />
                     </a>
                 </Button>
                 <Button asChild variant="outline" size="lg">
                  <a href="#features">
                    بیشتر بدانید
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

        <section id="activate" className="w-full py-12 md:py-24 lg:py-32 bg-background border-t">
            <div className="container px-4 md:px-6 max-w-2xl mx-auto">
            <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
                <KeyRound className="h-12 w-12 text-accent" />
                <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl text-foreground">فعال سازی سرویس شما</h2>
                <p className="max-w-[600px] text-muted-foreground md:text-xl/relaxed">
                    کد دسترسی و IP مورد نظر برای تایید را وارد کنید. IP فعلی شما {isLoading ? 'درحال شناسایی...' : (detectedIp ? ` ${detectedIp} شناسایی شد` : 'شناسایی نشد')}.
                </p>
            </div>

            <Card className="w-full shadow-md border border-border">
                <CardContent className="pt-6">
                     <div className="space-y-4 text-right">
                        <div className="space-y-2">
                            <Label htmlFor="accessCode">کد دسترسی</Label>
                             <Input id="accessCode" type="text" placeholder="کد دسترسی خود را وارد کنید (مثال: CD-XXXXXXXX)" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} className="text-foreground placeholder:text-muted-foreground text-right" disabled={isAuthorizing} />
                        </div>
                         <div className="space-y-2">
                             <Label htmlFor="manualIp">IP برای تایید (اختیاری)</Label>
                             <Input id="manualIp" type="text" placeholder={detectedIp ? `شناسایی شده: ${detectedIp}` : 'آدرس IP را وارد کنید'} value={manualIp} onChange={(e) => setManualIp(e.target.value)} className="text-foreground placeholder:text-muted-foreground font-mono text-left" disabled={isAuthorizing} dir="ltr"/>
                             <p className="text-xs text-muted-foreground">برای استفاده از IP شناسایی شده ({isLoading ? '...' : detectedIp || 'هیچکدام'})، خالی بگذارید.</p>
                         </div>
                         <div className="space-y-2">
                            <Label htmlFor="deviceSelect">انتخاب پروفایل (ISP)</Label>
                            {loadingDevices ? (
                                <div className="flex items-center space-x-2 text-muted-foreground">
                                    <Loader2 className="h-4 w-4 animate-spin" /> <span>در حال بارگیری پروفایل‌ها...</span>
                                </div>
                            ) : deviceConfigs.length === 0 ? (
                                <p className="text-sm text-destructive">هیچ پروفایل دستگاهی تنظیم نشده است. لطفا با مدیر تماس بگیرید.</p>
                            ) : (
                                <Select value={selectedDeviceId} onValueChange={setSelectedDeviceId} disabled={isAuthorizing || loadingDevices} dir="rtl">
                                    <SelectTrigger id="deviceSelect" className="w-full text-right">
                                        <SelectValue placeholder="یک پروفایل را انتخاب کنید..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {deviceConfigs.map((device) => (
                                            <SelectItem key={device.deviceId} value={device.deviceId} className="text-right">
                                                {device.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                         </div>
                         <Button onClick={handleAuthorizeWithCode} className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isAuthorizing || isLoading || !ipForButton || deviceConfigs.length === 0}>
                             {isAuthorizing ? ( <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> در حال تایید...</> )
                              : isLoading && !manualIp.trim() ? ( <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> در حال شناسایی IP...</> )
                              : !ipForButton ? ( <><XCircle className="mr-2 h-4 w-4" /> IP را وارد یا شناسایی کنید</> )
                              : deviceConfigs.length === 0 ? ( <><XCircle className="mr-2 h-4 w-4" /> پروفایلی موجود نیست</>)
                              : ( <><Wifi className="mr-2 h-4 w-4" /> تایید IP {ipForButton}</> )}
                         </Button>
                     </div>

                    {authorizationError && ( <Alert variant="destructive" className="mt-6 text-right"><XCircle className="h-4 w-4 ml-2" /><AlertTitle>تایید ناموفق</AlertTitle><AlertDescription>{authorizationError}</AlertDescription></Alert> )}
                    {dnsServers && dnsServers.length > 0 && ( <Alert variant="default" className="mt-6 border-accent text-foreground text-right"><CheckCircle className="h-4 w-4 ml-2 text-accent" /><AlertTitle className="text-accent font-semibold">تایید موفقیت آمیز!</AlertTitle>
                        <AlertDescription className="mt-2 space-y-1">
                            <p>IP شما <span className="font-medium">{ipForButton}</span> تایید شد. از DNS سرورهای زیر برای دستگاه انتخابی استفاده کنید:</p>
                            <ul className="list-disc list-inside pr-2 font-mono text-sm text-left" dir="ltr">{dnsServers.map((server) => (<li key={server}>{server}</li>))}</ul>
                        </AlertDescription></Alert> )}
                    {!detectedIp && !isLoading && !manualIp.trim() && ( <Alert variant="warning" className="mt-6 text-right"><XCircle className="h-4 w-4 ml-2" /><AlertTitle>خطا در تشخیص IP</AlertTitle><AlertDescription>IP شما شناسایی نشد. لطفا IP مورد نظر را دستی وارد کنید.</AlertDescription></Alert> )}
                </CardContent>
            </Card>
            <p className="mt-6 text-center text-sm text-muted-foreground">به کد دسترسی نیاز دارید؟ از فروشندگان مجاز تهیه کنید.</p>
            </div>
        </section>

      <section id="features" className="w-full py-12 md:py-24 lg:py-32 bg-secondary/50">
        <div className="container px-4 md:px-6 text-center">
          <div className="flex flex-col items-center justify-center space-y-4 mb-12">
            <div className="space-y-2"><div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm text-secondary-foreground">ویژگی‌های کلیدی</div>
              <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl text-foreground">چرا ControlD را انتخاب کنیم؟</h2>
              <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">اینترنتی سریع‌تر، امن‌تر و خصوصی‌تر را با مجموعه ابزارهای قدرتمند ما تجربه کنید.</p>
            </div>
          </div>
          <div className="mx-auto grid max-w-5xl items-start gap-8 sm:grid-cols-2 md:gap-12 lg:grid-cols-3">
             <div className="grid gap-1 text-center"><ShieldCheck className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">حریم خصوصی پیشرفته</h3><p className="text-sm text-muted-foreground">مسدود کردن ردیاب‌ها، تبلیغات و دامنه‌های مخرب. عادات مرور خود را با DNS امن خصوصی نگه دارید.</p></div>
             <div className="grid gap-1 text-center"><Zap className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">مرور سریع‌تر</h3><p className="text-sm text-muted-foreground">تفکیک بهینه DNS به معنای زمان بارگذاری سریع‌تر وب‌سایت و تجربه آنلاین روان‌تر است.</p></div>
            <div className="grid gap-1 text-center"><Globe className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">شبکه پروکسی جهانی</h3><p className="text-sm text-muted-foreground">دور زدن محدودیت‌های جغرافیایی و دسترسی به محتوا از هر کجای دنیا با سرویس پروکسی قابل اعتماد ما.</p></div>
             <div className="grid gap-1 text-center"><MonitorSmartphone className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">سادگی تک دستگاهی</h3><p className="text-sm text-muted-foreground">یک آدرس IP را برای هر کد دسترسی مجاز کنید. مناسب برای استفاده شخصی یا ایمن سازی اتصال اصلی شما.</p></div>
             <div className="grid gap-1 text-center"><CheckCircle className="h-10 w-10 mx-auto text-accent" /><h3 className="text-lg font-bold text-foreground">فیلترهای قابل تنظیم</h3><p className="text-sm text-muted-foreground">قوانین فیلترینگ خود را برای مسدود کردن دسته‌بندی‌های محتوای خاص، سرویس‌ها یا ایجاد قوانین سفارشی از طریق داشبورد ControlD تنظیم کنید.</p></div>
             <div className="grid gap-1 text-center"><svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg><h3 className="text-lg font-bold text-foreground">زیرساخت قابل اعتماد</h3><p className="text-sm text-muted-foreground">ساخته شده بر روی یک شبکه جهانی قوی که تضمین کننده آپتایم بالا و عملکرد پایدار است.</p></div>
          </div>
        </div>
      </section>

       {/* Removed Static DNS section */}

       <footer className="flex flex-col gap-2 sm:flex-row py-6 w-full shrink-0 items-center px-4 md:px-6 border-t bg-background">
        <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} مدیر ControlD. تمامی حقوق محفوظ است.</p>
        <nav className="sm:ml-auto flex gap-4 sm:gap-6">
          <Link href="/terms" className="text-xs hover:underline underline-offset-4 text-muted-foreground">شرایط خدمات</Link>
          <Link href="/privacy" className="text-xs hover:underline underline-offset-4 text-muted-foreground">سیاست حفظ حریم خصوصی</Link>
        </nav>
      </footer>
    </div>
  );
}
