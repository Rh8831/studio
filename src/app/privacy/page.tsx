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
          <p>
            <strong>Payment Submissions:</strong> When you submit payment proof, we collect the uploaded file (receipt), optional transaction ID, and optional notes (which might include your email if you provide it). This information is stored securely and used solely for manual payment verification and code issuance. Uploaded files are stored in Firebase Storage.
          </p>
           <p>
             <strong>Access Codes & IP Addresses:</strong> We store generated access codes, their validity status, expiry dates, and the IP address last authorized using that code in our Firestore database. This is necessary for the service to function. We do not log IP addresses beyond the currently authorized one associated with an active code.
           </p>
          <p>
            <strong>Usage Data:</strong> We may collect minimal, anonymized usage data (e.g., page visits) for analytical purposes to improve the service. We do not track your browsing activity through the DNS service itself; that is handled by ControlD according to their privacy policy.
          </p>
           <h3 className="font-semibold text-foreground pt-4">How We Use Information</h3>
           <p>
             We use the information we collect to:
             <ul className="list-disc list-inside pl-4 mt-2">
                 <li>Verify payments and issue access codes.</li>
                 <li>Validate access codes and authorize IP addresses with the ControlD API.</li>
                 <li>Operate and maintain the service.</li>
                 <li>Monitor and analyze usage to improve the service.</li>
             </ul>
           </p>
          <h3 className="font-semibold text-foreground pt-4">Data Storage and Security</h3>
          <p>
            We use Firebase (Firestore and Storage) to store data. We implement reasonable security measures to protect your information, but no method of transmission or storage is 100% secure. Your interactions with the ControlD service itself are subject to ControlD's own security practices.
          </p>
           <h3 className="font-semibold text-foreground pt-4">Third-Party Services</h3>
           <p>
             This service interacts with the ControlD API (<a href="https://controld.com" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">controld.com</a>). Your use of the ControlD service is subject to their terms and privacy policy. We also use Firebase services provided by Google.
           </p>
          <h3 className="font-semibold text-foreground pt-4">Your Rights</h3>
          <p>
            As we do not maintain user accounts in the traditional sense, data management rights are primarily tied to your access code. If you have concerns about your data, please contact us.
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
