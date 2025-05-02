'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { ShieldAlert, CheckCircle, ExternalLink, Download, KeyRound, Link as LinkIcon, Loader2, Copy, PlusCircle, RefreshCw } from 'lucide-react';
import { collection, query, getDocs, doc, updateDoc, orderBy, where, Timestamp, addDoc, serverTimestamp, getDoc } from 'firebase/firestore'; // Added getDoc
import { db } from '@/lib/firebase';
import { formatDistanceToNow, format } from 'date-fns';
import { isBefore } from 'date-fns'; // Added isBefore
import { activateAccessCodeAction, generateAccessCodeAction, linkPaymentToCodeAction } from '@/app/actions';

// Data structures
interface PaymentSubmission {
  id: string;
  receiptUrl: string;
  transactionId?: string;
  notes?: string;
  submittedAt: Timestamp;
  status: 'pending' | 'approved' | 'rejected';
  linkedCode?: string; // Added field to show linked code
}

interface AccessCode {
    id: string;
    code: string;
    createdAt: Timestamp;
    expiresAt: Timestamp;
    isActive: boolean;
    validityMonths: number;
    authorizedIp: string | null;
    lastAuthorizedAt: Timestamp | null;
    paymentSubmissionId: string | null;
    notes?: string;
}

// Form schema for generating access code
const generateCodeSchema = z.object({
  validityMonths: z.coerce.number().min(1, { message: 'Validity must be at least 1 month.' }),
  notes: z.string().optional(),
});

