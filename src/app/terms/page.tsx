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
            ControlD Manager provides a simplified interface to interact with the ControlD API for IP authorization using pre-generated access codes. This service facilitates access to ControlD's DNS filtering and proxy features.
          </p>
          <h3 className="font-semibold text-foreground pt-4">Access Codes</h3>
          <p>
            Access codes are obtained through authorized third-party sellers or provided by the service administrator. Each code is valid for a predetermined period (e.g., number of months) starting from its generation or activation date, as indicated in the associated record. Codes grant the ability to authorize a single IP address at a time with the associated ControlD device configuration. Sharing or reselling codes is strictly prohibited unless explicitly permitted by the administrator. Codes may become inactive if they expire or are manually deactivated by an administrator.
          </p>
          <h3 className="font-semibold text-foreground pt-4">IP Authorization</h3>
          <p>
            Using a valid, active access code authorizes the user's current public IP address with the ControlD service linked to our configuration. Authorizing a new IP address implicitly replaces any previously authorized IP address associated with that specific ControlD device configuration used by this service. It is the user's responsibility to ensure they are authorizing the correct IP address. The service attempts to detect the user's IP, but accuracy is not guaranteed.
          </p>
           <h3 className="font-semibold text-foreground pt-4">Disclaimer</h3>
           <p>
             The service is provided "as is" without any warranties, express or implied. We are not responsible for the availability, functionality, security, or privacy practices of the underlying ControlD service (<a href="https://controld.com" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">controld.com</a>). We do not guarantee uninterrupted access to this authorization portal or the ControlD service itself. Use both services at your own risk. We are not liable for any issues arising from incorrect IP detection or authorization.
           </p>
           <h3 className="font-semibold text-foreground pt-4">Limitation of Liability</h3>
           <p>
             In no event shall ControlD Manager, its operators, or affiliates be held liable for any direct, indirect, incidental, special, or consequential damages arising out of or in any way connected with your use of this website or the associated ControlD service, whether based on contract, tort, strict liability, or otherwise.
           </p>
          <h3 className="font-semibold text-foreground pt-4">Governing Law</h3>
          <p>
            These terms will be governed by and interpreted in accordance with the laws of [Specify Your Jurisdiction - e.g., the State of California], and you submit to the non-exclusive jurisdiction of the state and federal courts located in [Specify Your Jurisdiction - e.g., California] for the resolution of any disputes.
          </p>
           <p className="pt-4 text-sm">
             Last updated: {new Date().toLocaleDateString()}
           </p>
        </CardContent>
      </Card>
    </main>
  );
}
