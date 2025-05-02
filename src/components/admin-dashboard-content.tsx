'use client';

import { useEffect, useState } from 'react';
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
  FormDescription, // Ensure FormDescription is imported
} from '@/components/ui/form';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogClose,
} from "@/components/ui/dialog";
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { CheckCircle, Loader2, Copy, PlusCircle, RefreshCw, PowerOff, Power, Pencil, Trash2, X } from 'lucide-react';
import { formatDistanceToNow, format, isBefore, parseISO, isValid as isValidDate } from 'date-fns';
import {
    getAccessCodesAction,
    generateAccessCodeAction,
    deactivateAccessCodeAction,
    reactivateAccessCodeAction,
    updateAccessCodeAction, // New action
    removeAuthorizedIpAction // New action
} from '@/app/actions';

// Match the updated AccessCodeData structure in actions.ts
interface AccessCode {
    id: string;
    code: string;
    createdAt: string; // ISO String
    expiresAt: string; // ISO String
    isActive: boolean;
    validityMonths: number;
    maxAuthorizedIps: number; // New
    authorizedIps: string[]; // New
    lastAuthorizedAt: string | null; // ISO String
    notes?: string;
}

// Schema for generating codes (includes max IPs)
const generateCodeSchema = z.object({
  validityMonths: z.coerce.number().min(1, { message: 'Validity must be at least 1 month.' }),
  maxAuthorizedIps: z.coerce.number().min(1, { message: 'Max IPs must be at least 1.' }),
  notes: z.string().optional(),
});

// Schema for editing codes
const editCodeSchema = z.object({
  expiresAt: z.string().refine(val => {
      try {
          // Allow empty string or valid ISO date
          if (val === '') return true;
          const date = parseISO(val);
          // Check if parsing resulted in a valid date object and if the original string was parsable
          return isValidDate(date) && !isNaN(date.getTime());
      } catch {
          return false;
      }
  }, { message: "Invalid date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or leave empty" }),
  maxAuthorizedIps: z.coerce.number().min(1, { message: 'Max IPs must be at least 1.' }),
  notes: z.string().optional(),
});


