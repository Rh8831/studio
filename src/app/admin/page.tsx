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
import { ShieldAlert, CheckCircle, Loader2, Copy, PlusCircle, RefreshCw, PowerOff, Power } from 'lucide-react'; // Added Power
// Remove Firebase imports
// import { collection, query, getDocs, doc, updateDoc, orderBy, where, Timestamp, addDoc, serverTimestamp, getDoc } from 'firebase/firestore';
// import { db } from '@/lib/firebase';
import { formatDistanceToNow, format, isBefore, parseISO } from 'date-fns'; // Added parseISO
import {
    getAccessCodesAction, // New action to get codes from file
    generateAccessCodeAction,
    deactivateAccessCodeAction,
    reactivateAccessCodeAction // Added reactivate action
} from '@/app/actions';

// Data structure matching the file storage
interface AccessCode {
    id: string;
    code: string;
    createdAt: string; // ISO String
    expiresAt: string; // ISO String
    isActive: boolean;
    validityMonths: number;
    authorizedIp: string | null;
    lastAuthorizedAt: string | null; // ISO String
    notes?: string;
}

// Form schema remains the same
const generateCodeSchema = z.object({
  validityMonths: z.coerce.number().min(1, { message: 'Validity must be at least 1 month.' }),
  notes: z.string().optional(),
});

export default function AdminPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isAdmin, setIsAdmin] = useState(false); // Placeholder
  const [loadingAdminCheck, setLoadingAdminCheck] = useState(true);
  const [accessCodes, setAccessCodes] = useState<AccessCode[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  // Removed firebaseAvailable state

  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({
    resolver: zodResolver(generateCodeSchema),
    defaultValues: {
      validityMonths: 1,
      notes: '',
    },
  });

  // --- Fetching Data (from file via action) ---
  const fetchData = async () => {
    setLoadingData(true);
    try {
        // Use the new action to get codes from the file
        const result = await getAccessCodesAction();
        if (result.success) {
            setAccessCodes(result.codes);
        } else {
            console.error("Error fetching admin data:", result.message);
            toast({ title: 'Error', description: result.message || 'Failed to load admin data.', variant: 'destructive' });
            setAccessCodes([]); // Clear codes on error
        }

    } catch (error) { // Catch unexpected errors from the action itself
      console.error("Error calling getAccessCodesAction:", error);
      toast({ title: 'Error', description: 'An unexpected error occurred while fetching data.', variant: 'destructive' });
       setAccessCodes([]); // Clear codes on error
    } finally {
      setLoadingData(false);
    }
  };

  // --- Admin Check & Initial Data Load ---
  useEffect(() => {
    const verifyAdmin = async () => {
      // --- TODO: Replace with actual admin verification logic ---
      // This could involve checking a cookie, session, or another mechanism
      const isAdminUser = true; // Assume admin for now
      // --- End Placeholder ---

      setIsAdmin(isAdminUser);

      if (isAdminUser) {
        await fetchData(); // Fetch data if admin
      } else {
        toast({ title: 'Access Denied', description: 'You do not have permission.', variant: 'destructive' });
        router.push('/'); // Redirect non-admins
      }
      setLoadingAdminCheck(false);
    };

    verifyAdmin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]); // Only depends on router


  // --- Handlers (remain largely the same, actions handle storage) ---

    const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
        setGeneratedCode(null);
        generateCodeForm.clearErrors();
        setProcessingId('generate');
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

    const handleReactivateCode = async (codeId: string) => {
        setProcessingId(codeId);
        const result = await reactivateAccessCodeAction(codeId);
        if (result.success) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            await fetchData(); // Refresh list
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }
        setProcessingId(null);
     };


     const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text)
          .then(() => toast({ title: 'Copied!', description: `${text} copied to clipboard.`, variant: 'default' }))
          .catch(err => toast({ title: 'Error', description: 'Failed to copy.', variant: 'destructive' }));
      };

   // Adjusted formatting functions to handle ISO strings
   const formatTimestamp = (isoString: string | null): string => {
       if (!isoString) return '-';
       try {
           const date = parseISO(isoString); // Use parseISO
           return format(date, 'PPpp'); // e.g., Jun 20, 2024, 2:30:00 PM
       } catch {
           return 'Invalid Date';
       }
   };

   const formatRelativeTimestamp = (isoString: string | null): string => {
        if (!isoString) return '-';
        try {
             const date = parseISO(isoString); // Use parseISO
            return formatDistanceToNow(date, { addSuffix: true });
        } catch {
            return 'Invalid Date';
        }
   };

  // --- Render Logic ---

  if (loadingAdminCheck) {
    return (
        <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4">
             <Loader2 className="h-16 w-16 animate-spin text-accent" />
         </main>
    );
  }

  if (!isAdmin) {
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
             <Button variant="outline" size="sm" onClick={fetchData} disabled={loadingData}>
                <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
                <span className="ml-2 hidden sm:inline">Refresh Data</span>
             </Button>
       </div>

        {/* Removed Firebase availability check card */}

        <Tabs defaultValue="codes" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="codes">Access Codes</TabsTrigger>
                <TabsTrigger value="generate">Generate Code</TabsTrigger>
            </TabsList>

            {/* Access Codes Tab */}
            <TabsContent value="codes">
                 <Card className="w-full shadow-lg rounded-xl border border-border">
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
                                     <TableHead>Notes</TableHead>
                                     <TableHead>Created</TableHead>
                                      <TableHead className="text-right">Actions</TableHead>
                                 </TableRow>
                             </TableHeader>
                             <TableBody>
                                 {accessCodes.map((code) => {
                                     // Check expiry using parsed date
                                     const expiresAtDate = parseISO(code.expiresAt);
                                     const isExpired = isBefore(expiresAtDate, new Date());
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
                                                        disabled={!!processingId}
                                                        className="text-red-600 hover:text-red-700 hover:bg-red-100/50"
                                                        title="Deactivate Code"
                                                     >
                                                         <PowerOff className="h-4 w-4" />
                                                         <span className="sr-only">Deactivate</span>
                                                     </Button>
                                                )}
                                                 {(!code.isActive || isExpired) && !isExpired && ( // Show activate only if inactive but not expired
                                                     <Button
                                                         variant="ghost"
                                                         size="sm"
                                                         onClick={() => handleReactivateCode(code.id)}
                                                         disabled={!!processingId}
                                                         className="text-green-600 hover:text-green-700 hover:bg-green-100/50"
                                                         title="Reactivate Code"
                                                     >
                                                         <Power className="h-4 w-4" />
                                                         <span className="sr-only">Reactivate</span>
                                                     </Button>
                                                 )}
                                                 {isExpired && (
                                                    <span className="text-xs text-muted-foreground italic pr-2">Expired</span>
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
                <Card className="w-full max-w-md mx-auto shadow-lg rounded-xl border border-border">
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
                                            disabled={generateCodeForm.formState.isSubmitting || !!processingId}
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
                                            disabled={generateCodeForm.formState.isSubmitting || !!processingId}
                                        />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                 <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={generateCodeForm.formState.isSubmitting || !!processingId}>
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
                            </div>
                         )}
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
     </main>
  );
}
