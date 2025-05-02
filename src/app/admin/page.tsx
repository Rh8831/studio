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
import { ShieldAlert, CheckCircle, ExternalLink, Download, KeyRound, Link as LinkIcon, Loader2, Copy, PlusCircle, RefreshCw, PowerOff, Power } from 'lucide-react'; // Added PowerOff, Power
import { collection, query, getDocs, doc, updateDoc, orderBy, where, Timestamp, addDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { formatDistanceToNow, format, isBefore } from 'date-fns';
import { deactivateAccessCodeAction, generateAccessCodeAction } from '@/app/actions'; // Adjusted actions

// Data structure for Access Codes
interface AccessCode {
    id: string;
    code: string;
    createdAt: Timestamp;
    expiresAt: Timestamp;
    isActive: boolean;
    validityMonths: number;
    authorizedIp: string | null;
    lastAuthorizedAt: Timestamp | null;
    // paymentSubmissionId: string | null; // Removed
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
  // Removed submissions state
  const [accessCodes, setAccessCodes] = useState<AccessCode[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null); // For code actions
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
        // Fetch access codes only
        const codeQuery = query(collection(db, 'accessCodes'), orderBy('createdAt', 'desc'));
        const codeSnapshot = await getDocs(codeQuery);
        const fetchedCodes = codeSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
        })) as AccessCode[];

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

  // Removed payment approval/rejection handlers

    const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
         if (!firebaseAvailable) { // Check Firebase before action
            toast({ title: 'Error', description: 'Database not available.', variant: 'destructive' });
            return;
        }
        setGeneratedCode(null); // Clear previous
        generateCodeForm.clearErrors(); // Clear previous errors
        setProcessingId('generate'); // Indicate processing
        const result = await generateAccessCodeAction(values.validityMonths, values.notes);
        if (result.success && result.accessCode) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            setGeneratedCode(result.accessCode);
            generateCodeForm.reset();
            await fetchData(); // Refresh code list
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }
         setProcessingId(null);
    };

    const handleDeactivateCode = async (codeId: string) => {
         if (!firebaseAvailable || !db) {
            toast({ title: 'Error', description: 'Database not available.', variant: 'destructive' });
            return;
        }
        setProcessingId(codeId);
        const result = await deactivateAccessCodeAction(codeId);
        if (result.success) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            await fetchData(); // Refresh list
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }
        setProcessingId(null);
    };

    // Add handler for reactivation (optional, could reuse activate action if kept)
    // const handleReactivateCode = async (codeId: string) => { ... }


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

        <Tabs defaultValue="codes" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6"> {/* Adjusted grid columns */}
                {/* <TabsTrigger value="payments" disabled={!firebaseAvailable}>Payments</TabsTrigger> */}
                <TabsTrigger value="codes" disabled={!firebaseAvailable}>Access Codes</TabsTrigger>
                <TabsTrigger value="generate" disabled={!firebaseAvailable}>Generate Code</TabsTrigger>
            </TabsList>

            {/* Payment Submissions Tab Removed */}

            {/* Access Codes Tab */}
            <TabsContent value="codes">
                 <Card className={`w-full shadow-lg rounded-xl border border-border ${!firebaseAvailable ? 'opacity-50 pointer-events-none' : ''}`}>
                     <CardHeader>
                         <CardTitle>Access Codes</CardTitle>
                         <CardDescription>View and manage generated access codes.</CardDescription>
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
                                     {/* <TableHead>Payment ID</TableHead> */}
                                     <TableHead>Notes</TableHead>
                                     <TableHead>Created</TableHead>
                                      <TableHead className="text-right">Actions</TableHead>
                                 </TableRow>
                             </TableHeader>
                             <TableBody>
                                 {accessCodes.map((code) => {
                                     const isExpired = code.expiresAt && isBefore(code.expiresAt.toDate(), new Date());
                                     const isActiveAndNotExpired = code.isActive && !isExpired;
                                     return (
                                         <TableRow key={code.id} className={processingId === code.id ? 'opacity-50' : ''}>
                                             <TableCell className="font-mono">
                                                <span className="cursor-pointer flex items-center" onClick={() => copyToClipboard(code.code)}>
                                                    {code.code} <Copy className="ml-1 h-3 w-3"/>
                                                </span>
                                             </TableCell>
                                             <TableCell>
                                                 <Badge variant={isActiveAndNotExpired ? 'default' : (isExpired ? 'destructive' : 'secondary')}>
                                                    {isActiveAndNotExpired ? 'Active' : (isExpired ? 'Expired' : 'Inactive')}
                                                 </Badge>
                                             </TableCell>
                                             <TableCell title={formatTimestamp(code.expiresAt)}>
                                                {formatRelativeTimestamp(code.expiresAt)}
                                                {isExpired && <span className="text-red-500 ml-1">(Expired)</span>}
                                             </TableCell>
                                             <TableCell>{code.authorizedIp || '-'}</TableCell>
                                             <TableCell title={formatTimestamp(code.lastAuthorizedAt)}>
                                                {formatRelativeTimestamp(code.lastAuthorizedAt)}
                                             </TableCell>
                                             {/* <TableCell className="max-w-[100px] truncate" title={code.paymentSubmissionId || undefined}>
                                                {code.paymentSubmissionId || '-'}
                                            </TableCell> */}
                                             <TableCell className="max-w-[150px] truncate" title={code.notes}>{code.notes || '-'}</TableCell>
                                             <TableCell className="text-right whitespace-nowrap" title={formatTimestamp(code.createdAt)}>
                                                {formatRelativeTimestamp(code.createdAt)}
                                             </TableCell>
                                             <TableCell className="text-right">
                                                {code.isActive && !isExpired && (
                                                     <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => handleDeactivateCode(code.id)}
                                                        disabled={!!processingId || !firebaseAvailable}
                                                        className="text-red-600 hover:text-red-700 hover:bg-red-100/50"
                                                        title="Deactivate Code"
                                                     >
                                                         <PowerOff className="h-4 w-4" />
                                                         <span className="sr-only">Deactivate</span>
                                                     </Button>
                                                )}
                                                 {(!code.isActive || isExpired) && (
                                                     <span className="text-xs text-muted-foreground italic">No actions</span>
                                                     /* Optionally add a reactivate button here
                                                     <Button
                                                         variant="ghost"
                                                         size="sm"
                                                         // onClick={() => handleReactivateCode(code.id)}
                                                         disabled={!!processingId || !firebaseAvailable}
                                                         className="text-green-600 hover:text-green-700 hover:bg-green-100/50"
                                                          title="Reactivate Code"
                                                     >
                                                         <Power className="h-4 w-4" />
                                                         <span className="sr-only">Reactivate</span>
                                                     </Button>
                                                     */
                                                 )}
                                             </TableCell>
                                         </TableRow>
                                     );
                                 })}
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
                        <CardDescription>Create a new, active code for a user.</CardDescription>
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
                                            disabled={generateCodeForm.formState.isSubmitting || !firebaseAvailable || !!processingId}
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
                                            placeholder="e.g., User reference, plan type"
                                            {...field}
                                            className="text-foreground placeholder:text-muted-foreground resize-none"
                                            rows={3}
                                            disabled={generateCodeForm.formState.isSubmitting || !firebaseAvailable || !!processingId}
                                        />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                 <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={generateCodeForm.formState.isSubmitting || !firebaseAvailable || !!processingId}>
                                    {generateCodeForm.formState.isSubmitting || processingId === 'generate' ? (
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
                                <p className="text-sm font-medium text-green-800 dark:text-green-200">Generated Active Code:</p>
                                <div className="flex items-center justify-between mt-1">
                                    <code className="text-lg font-mono font-semibold text-green-900 dark:text-green-100">{generatedCode}</code>
                                     <Button variant="ghost" size="sm" onClick={() => copyToClipboard(generatedCode)}>
                                        <Copy className="h-4 w-4" />
                                    </Button>
                                </div>
                                {/* <p className="text-xs text-muted-foreground mt-2">This code is active and ready to be used.</p> */}
                            </div>
                         )}
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
     </main>
  );
}
