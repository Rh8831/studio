import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle, ShieldCheck, Zap, Globe, MonitorSmartphone, ArrowRight } from 'lucide-react';
import Image from 'next/image';

export default function Home() {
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
            />
            <div className="flex flex-col justify-center space-y-4">
              <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-tighter sm:text-5xl xl:text-6xl/none text-foreground">
                  Take Control of Your Internet Experience
                </h1>
                <p className="max-w-[600px] text-muted-foreground md:text-xl">
                  ControlD provides advanced DNS filtering, proxy services, and device management to enhance your online privacy, security, and freedom.
                </p>
              </div>
              <div className="flex flex-col gap-2 min-[400px]:flex-row">
                <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
                  <Link href="/signup">
                    Get Started Free
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="#features">
                    Learn More
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="w-full py-12 md:py-24 lg:py-32 bg-background">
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
            <div className="grid gap-1 text-center">
               <ShieldCheck className="h-10 w-10 mx-auto text-accent" />
              <h3 className="text-lg font-bold text-foreground">Enhanced Privacy</h3>
              <p className="text-sm text-muted-foreground">
                Block trackers, ads, and malicious domains. Keep your browsing habits private with secure DNS.
              </p>
            </div>
             <Zap className="h-10 w-10 mx-auto text-accent" />
            <div className="grid gap-1 text-center">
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
             <MonitorSmartphone className="h-10 w-10 mx-auto text-accent" />
            <div className="grid gap-1 text-center">
              <h3 className="text-lg font-bold text-foreground">Device Control</h3>
              <p className="text-sm text-muted-foreground">
                Manage internet access and filtering rules for all your devices from a single dashboard.
              </p>
            </div>
             <CheckCircle className="h-10 w-10 mx-auto text-accent" />
            <div className="grid gap-1 text-center">
              <h3 className="text-lg font-bold text-foreground">Customizable Filters</h3>
              <p className="text-sm text-muted-foreground">
                Tailor your filtering rules to block specific content categories, services, or create custom rules.
              </p>
            </div>
             <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
               <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
             </svg>
            <div className="grid gap-1 text-center">
              <h3 className="text-lg font-bold text-foreground">Reliable Infrastructure</h3>
              <p className="text-sm text-muted-foreground">
                Built on a robust global network ensuring high uptime and consistent performance.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* DNS Info Section */}
       <section className="w-full py-12 md:py-24 lg:py-32 bg-secondary">
         <div className="container grid items-center justify-center gap-4 px-4 text-center md:px-6">
           <div className="space-y-3">
             <h2 className="text-3xl font-bold tracking-tighter md:text-4xl/tight text-foreground">
               Ready to Improve Your DNS?
             </h2>
             <p className="mx-auto max-w-[600px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
               Use our free, secure DNS servers for a basic privacy boost. Sign up for advanced features.
             </p>
             <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-4">
                <Card className="bg-background shadow-md">
                    <CardHeader>
                        <CardTitle className="text-lg">Primary DNS</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-2xl font-mono font-semibold text-accent">76.76.2.113</p>
                    </CardContent>
                </Card>
                 <Card className="bg-background shadow-md">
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

      {/* Call to Action Section */}
      <section className="w-full py-12 md:py-24 lg:py-32 border-t">
        <div className="container grid items-center justify-center gap-4 px-4 text-center md:px-6">
          <div className="space-y-3">
            <h2 className="text-3xl font-bold tracking-tighter md:text-4xl/tight text-foreground">
              Experience the Difference Today
            </h2>
            <p className="mx-auto max-w-[600px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
              Sign up now and take the first step towards a better internet experience with ControlD.
            </p>
          </div>
          <div className="mx-auto w-full max-w-sm space-y-2">
             <Button asChild size="lg" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">
               <Link href="/signup">
                 Sign Up for Free
                 <ArrowRight className="ml-2 h-5 w-5" />
               </Link>
             </Button>
            <p className="text-xs text-muted-foreground">
              Start with a free plan. Upgrade anytime for more features.
              <Link href="/pricing" className="underline underline-offset-2 ml-1"> {/* Assuming a pricing page might exist */}
                View Plans
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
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