export default function AdminDashboardContent() {
  const { toast } = useToast();
  const [accessCodes, setAccessCodes] = useState<AccessCode[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null); // For generate, activate/deactivate
  const [processingIp, setProcessingIp] = useState<{ codeId: string; ip: string } | null>(null); // For removing specific IPs
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState<AccessCode | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);


  // --- Forms ---
  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({
    resolver: zodResolver(generateCodeSchema),
    defaultValues: {
      validityMonths: 1,
      maxAuthorizedIps: 1,
      notes: '',
    },
  });

  const editCodeForm = useForm<z.infer<typeof editCodeSchema>>({
      resolver: zodResolver(editCodeSchema),
      // Default values are set when the modal opens
  });


  // --- Fetching Data ---
  const fetchData = async () => {
    setLoadingData(true);
    setGeneratedCode(null); // Clear generated code on refresh
    try {
        const result = await getAccessCodesAction();
        if (result.success) {
            setAccessCodes(result.codes);
        } else {
            console.error("Error fetching admin data:", result.message);
            toast({ title: 'Error', description: result.message || 'Failed to load admin data.', variant: 'destructive' });
            setAccessCodes([]);
        }

    } catch (error) {
      console.error("Error calling getAccessCodesAction:", error);
      toast({ title: 'Error', description: 'An unexpected error occurred while fetching data.', variant: 'destructive' });
       setAccessCodes([]);
    } finally {
      setLoadingData(false);
    }
  };

  // --- Initial Data Load ---
  useEffect(() => {
      fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // --- Handlers ---

    const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
        setGeneratedCode(null);
        generateCodeForm.clearErrors();
        setProcessingId('generate');
        const result = await generateAccessCodeAction(values.validityMonths, values.maxAuthorizedIps, values.notes);
        if (result.success && result.accessCode) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            setGeneratedCode(result.accessCode);
            generateCodeForm.reset();
            await fetchData();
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
            await fetchData();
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
            await fetchData();
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }
        setProcessingId(null);
     };

    const handleOpenEditModal = (code: AccessCode) => {
        setEditingCode(code);
        editCodeForm.reset({
            // Format the date string for the input field, ensure it's in ISO format or empty
            expiresAt: code.expiresAt ? formatExpiryForInput(code.expiresAt) : '',
            maxAuthorizedIps: code.maxAuthorizedIps,
            notes: code.notes || '',
        });
        setIsEditModalOpen(true);
    };

    const handleUpdateCode = async (values: z.infer<typeof editCodeSchema>) => {
        if (!editingCode) return;
        setProcessingId(editingCode.id); // Indicate processing for this specific code
        setIsEditModalOpen(false); // Close modal immediately

        const updates: { expiresAt?: string; maxAuthorizedIps?: number; notes?: string } = {};

        // Only include expiresAt if it's a valid, non-empty ISO string and different from original
        const originalExpiresAt = editingCode.expiresAt ? formatExpiryForInput(editingCode.expiresAt) : '';
        if (values.expiresAt && values.expiresAt !== originalExpiresAt) {
             updates.expiresAt = values.expiresAt; // Pass the valid ISO string
        }
        // Handle case where user clears the date
        else if (!values.expiresAt && originalExpiresAt) {
             // Decide how to handle clearing the date, maybe set to null or a default past date?
             // For now, let's skip update if cleared, or handle based on backend logic.
             // If backend expects a date, clearing might not be allowed directly.
             // Let's assume we want to allow clearing, which might mean setting it to null/undefined in backend.
             // For safety, we might just ignore the change if the input is empty unless explicitly handled.
             // Let's update only if it's a valid date and different.
        }


        if (values.maxAuthorizedIps !== editingCode.maxAuthorizedIps) updates.maxAuthorizedIps = values.maxAuthorizedIps;
        if (values.notes !== (editingCode.notes || '')) updates.notes = values.notes;


        if (Object.keys(updates).length === 0) {
            toast({ title: 'Info', description: 'No changes were made.', variant: 'default' });
            setProcessingId(null);
            setEditingCode(null);
            return;
        }


        const result = await updateAccessCodeAction(editingCode.id, updates);

        if (result.success) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            await fetchData(); // Refresh data to show changes
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }

        setProcessingId(null);
        setEditingCode(null);
    };

     const handleRemoveIp = async (codeId: string, ipToRemove: string) => {
        setProcessingIp({ codeId, ip: ipToRemove });
        const result = await removeAuthorizedIpAction(codeId, ipToRemove);
        if (result.success) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            await fetchData(); // Refresh list
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }
        setProcessingIp(null);
     };


     const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text)
          .then(() => toast({ title: 'Copied!', description: `${text} copied to clipboard.`, variant: 'default' }))
          .catch(err => toast({ title: 'Error', description: 'Failed to copy.', variant: 'destructive' }));
      };

   // Formatting functions (ensure they handle ISO strings and potential errors)
   const formatTimestamp = (isoString: string | null): string => {
       if (!isoString) return '-';
       try {
           const date = parseISO(isoString);
           if (!isValidDate(date) || isNaN(date.getTime())) return 'Invalid Date';
           return format(date, 'PPpp'); // e.g., Jun 20, 2024, 2:30:00 PM
       } catch {
           return 'Invalid Date Format';
       }
   };

   const formatRelativeTimestamp = (isoString: string | null): string => {
        if (!isoString) return '-';
        try {
             const date = parseISO(isoString);
             if (!isValidDate(date) || isNaN(date.getTime())) return 'Invalid Date';
            return formatDistanceToNow(date, { addSuffix: true });
        } catch {
            return 'Invalid Date Format';
        }
   };

    // Function to format expiry date for input field (YYYY-MM-DDTHH:mm:ss.sssZ)
    const formatExpiryForInput = (isoString: string): string => {
        try {
            const date = parseISO(isoString);
            if (!isValidDate(date) || isNaN(date.getTime())) return ''; // Return empty for invalid input
             return date.toISOString(); // Keep full ISO string for consistency
        } catch {
            return '';
        }
    };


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

        <Tabs defaultValue="codes" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="codes">Access Codes</TabsTrigger>
                <TabsTrigger value="generate">Generate Code</TabsTrigger>
            </TabsList>

            {/* Access Codes Tab */}
            <TabsContent value="codes">
                 <Card className="w-full shadow-lg rounded-xl border border-border">
                     <CardHeader>
                         <CardTitle>Access Codes ({accessCodes.length})</CardTitle>
                         <CardDescription>View and manage generated access codes. Newest codes are shown first.</CardDescription>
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
                                     <TableHead>Created</TableHead>
                                     <TableHead>Expires</TableHead>
                                     <TableHead>Max IPs</TableHead>
                                     <TableHead>Authorized IPs</TableHead>
                                     <TableHead>Last Used/Mod.</TableHead>
                                     <TableHead>Notes</TableHead>
                                     <TableHead className="text-right">Actions</TableHead>
                                 </TableRow>
                             </TableHeader>
                             <TableBody>
                                 {accessCodes.map((code) => {
                                     const expiresAtDate = parseISO(code.expiresAt);
                                     const isExpired = !isValidDate(expiresAtDate) || isNaN(expiresAtDate.getTime()) || isBefore(expiresAtDate, new Date());
                                     const isActiveAndNotExpired = code.isActive && !isExpired;
                                     const isProcessingThisCode = processingId === code.id;

                                     return (
                                         <TableRow key={code.id} className={isProcessingThisCode ? 'opacity-50 pointer-events-none' : ''}>
                                             <TableCell className="font-mono">
                                                <span className="cursor-pointer flex items-center" onClick={() => copyToClipboard(code.code)}>
                                                    {code.code} <Copy className="ml-1 h-3 w-3 text-muted-foreground"/>
                                                </span>
                                             </TableCell>
                                             <TableCell>
                                                 <Badge variant={isActiveAndNotExpired ? 'default' : (isExpired ? 'destructive' : 'secondary')}>
                                                    {isActiveAndNotExpired ? 'Active' : (isExpired ? 'Expired' : 'Inactive')}
                                                 </Badge>
                                             </TableCell>
                                              <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.createdAt)}>
                                                {formatRelativeTimestamp(code.createdAt)}
                                              </TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.expiresAt)}>
                                                {formatRelativeTimestamp(code.expiresAt)}
                                                {isExpired && <span className="text-destructive ml-1">(Expired)</span>}
                                             </TableCell>
                                             <TableCell className="text-center">{code.maxAuthorizedIps}</TableCell>
                                             <TableCell className="max-w-[250px] text-xs">
                                                {code.authorizedIps.length > 0 ? (
                                                    <ul className="space-y-1">
                                                        {code.authorizedIps.map(ip => {
                                                            const isProcessingThisIp = processingIp?.codeId === code.id && processingIp?.ip === ip;
                                                            return (
                                                                <li key={ip} className={`flex items-center justify-between font-mono ${isProcessingThisIp ? 'opacity-50' : ''}`}>
                                                                    {ip}
                                                                     <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="h-5 w-5 ml-2 text-muted-foreground hover:text-destructive"
                                                                        onClick={() => handleRemoveIp(code.id, ip)} // Corrected onClick handler
                                                                        disabled={isProcessingThisIp || isProcessingThisCode || !!processingId || !!processingIp}
                                                                        title={`Remove IP ${ip}`}
                                                                     >
                                                                        {isProcessingThisIp ? <Loader2 className="h-3 w-3 animate-spin"/> : <Trash2 className="h-3 w-3" />}
                                                                     </Button>
                                                                </li>
                                                            );
                                                        })}
                                                    </ul>
                                                ) : '-'}
                                             </TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.lastAuthorizedAt)}>
                                                {formatRelativeTimestamp(code.lastAuthorizedAt)}
                                             </TableCell>
                                             <TableCell className="max-w-[150px] truncate text-xs" title={code.notes || undefined}>{code.notes || '-'}</TableCell>
                                             <TableCell className="text-right space-x-1">
                                                 {/* Edit Button */}
                                                  <Button
                                                     variant="ghost"
                                                     size="icon"
                                                     className="h-6 w-6 text-muted-foreground hover:text-primary"
                                                     onClick={() => handleOpenEditModal(code)}
                                                     disabled={isProcessingThisCode || !!processingId || !!processingIp}
                                                     title="Edit Code"
                                                  >
                                                      <Pencil className="h-4 w-4" />
                                                      <span className="sr-only">Edit</span>
                                                  </Button>

                                                {/* Activate/Deactivate Buttons */}
                                                {code.isActive && !isExpired && (
                                                     <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-6 w-6 text-red-600 hover:text-red-700 hover:bg-red-100/50 dark:text-red-400 dark:hover:text-red-500 dark:hover:bg-red-900/50"
                                                        onClick={() => handleDeactivateCode(code.id)}
                                                        disabled={isProcessingThisCode || !!processingId || !!processingIp}
                                                        title="Deactivate Code"
                                                     >
                                                         <PowerOff className="h-4 w-4" />
                                                         <span className="sr-only">Deactivate</span>
                                                     </Button>
                                                )}
                                                 {!code.isActive && (
                                                     <Button
                                                         variant="ghost"
                                                         size="icon"
                                                         className="h-6 w-6 text-green-600 hover:text-green-700 hover:bg-green-100/50 dark:text-green-400 dark:hover:text-green-500 dark:hover:bg-green-900/50"
                                                         onClick={() => handleReactivateCode(code.id)}
                                                         disabled={isProcessingThisCode || !!processingId || !!processingIp}
                                                         title="Reactivate Code"
                                                     >
                                                         <Power className="h-4 w-4" />
                                                         <span className="sr-only">Reactivate</span>
                                                     </Button>
                                                 )}
                                                 {isExpired && code.isActive && (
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
                                            disabled={generateCodeForm.formState.isSubmitting || processingId === 'generate'}
                                        />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={generateCodeForm.control}
                                    name="maxAuthorizedIps"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Max Authorized IPs</FormLabel>
                                        <FormControl>
                                        <Input
                                            type="number"
                                            min="1"
                                            {...field}
                                            className="text-foreground"
                                            disabled={generateCodeForm.formState.isSubmitting || processingId === 'generate'}
                                        />
                                        </FormControl>
                                         <p className="text-xs text-muted-foreground">How many IPs can be authorized simultaneously for this code.</p>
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
                                            disabled={generateCodeForm.formState.isSubmitting || processingId === 'generate'}
                                        />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                 <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={generateCodeForm.formState.isSubmitting || processingId === 'generate'}>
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

         {/* Edit Code Modal */}
         <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
            <DialogContent className="sm:max-w-[425px]">
                 <DialogHeader>
                    <DialogTitle>Edit Access Code: {editingCode?.code}</DialogTitle>
                    <DialogDescription>
                        Modify the details for this access code. Click save when you're done.
                     </DialogDescription>
                </DialogHeader>
                {editingCode && (
                    <Form {...editCodeForm}>
                        <form onSubmit={editCodeForm.handleSubmit(handleUpdateCode)} className="grid gap-4 py-4">
                             <FormField
                                control={editCodeForm.control}
                                name="expiresAt"
                                render={({ field }) => (
                                <FormItem className="grid grid-cols-4 items-center gap-4">
                                    <FormLabel className="text-right">Expires At</FormLabel>
                                    <FormControl className="col-span-3">
                                    {/* Use type="text" and manage ISO string formatting */}
                                     <Input
                                        type="text"
                                        placeholder="YYYY-MM-DDTHH:mm:ss.sssZ"
                                         value={field.value} // Expecting ISO string or empty
                                         onChange={field.onChange}
                                         className="font-mono text-xs"
                                         disabled={editCodeForm.formState.isSubmitting}
                                    />
                                    </FormControl>
                                    <FormDescription className="col-span-4 text-xs text-muted-foreground text-right">Leave empty or use full ISO 8601 format.</FormDescription>
                                    <FormMessage className="col-span-4 text-right" />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={editCodeForm.control}
                                name="maxAuthorizedIps"
                                render={({ field }) => (
                                <FormItem className="grid grid-cols-4 items-center gap-4">
                                    <FormLabel className="text-right">Max IPs</FormLabel>
                                    <FormControl className="col-span-3">
                                    <Input
                                        type="number"
                                        min="1"
                                        {...field}
                                        disabled={editCodeForm.formState.isSubmitting}
                                    />
                                    </FormControl>
                                     <FormDescription className="col-span-4 text-xs text-muted-foreground text-right">Must be at least 1.</FormDescription>
                                    <FormMessage className="col-span-4 text-right" />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={editCodeForm.control}
                                name="notes"
                                render={({ field }) => (
                                <FormItem className="grid grid-cols-4 items-center gap-4">
                                    <FormLabel className="text-right">Notes</FormLabel>
                                    <FormControl className="col-span-3">
                                    <Textarea
                                         placeholder="Admin notes..."
                                         {...field}
                                         rows={3}
                                         className="resize-none"
                                         disabled={editCodeForm.formState.isSubmitting}
                                    />
                                    </FormControl>
                                    <FormMessage className="col-span-4 text-right" />
                                </FormItem>
                                )}
                            />
                             <DialogFooter>
                                <DialogClose asChild>
                                     <Button type="button" variant="outline" disabled={editCodeForm.formState.isSubmitting}>Cancel</Button>
                                </DialogClose>
                                 <Button type="submit" disabled={editCodeForm.formState.isSubmitting}>
                                     {editCodeForm.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                     Save changes
                                 </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                 )}
             </DialogContent>
         </Dialog>

     </main>
  );
}

