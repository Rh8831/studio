
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TermsPage() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 sm:p-8 lg:p-12" dir="ltr">
      <Card className="w-full max-w-3xl">
        <CardHeader>
          <CardTitle className="text-2xl font-bold text-center">Terms of Service</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>
            Welcome to ControlD Manager! These terms and conditions outline the rules and regulations for the use of our website and services.
          </p>
          <p>
            By accessing this website, we assume you accept these terms and conditions. Do not continue to use ControlD Manager if you do not agree to take all of the terms and conditions stated on this page.
          </p>
          <h3 className="font-semibold text-foreground pt-4">Service Description</h3>
          <p>
            ControlD Manager provides a simplified interface to interact with the ControlD API for IP authorization using pre-generated access codes. This service facilitates access to ControlD's DNS filtering and proxy features. Users can select from admin-configured ControlD device profiles to activate their IP.
          </p>
          <h3 className="font-semibold text-foreground pt-4">Access Codes</h3>
          <p>
            Access codes are provided through authorized third-party resellers or by the service administrator. Each code is valid for a predetermined period (e.g., a number of days) from its generation or activation date, as noted in its record. Codes allow the authorization of a single IP address at a time with the ControlD device configuration (ISP profile) chosen by the user. Sharing or reselling codes is strictly prohibited unless explicitly authorized by the administrator. Codes may be deactivated upon expiry or manually by an administrator.
          </p>
          <h3 className="font-semibold text-foreground pt-4">IP Authorization and Device Selection</h3>
          <p>
            Using a valid, active access code authorizes the user's current public IP address (or manually entered IP) with the ControlD service, associated with the device configuration (ISP profile) selected by the user. Authorizing a new IP on a device implicitly replaces any previously authorized IP address associated with that specific access code, even if it was on a different device (the old IP will be de-authorized from the previous device). It is the user's responsibility to ensure the correct IP address is being authorized and the appropriate device is selected. The service attempts to detect the user's IP, but accuracy is not guaranteed. The specific DNS servers related to the chosen device will be displayed to the user upon successful authorization.
          </p>
           <h3 className="font-semibold text-foreground pt-4">Disclaimer</h3>
           <p>
             This service is provided "as is" without any warranties, express or implied. We are not responsible for the availability, performance, security, or privacy practices of the underlying ControlD service (<a href="https://controld.com" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">controld.com</a>). We do not guarantee uninterrupted access to this authorization portal or the ControlD service itself. Use both services at your own risk. We are not liable for any issues arising from incorrect IP detection or authorization.
           </p>
           <h3 className="font-semibold text-foreground pt-4">Limitation of Liability</h3>
           <p>
             In no event shall ControlD Manager, its operators, or affiliates be liable for any direct, indirect, incidental, special, or consequential damages arising out of or in any way connected with your use of this website or the associated ControlD service, whether based on contract, tort, strict liability, or otherwise.
           </p>
          <h3 className="font-semibold text-foreground pt-4">Governing Law</h3>
          <p>
            These terms will be governed by and interpreted in accordance with the laws of [Specify Your Jurisdiction - e.g., the State of California], and you submit to the non-exclusive jurisdiction of the state and federal courts located in [Specify Your Jurisdiction - e.g., California] for the resolution of any disputes.
          </p>
           <p className="pt-4 text-sm">
             Last updated: {new Date().toLocaleDateString('en-US')}
           </p>
        </CardContent>
      </Card>
    </main>
  );
}