export default function AdminPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isAdmin, setIsAdmin] = useState(false); // State to track admin status (placeholder)
  const [loadingAdminCheck, setLoadingAdminCheck] = useState(true);
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [accessCodes, setAccessCodes] = useState<AccessCode[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null); // For payment/code actions
  const [generatedCode, setGeneratedCode] = useState<string | null>(null); // To display newly generated code
  const [firebaseAvailable, setFirebaseAvailable] = useState(false); // Check if Firebase is ready

  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({
    resolver: zodResolver(generateCodeSchema),
    defaultValues: {
      validityMonths: 1,
      notes: '',
    },
  });

  // --- Check Firebase availability ---
  useEffect(() => {
      if (db) {
          setFirebaseAvailable(true);
      } else {
          toast({
              title: 'Database Unavailable',
              description: 'Firebase Firestore is not configured. Admin panel functionality is limited.',
              variant: 'destructive',
              duration: 10000,
          });
      }
  }, [toast]);

  // --- Fetching Data ---
  const fetchData = async () => {
     if (!firebaseAvailable || !db) { // Check again before fetching
        toast({ title: 'Error', description: 'Database not available.', variant: 'destructive' });
        setLoadingData(false);
        return;
      }
    setLoadingData(true);
    try {
        // Fetch payment submissions
        const subQuery = query(collection(db, 'paymentSubmissions'), orderBy('submittedAt', 'desc'));
        const subSnapshot = await getDocs(subQuery);
        const fetchedSubmissions = subSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
        })) as PaymentSubmission[];

        // Fetch access codes
        const codeQuery = query(collection(db, 'accessCodes'), orderBy('createdAt', 'desc'));
        const codeSnapshot = await getDocs(codeQuery);
        const fetchedCodes = codeSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
        })) as AccessCode[];

        // Add linkedCode to submissions for easier display
        const submissionsWithLinks = fetchedSubmissions.map(sub => {
            const linkedCode = fetchedCodes.find(code => code.paymentSubmissionId === sub.id);
            return { ...sub, linkedCode: linkedCode?.code };
        });

        setSubmissions(submissionsWithLinks);
        setAccessCodes(fetchedCodes);

    } catch (error) {
      console.error("Error fetching admin data:", error);
      toast({ title: 'Error', description: 'Failed to load admin data.', variant: 'destructive' });
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    // --- Simulate Admin Check ---
    const verifyAdmin = async () => {
      const isAdminUser = true; // Assume admin for UI demo for now
      setIsAdmin(isAdminUser);

      if (isAdminUser && firebaseAvailable) { // Only fetch if admin AND Firebase is ready
        await fetchData();
      } else if (!isAdminUser) {
        toast({ title: 'Access Denied', description: 'You do not have permission.', variant: 'destructive' });
        router.push('/'); // Redirect to home page
      }
      // If !firebaseAvailable, the error toast is already shown
      setLoadingAdminCheck(false);
    };

    verifyAdmin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, firebaseAvailable]); // Re-run if firebaseAvailable changes


  // --- Handlers ---

  const handleApprovePayment = async (submission: PaymentSubmission) => {
     if (!firebaseAvailable || !db) { // Check Firebase before action
        toast({ title: 'Error', description: 'Database not available.', variant: 'destructive' });
        return;
    }
    setProcessingId(submission.id);
    console.log(`Approving submission ${submission.id}`);

    try {
        let codeToActivate: AccessCode | null = null;
        let codeIdToLink: string | null = null;

        // Check if submission is already processed
        if (submission.status !== 'pending') {
            toast({ title: 'Info', description: 'Submission already processed.', variant: 'default' });
            setProcessingId(null);
            return;
        }

        // Check if there's an existing *inactive* linked code
        const existingLinkedCode = accessCodes.find(c => c.paymentSubmissionId === submission.id && !c.isActive);

        if (existingLinkedCode) {
            codeToActivate = existingLinkedCode;
            codeIdToLink = existingLinkedCode.id;
            console.log(`Found existing inactive code to activate: ${codeIdToLink}`);
        } else {
             // Check if already linked to an *active* code (shouldn't happen if status is pending, but good check)
             const activeLinkedCode = accessCodes.find(c => c.paymentSubmissionId === submission.id && c.isActive);
             if (activeLinkedCode) {
                 toast({ title: 'Info', description: `Submission already linked to active code: ${activeLinkedCode.code}.`, variant: 'default' });
                 setProcessingId(null);
                 return;
             }

            // If no suitable existing code, generate a new one (default 1 month validity, adjust as needed)
            console.log('No inactive linked code found, generating a new one...');
            const generationResult = await generateAccessCodeAction(1, `Generated for payment ${submission.id}`); // Default 1 month
            if (!generationResult.success || !generationResult.accessCode) {
                throw new Error(generationResult.message || 'Failed to generate new access code.');
            }
            codeIdToLink = generationResult.accessCode;
            console.log(`Generated new code: ${codeIdToLink}`);
             // Need to fetch the newly generated code details for activation
             const newCodeDoc = await getDoc(doc(db, 'accessCodes', codeIdToLink));
             if (!newCodeDoc.exists()) throw new Error('Newly generated code not found immediately.');
             codeToActivate = { id: newCodeDoc.id, ...newCodeDoc.data() } as AccessCode;
        }

        // Activate the code
        if (codeToActivate) {
            const activationResult = await activateAccessCodeAction(codeToActivate.id, submission.id);
            if (!activationResult.success) {
                throw new Error(activationResult.message || 'Failed to activate code.');
            }
        } else {
             throw new Error('Could not determine code to activate.');
        }

        // Update submission status and link code ID
        const subDocRef = doc(db, 'paymentSubmissions', submission.id);
        await updateDoc(subDocRef, {
            status: 'approved',
            linkedCode: codeIdToLink, // Store the code string itself for easy display
        });

        toast({ title: 'Success', description: `Payment approved. Code ${codeIdToLink} activated.`, variant: 'default' });
        await fetchData(); // Refresh data

    } catch (error: any) {
        console.error("Error approving payment:", error);
        toast({ title: 'Error Approving Payment', description: error.message || 'An unexpected error occurred.', variant: 'destructive' });
    } finally {
        setProcessingId(null);
    }
  };

  const handleRejectPayment = async (submissionId: string) => {
    if (!firebaseAvailable || !db) { // Check Firebase before action
        toast({ title: 'Error', description: 'Database not available.', variant: 'destructive' });
        return;
    }
    setProcessingId(submissionId);
    console.log(`Rejecting submission ${submissionId}`);

    try {
        const subDocRef = doc(db, 'paymentSubmissions', submissionId);
        const subDoc = await getDoc(subDocRef);
        if (!subDoc.exists() || subDoc.data()?.status !== 'pending') {
             toast({ title: 'Info', description: 'Submission not found or already processed.', variant: 'default' });
             setProcessingId(null);
             return;
        }

        await updateDoc(subDocRef, { status: 'rejected' });

        // Optionally: If a code was linked but inactive, delete or mark it? For now, just reject payment.

        toast({ title: 'Success', description: 'Payment submission rejected.', variant: 'default' });
        await fetchData(); // Refresh data

    } catch (error: any) {
      console.error("Error rejecting payment:", error);
      toast({ title: 'Error Rejecting Payment', description: error.message || 'An unexpected error occurred.', variant: 'destructive' });
    } finally {
      setProcessingId(null);
    }
  };

    const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
         if (!firebaseAvailable) { // Check Firebase before action
            toast({ title: 'Error', description: 'Database not available.', variant: 'destructive' });
            return;
        }
        setGeneratedCode(null); // Clear previous
        generateCodeForm.clearErrors(); // Clear previous errors
        const result = await generateAccessCodeAction(values.validityMonths, values.notes);
        if (result.success && result.accessCode) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            setGeneratedCode(result.accessCode);
            generateCodeForm.reset();
            await fetchData(); // Refresh code list
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }
    };

     const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text)
          .then(() => toast({ title: 'Copied!', description: `${text} copied to clipboard.`, variant: 'default' }))
          .catch(err => toast({ title: 'Error', description: 'Failed to copy.', variant: 'destructive' }));
      };

   const formatTimestamp = (timestamp: Timestamp | null): string => {
       if (!timestamp) return '-';
       try {
           return format(timestamp.toDate(), 'PPpp'); // e.g., Jun 20, 2024, 2:30:00 PM
       } catch {
           return 'Invalid Date';
       }
   };

   const formatRelativeTimestamp = (timestamp: Timestamp | null): string => {
        if (!timestamp) return '-';
        try {
            return formatDistanceToNow(timestamp.toDate(), { addSuffix: true });
        } catch {
            return 'Invalid Date';
        }
   };

  // Show loading or unauthorized message
  if (loadingAdminCheck) {
    return (
        <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4">
             <Loader2 className="h-16 w-16 animate-spin text-accent" />
         </main>
    );
  }

  if (!isAdmin) {
    // This case should ideally be handled by the redirect, but as a fallback:
    return (
        <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4">
             <Card className="w-full max-w-md text-center border-destructive">
                 <CardHeader>
                     <ShieldAlert className="h-12 w-12 mx-auto text-destructive" />
                     <CardTitle>Access Denied</CardTitle>
                 </CardHeader>
                 <CardContent>
                     <p>You do not have permission to view this page.</p>
                     <Button asChild variant="destructive" className="mt-4">
                         <a href="/">Go to Home</a>
                     </Button>
                 </CardContent>
             </Card>
         </main>
    );
  }

  // Render Admin dashboard content
  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-start p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary/50">
       <div className="flex justify-between items-center w-full mb-6">
            <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
             <Button variant="outline" size="sm" onClick={fetchData} disabled={loadingData || !firebaseAvailable}>
                <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
                <span className="ml-2 hidden sm:inline">Refresh Data</span>
             </Button>
       </div>

        {!firebaseAvailable && (
             <Card className="w-full mb-6 border-destructive">
                 <CardHeader>
                     <CardTitle className="text-destructive">Database Unavailable</CardTitle>
                 </CardHeader>
                 <CardContent>
                     <p>Firebase Firestore is not configured or failed to initialize. Please check your environment variables and console for errors. Admin functionality is limited.</p>
                 </CardContent>
             </Card>
         )}

        <Tabs defaultValue="payments" className="w-full">
            <TabsList className="grid w-full grid-cols-3 mb-6">
                <TabsTrigger value="payments" disabled={!firebaseAvailable}>Payments</TabsTrigger>
                <TabsTrigger value="codes" disabled={!firebaseAvailable}>Access Codes</TabsTrigger>
                <TabsTrigger value="generate" disabled={!firebaseAvailable}>Generate Code</TabsTrigger>
            </TabsList>

            {/* Payment Submissions Tab */}
            <TabsContent value="payments">
                <Card className={`w-full shadow-lg rounded-xl border border-border ${!firebaseAvailable ? 'opacity-50 pointer-events-none' : ''}`}>
                    <CardHeader>
                    <CardTitle>Payment Submissions</CardTitle>
                    <CardDescription>Review and manage user payment receipts.</CardDescription>
                    </CardHeader>
                    <CardContent>
                    {loadingData ? (
                         <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
                    ) : submissions.length === 0 ? (
                        <p className="text-center text-muted-foreground py-8">No payment submissions found.</p>
                    ) : (
                        <Table>
                        <TableHeader>
                            <TableRow>
                            <TableHead>Submitted</TableHead>
                            <TableHead>Receipt</TableHead>
                            <TableHead>Transaction ID</TableHead>
                            <TableHead>Notes</TableHead>
                            <TableHead>Status</TableHead>
                             <TableHead>Linked Code</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {submissions.map((sub) => (
                            <TableRow key={sub.id} className={processingId === sub.id ? 'opacity-50' : ''}>
                                <TableCell title={formatTimestamp(sub.submittedAt)}>
                                    {formatRelativeTimestamp(sub.submittedAt)}
                                </TableCell>
                                <TableCell>
                                    <Button variant="outline" size="icon" asChild disabled={!firebaseAvailable}>
                                        <a href={sub.receiptUrl} target="_blank" rel="noopener noreferrer" title={`View Receipt ${sub.id}`}>
                                            <Download className="h-4 w-4" />
                                        </a>
                                    </Button>
                                </TableCell>
                                <TableCell>{sub.transactionId || '-'}</TableCell>
                                <TableCell className="max-w-[150px] truncate" title={sub.notes}>{sub.notes || '-'}</TableCell>
                                <TableCell>
                                    <Badge variant={sub.status === 'approved' ? 'default' : sub.status === 'rejected' ? 'destructive' : 'secondary'}>
                                        {sub.status}
                                    </Badge>
                                </TableCell>
                                 <TableCell>
                                     {sub.linkedCode ? (
                                        <Badge variant="outline" className="cursor-pointer" onClick={() => copyToClipboard(sub.linkedCode!)}>
                                            {sub.linkedCode} <Copy className="ml-1 h-3 w-3"/>
                                         </Badge>
                                     ) : '-'}
                                 </TableCell>
                                <TableCell className="text-right space-x-2 whitespace-nowrap">
                                {sub.status === 'pending' && (
                                    <>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleApprovePayment(sub)}
                                        disabled={!!processingId || !firebaseAvailable}
                                        className="text-green-600 hover:text-green-700 hover:bg-green-100/50"
                                        >
                                        Approve
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleRejectPayment(sub.id)}
                                        disabled={!!processingId || !firebaseAvailable}
                                        className="text-red-600 hover:text-red-700 hover:bg-red-100/50"
                                    >
                                        Reject
                                    </Button>
                                    </>
                                )}
                                {sub.status !== 'pending' && (
                                    <span className="text-xs text-muted-foreground italic">Processed</span>
                                )}
                                </TableCell>
                            </TableRow>
                            ))}
                        </TableBody>
                        </Table>
                    )}
                    </CardContent>
                </Card>
            </TabsContent>

            {/* Access Codes Tab */}
            <TabsContent value="codes">
                 <Card className={`w-full shadow-lg rounded-xl border border-border ${!firebaseAvailable ? 'opacity-50 pointer-events-none' : ''}`}>
                     <CardHeader>
                         <CardTitle>Access Codes</CardTitle>
                         <CardDescription>View generated access codes and their status.</CardDescription>
                     </CardHeader>
                     <CardContent>
                          {loadingData ? (
                             <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
                         ) : accessCodes.length === 0 ? (
                             <p className="text-center text-muted-foreground py-8">No access codes found.</p>
                         ) : (
                         <Table>
                             <TableHeader>
                                 <TableRow>
                                     <TableHead>Code</TableHead>
                                     <TableHead>Status</TableHead>
                                     <TableHead>Expires</TableHead>
                                     <TableHead>Authorized IP</TableHead>
                                     <TableHead>Last Used</TableHead>
                                     <TableHead>Payment ID</TableHead>
                                     <TableHead>Notes</TableHead>
                                     <TableHead className="text-right">Created</TableHead>
                                 </TableRow>
                             </TableHeader>
                             <TableBody>
                                 {accessCodes.map((code) => (
                                     <TableRow key={code.id}>
                                         <TableCell className="font-mono">
                                            <span className="cursor-pointer flex items-center" onClick={() => copyToClipboard(code.code)}>
                                                {code.code} <Copy className="ml-1 h-3 w-3"/>
                                            </span>
                                         </TableCell>
                                         <TableCell>
                                             <Badge variant={code.isActive ? 'default' : 'secondary'}>
                                                 {code.isActive ? 'Active' : 'Inactive'}
                                             </Badge>
                                         </TableCell>
                                         <TableCell title={formatTimestamp(code.expiresAt)}>
                                            {formatRelativeTimestamp(code.expiresAt)}
                                            {code.expiresAt && isBefore(code.expiresAt.toDate(), new Date()) && <span className="text-red-500 ml-1">(Expired)</span>}
                                         </TableCell>
                                         <TableCell>{code.authorizedIp || '-'}</TableCell>
                                         <TableCell title={formatTimestamp(code.lastAuthorizedAt)}>
                                            {formatRelativeTimestamp(code.lastAuthorizedAt)}
                                         </TableCell>
                                         <TableCell className="max-w-[100px] truncate" title={code.paymentSubmissionId || undefined}>
                                            {code.paymentSubmissionId || '-'}
                                        </TableCell>
                                         <TableCell className="max-w-[150px] truncate" title={code.notes}>{code.notes || '-'}</TableCell>
                                         <TableCell className="text-right whitespace-nowrap" title={formatTimestamp(code.createdAt)}>
                                            {formatRelativeTimestamp(code.createdAt)}
                                         </TableCell>
                                     </TableRow>
                                 ))}
                             </TableBody>
                         </Table>
                          )}
                     </CardContent>
                 </Card>
             </TabsContent>

            {/* Generate Code Tab */}
            <TabsContent value="generate">
                <Card className={`w-full max-w-md mx-auto shadow-lg rounded-xl border border-border ${!firebaseAvailable ? 'opacity-50 pointer-events-none' : ''}`}>
                    <CardHeader>
                        <CardTitle>Generate New Access Code</CardTitle>
                        <CardDescription>Create a new code for a user.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Form {...generateCodeForm}>
                            <form onSubmit={generateCodeForm.handleSubmit(handleGenerateCode)} className="space-y-6">
                                <FormField
                                    control={generateCodeForm.control}
                                    name="validityMonths"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Validity (Months)</FormLabel>
                                        <FormControl>
                                        <Input
                                            type="number"
                                            min="1"
                                            {...field}
                                            className="text-foreground"
                                            disabled={generateCodeForm.formState.isSubmitting || !firebaseAvailable}
                                        />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={generateCodeForm.control}
                                    name="notes"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Notes (Optional)</FormLabel>
                                        <FormControl>
                                        <Textarea
                                            placeholder="e.g., User email, plan type"
                                            {...field}
                                            className="text-foreground placeholder:text-muted-foreground resize-none"
                                            rows={3}
                                            disabled={generateCodeForm.formState.isSubmitting || !firebaseAvailable}
                                        />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                 <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={generateCodeForm.formState.isSubmitting || !firebaseAvailable}>
                                    {generateCodeForm.formState.isSubmitting ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Generating...
                                    </>
                                    ) : (
                                    <>
                                        <PlusCircle className="mr-2 h-4 w-4" />
                                        Generate Code
                                    </>
                                    )}
                                </Button>
                            </form>
                         </Form>
                         {generatedCode && (
                            <div className="mt-6 p-4 border rounded-md bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700">
                                <p className="text-sm font-medium text-green-800 dark:text-green-200">Generated Code:</p>
                                <div className="flex items-center justify-between mt-1">
                                    <code className="text-lg font-mono font-semibold text-green-900 dark:text-green-100">{generatedCode}</code>
                                     <Button variant="ghost" size="sm" onClick={() => copyToClipboard(generatedCode)}>
                                        <Copy className="h-4 w-4" />
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground mt-2">This code is currently inactive. Activate it after confirming payment.</p>
                            </div>
                         )}
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
     </main>
  );
}
