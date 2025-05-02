import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 sm:p-8 lg:p-12">
      <Card className="w-full max-w-3xl">
        <CardHeader>
          <CardTitle className="text-2xl font-bold text-center">Privacy Policy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>
            Your privacy is important to us. It is ControlD Manager's policy to respect your privacy regarding any information we may collect from you across our website.
          </p>
          <h3 className="font-semibold text-foreground pt-4">Information We Collect</h3>
          {/* Removed Payment Submissions section */}
           <p>
             <strong>Access Codes & IP Addresses:</strong> When you use an access code to authorize your IP, we store the code itself, its status (active/inactive), expiry date, validity period, associated administrative notes (if any), the IP address last authorized using that code, and the timestamp of the last authorization in our Firestore database. This information is necessary for the service to function correctly (validating codes, checking expiry, authorizing the IP via the ControlD API). We do not log your IP address beyond the currently authorized one linked to an active code.
           </p>
           <p>
             <strong>IP Address Detection:</strong> The homepage attempts to detect your current public IP address using a third-party service (e.g., `api.ipify.org`) to pre-fill the authorization field. This detected IP is used only for the immediate authorization process when you submit the form and is then stored alongside the access code record as the `authorizedIp`. We do not store a history of detected IPs separately.
           </p>
          <p>
            <strong>Usage Data:</strong> We may collect minimal, anonymized usage data (e.g., page visits, successful/failed authorizations) for analytical purposes to monitor service health and improve the user experience. We do not track your browsing activity through the DNS service itself; that is handled by ControlD according to their privacy policy.
          </p>
           <h3 className="font-semibold text-foreground pt-4">How We Use Information</h3>
           <p>
             We use the information we collect solely to:
             <ul className="list-disc list-inside pl-4 mt-2">
                 {/* Removed payment verification */}
                 <li>Validate access codes provided by users.</li>
                 <li>Check the status (active/inactive) and expiry date of access codes.</li>
                 <li>Authorize the user's detected IP address with the ControlD API using our configured credentials.</li>
                 <li>Store the authorized IP address and last authorization time against the access code record.</li>
                 <li>Operate, maintain, and troubleshoot the authorization service.</li>
                 <li>Allow administrators to generate, view, and manage access codes.</li>
                 <li>Monitor anonymized usage patterns to improve the service.</li>
             </ul>
           </p>
          <h3 className="font-semibold text-foreground pt-4">Data Storage and Security</h3>
          <p>
            We use Google Cloud Firestore to store access code data. We implement reasonable security measures (including Firestore security rules) to protect your information, but no method of transmission or storage is 100% secure. Your interactions with the ControlD service itself are subject to ControlD's own security practices. Administrator access to the management dashboard should be properly secured.
          </p>
           <h3 className="font-semibold text-foreground pt-4">Third-Party Services</h3>
           <p>
             This service interacts with the ControlD API (<a href="https://controld.com" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">controld.com</a>). Your use of the ControlD service is subject to their terms and privacy policy. We also use Firebase/Google Cloud services for data storage and potentially IP detection (<a href="https://www.ipify.org" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">api.ipify.org</a> or similar).
           </p>
          <h3 className="font-semibold text-foreground pt-4">Your Rights</h3>
          <p>
            As we do not require user accounts, your primary identifier within our system is the access code you use. If you have concerns about the data associated with your access code (e.g., the currently authorized IP), please contact the administrator or the entity from whom you obtained the code. We do not directly collect personal information like names or emails unless provided voluntarily in the 'notes' field by an administrator during code generation.
          </p>
           <h3 className="font-semibold text-foreground pt-4">Changes to This Policy</h3>
           <p>
             We may update this privacy policy from time to time. We will notify you of any changes by posting the new privacy policy on this page.
           </p>
          <p className="pt-4 text-sm">
             Last updated: {new Date().toLocaleDateString()}
           </p>
        </CardContent>
      </Card>
    </main>
  );
}
