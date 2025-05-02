import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TermsPage() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 sm:p-8 lg:p-12">
      <Card className="w-full max-w-3xl">
        <CardHeader>
          <CardTitle className="text-2xl font-bold text-center">Terms of Service</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>
            Welcome to ControlD Manager! These terms and conditions outline the rules and regulations for the use of our website and services.
          </p>
          <p>
            By accessing this website we assume you accept these terms and conditions. Do not continue to use ControlD Manager if you do not agree to take all of the terms and conditions stated on this page.
          </p>
          <h3 className="font-semibold text-foreground pt-4">Service Description</h3>
          <p>
            ControlD Manager provides a simplified interface to interact with the ControlD API for managing DNS settings and IP authorization based on access codes obtained through offline payment verification.
          </p>
          <h3 className="font-semibold text-foreground pt-4">Access Codes</h3>
          <p>
            Access codes are provided after manual verification of payment. Codes are valid for a specified period and grant the ability to authorize a single IP address with the associated ControlD device. Sharing or reselling codes is prohibited.
          </p>
          <h3 className="font-semibold text-foreground pt-4">IP Authorization</h3>
          <p>
            Authorizing a new IP address using a valid code will typically overwrite the previously authorized IP for that specific ControlD device configuration linked to your service setup.
          </p>
           <h3 className="font-semibold text-foreground pt-4">Disclaimer</h3>
           <p>
             The service is provided "as is" without any warranties. We are not responsible for the availability or functionality of the underlying ControlD service. We do not guarantee uninterrupted access. Use at your own risk.
           </p>
           <h3 className="font-semibold text-foreground pt-4">Limitation of Liability</h3>
           <p>
             In no event shall ControlD Manager, nor any of its officers, directors and employees, be held liable for anything arising out of or in any way connected with your use of this website.
           </p>
          <h3 className="font-semibold text-foreground pt-4">Governing Law</h3>
          <p>
            These terms will be governed by and interpreted in accordance with the laws of [Your Jurisdiction], and you submit to the non-exclusive jurisdiction of the state and federal courts located in [Your Jurisdiction] for the resolution of any disputes.
          </p>
           <p className="pt-4 text-sm">
             Last updated: {new Date().toLocaleDateString()}
           </p>
        </CardContent>
      </Card>
    </main>
  );
}
