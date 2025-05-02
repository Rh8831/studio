
'use client';

import type { AccessCodeData } from '@/app/actions'; // Import the interface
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
  FormDescription,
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
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { CheckCircle, Loader2, Copy, PlusCircle, RefreshCw, PowerOff, Power, Pencil, Trash2, X, AlertTriangle, CalendarPlus } from 'lucide-react'; // Added CalendarPlus
import { formatDistanceToNow, format, isBefore, parseISO, isValid as isValidDate, differenceInMilliseconds, formatISO } from 'date-fns';
import {
    getAccessCodesAction,
    generateAccessCodeAction,
    deactivateAccessCodeAction,
    reactivateAccessCodeAction,
    updateAccessCodeAction,
    removeAuthorizedIpAction,
    deleteAccessCodeAction,
    renewAccessCodeAction // New action
} from '@/app/actions';


// Schema for generating codes (using days)
const generateCodeSchema = z.object({
  validityDays: z.coerce.number().min(0, { message: 'Validity must be 0 (unlimited) or more days.' }), // Allow 0
  maxAuthorizedIps: z.coerce.number().min(1, { message: 'Max IPs must be at least 1.' }),
  notes: z.string().optional(),
});

// Schema for editing codes
const editCodeSchema = z.object({
  expiresAt: z.string().refine(val => {
      if (val === '') return true; // Allow empty string for no expiry
      try {
          const date = parseISO(val);
          // Check if parsing resulted in a valid date object and if the original string was parsable
          // Also ensure it's not NaN which can happen for some invalid inputs
          return isValidDate(date) && !isNaN(date.getTime());
      } catch {
          return false; // Catch parsing errors
      }
  }, { message: "Invalid date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or leave empty for unlimited" }),
  maxAuthorizedIps: z.coerce.number().min(1, { message: 'Max IPs must be at least 1.' }),
  notes: z.string().optional(),
});

// Schema for renewing codes
const renewCodeSchema = z.object({
    renewalDays: z.coerce.number().min(1, { message: 'Renewal period must be at least 1 day.' }),
});


export default function AdminDashboardContent() {
  const { toast } = useToast();
  const [accessCodes, setAccessCodes] = useState<AccessCodeData[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null); // For generate, activate/deactivate, edit, delete code, renew
  const [processingIp, setProcessingIp] = useState<{ codeId: string; ip: string } | null>(null); // For removing specific IPs
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState<AccessCodeData | null>(null);
  const [renewingCode, setRenewingCode] = useState<AccessCodeData | null>(null); // State for renewal modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false); // State for renewal modal visibility
  const [deletingCode, setDeletingCode] = useState<AccessCodeData | null>(null); // For delete confirmation


  // --- Forms ---
  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({
    resolver: zodResolver(generateCodeSchema),
    defaultValues: {
      validityDays: 30, // Default to 30 days
      maxAuthorizedIps: 1,
      notes: '',
    },
  });

  const editCodeForm = useForm<z.infer<typeof editCodeSchema>>({
      resolver: zodResolver(editCodeSchema),
      // Default values are set when the modal opens
  });

  const renewCodeForm = useForm<z.infer<typeof renewCodeSchema>>({
    resolver: zodResolver(renewCodeSchema),
    defaultValues: {
        renewalDays: 30, // Default renewal period
    }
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
        const result = await generateAccessCodeAction(values.validityDays, values.maxAuthorizedIps, values.notes);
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

    const handleOpenEditModal = (code: AccessCodeData) => {
        setEditingCode(code);
        editCodeForm.reset({
            expiresAt: formatExpiryForInput(code.expiresAt),
            maxAuthorizedIps: code.maxAuthorizedIps,
            notes: code.notes || '',
        });
        setIsEditModalOpen(true);
    };

     const handleOpenRenewModal = (code: AccessCodeData) => {
        setRenewingCode(code);
        renewCodeForm.reset({ renewalDays: 30 }); // Reset to default days
        setIsRenewModalOpen(true);
     };

    const handleUpdateCode = async (values: z.infer<typeof editCodeSchema>) => {
        if (!editingCode) return;
        setProcessingId(editingCode.id); // Indicate processing for this specific code
        setIsEditModalOpen(false); // Close modal immediately

        const updates: { expiresAt?: string; maxAuthorizedIps?: number; notes?: string } = {};

        let newExpiresAt: string | undefined = undefined;
         try {
             newExpiresAt = values.expiresAt === '' ? '' : (isValidDate(parseISO(values.expiresAt)) ? parseISO(values.expiresAt).toISOString() : undefined);
             // Additional check for safety, if parsing failed but refine passed (unlikely but possible), treat as undefined
             if (values.expiresAt !== '' && newExpiresAt === undefined) {
                 throw new Error("Parsed expiresAt is undefined despite passing validation.");
             }
         } catch (e) {
             console.error("Error processing expiresAt during update submission:", e);
             toast({ title: 'Internal Error', description: 'Could not process the expiry date provided.', variant: 'destructive'});
             setProcessingId(null);
             setEditingCode(null);
             return; // Stop the update if the date is fundamentally unprocessable
         }


        const originalExpiresAt = editingCode.expiresAt;

        // Check if expiry date changed (comparing validated/parsed value)
        if (newExpiresAt !== undefined && newExpiresAt !== originalExpiresAt) {
            updates.expiresAt = newExpiresAt;
        }

        if (values.maxAuthorizedIps !== editingCode.maxAuthorizedIps) {
            updates.maxAuthorizedIps = values.maxAuthorizedIps;
        }
        if (values.notes !== undefined && values.notes !== (editingCode.notes || '')) {
            updates.notes = values.notes;
        }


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

    const handleRenewCode = async (values: z.infer<typeof renewCodeSchema>) => {
        if (!renewingCode) return;
        setProcessingId(renewingCode.id);
        setIsRenewModalOpen(false); // Close modal immediately

        const result = await renewAccessCodeAction(renewingCode.id, values.renewalDays);

        if (result.success) {
            toast({
                title: 'Success',
                description: `${result.message} New expiry: ${result.newExpiryDate ? formatTimestamp(result.newExpiryDate) : 'Never'}`,
                variant: 'default'
            });
            await fetchData(); // Refresh data
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }

        setProcessingId(null);
        setRenewingCode(null);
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

     // Updated to use the state `deletingCode` which is set by the AlertDialog trigger
     const handleDeleteCodeConfirmation = async () => {
        if (!deletingCode) return;
        setProcessingId(deletingCode.id); // Indicate processing for this specific code

        const result = await deleteAccessCodeAction(deletingCode.id);

        if (result.success) {
            toast({ title: 'Success', description: result.message, variant: 'default' });
            await fetchData(); // Refresh data to show changes
        } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
        }

        setDeletingCode(null); // Close confirmation dialog after completion/error
        setProcessingId(null); // Clear processing state
     };


     const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text)
          .then(() => toast({ title: 'Copied!', description: `${text} copied to clipboard.`, variant: 'default' }))
          .catch(err => toast({ title: 'Error', description: 'Failed to copy.', variant: 'destructive' }));
      };

   // Formatting functions with robust error handling
   const formatTimestamp = (isoString: string | null): string => {
       if (!isoString) return '-';
       try {
           const date = parseISO(isoString);
           if (!isValidDate(date) || isNaN(date.getTime())) {
                console.warn(`Invalid date string encountered in formatTimestamp: ${isoString}`);
                return 'Invalid Date';
           }
           return format(date, 'PPpp'); // e.g., Jun 20, 2024, 2:30:00 PM
       } catch (error) {
            console.error(`Error formatting timestamp '${isoString}':`, error);
           return 'Format Error';
       }
   };

   const formatRelativeTimestamp = (isoString: string | null): string => {
        if (!isoString) return '-';
        try {
             const date = parseISO(isoString);
              if (!isValidDate(date) || isNaN(date.getTime())) {
                 console.warn(`Invalid date string encountered in formatRelativeTimestamp: ${isoString}`);
                 return 'Invalid Date';
              }
            // Add a check for very old dates to avoid awkward formatting like "over 54 years ago"
            if (differenceInMilliseconds(new Date(), date) > 50 * 365 * 24 * 60 * 60 * 1000) { // Approx 50 years
                 return format(date, 'PP'); // e.g., Jun 20, 1970
            }
            return formatDistanceToNow(date, { addSuffix: true });
        } catch (error) {
             console.error(`Error formatting relative timestamp '${isoString}':`, error);
             return 'Format Error';
        }
   };

    // Function to format expiry date for input field (YYYY-MM-DDTHH:mm:ss.sssZ)
    // Now includes error handling
    const formatExpiryForInput = (isoString: string | null | undefined): string => {
        if (!isoString) return ''; // Return empty if no expiry or null/undefined
        try {
            const date = parseISO(isoString);
             if (!isValidDate(date) || isNaN(date.getTime())) {
                 console.warn(`Invalid date string encountered in formatExpiryForInput: ${isoString}`);
                 return ''; // Return empty for invalid input date strings
             }
             // Use formatISO to get a reliable ISO string, then slice if needed
             // formatISO handles timezone correctly
             return formatISO(date).substring(0, 19) + 'Z'; // Kept formatISO as it's standard
        } catch (error) {
             console.error(`Error formatting expiry for input '${isoString}':`, error);
             return ''; // Return empty on parsing errors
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
                         <CardDescription>View and manage generated access codes. Newest codes are shown first. Expired codes are cleaned automatically.</CardDescription>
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
                                     let isExpired = false;
                                     if(code.expiresAt) {
                                         try {
                                             const expiresAtDate = parseISO(code.expiresAt);
                                             if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime())) {
                                                 isExpired = isBefore(expiresAtDate, new Date());
                                             } else {
                                                  console.warn(`Invalid expiresAt date '${code.expiresAt}' for code ${code.code} in table render.`);
                                             }
                                         } catch (e) {
                                              console.error(`Error parsing expiresAt date '${code.expiresAt}' for code ${code.code} in table render:`, e);
                                         }
                                     }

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
                                                {code.expiresAt ? formatRelativeTimestamp(code.expiresAt) : 'Never'}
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
                                                                        onClick={() => handleRemoveIp(code.id, ip)}
                                                                        disabled={isProcessingThisIp || isProcessingThisCode || !!processingId || !!processingIp}
                                                                        title={`Remove IP ${ip}`}
                                                                     >
                                                                        {isProcessingThisIp ? <Loader2 className="h-3 w-3 animate-spin"/> : <X className="h-3 w-3" />}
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
                                             <TableCell className="text-right space-x-1 whitespace-nowrap">
                                                  {/* Renew Button */}
                                                  <Button
                                                      variant="ghost"
                                                      size="icon"
                                                      className="h-6 w-6 text-blue-600 hover:text-blue-700 hover:bg-blue-100/50 dark:text-blue-400 dark:hover:text-blue-500 dark:hover:bg-blue-900/50"
                                                      onClick={() => handleOpenRenewModal(code)}
                                                      disabled={isProcessingThisCode || !!processingId || !!processingIp}
                                                      title="Renew Code"
                                                  >
                                                      <CalendarPlus className="h-4 w-4" />
                                                      <span className="sr-only">Renew</span>
                                                  </Button>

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
                                                 {(!code.isActive || isExpired) && ( // Show activate if inactive OR if expired (admin might want to override expiry via edit)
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

                                                  {/* Delete Button Trigger */}
                                                  <AlertDialog>
                                                      <AlertDialogTrigger asChild>
                                                          <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-6 w-6 text-destructive hover:text-destructive/80 hover:bg-destructive/10"
                                                            disabled={isProcessingThisCode || !!processingId || !!processingIp}
                                                            title="Delete Code"
                                                            onClick={() => setDeletingCode(code)} // Set code to delete when trigger is clicked
                                                           >
                                                              <Trash2 className="h-4 w-4" />
                                                              <span className="sr-only">Delete</span>
                                                          </Button>
                                                      </AlertDialogTrigger>
                                                      {/* Delete Confirmation Dialog Content - moved outside the row loop */}
                                                  </AlertDialog>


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
                                    name="validityDays" // Changed from validityMonths
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Validity (Days)</FormLabel> {/* Changed label */}
                                        <FormControl>
                                        <Input
                                            type="number"
                                            min="0" // Allow 0
                                            {...field}
                                            className="text-foreground"
                                            disabled={generateCodeForm.formState.isSubmitting || processingId === 'generate'}
                                        />
                                        </FormControl>
                                         <p className="text-xs text-muted-foreground">Enter 0 for unlimited validity.</p>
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
         <Dialog open={isEditModalOpen} onOpenChange={(isOpen) => {
             setIsEditModalOpen(isOpen);
             if (!isOpen) setEditingCode(null); // Clear editing state when closing
         }}>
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
                                     <Input
                                        type="text" // Use text for ISO format, consider a date picker if better UX needed
                                        placeholder="YYYY-MM-DDTHH:mm:ss.sssZ or empty"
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

         {/* Renew Code Modal */}
         <Dialog open={isRenewModalOpen} onOpenChange={(isOpen) => {
             setIsRenewModalOpen(isOpen);
             if (!isOpen) setRenewingCode(null); // Clear renewing state when closing
         }}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Renew Access Code: {renewingCode?.code}</DialogTitle>
                    <DialogDescription>
                        Extend the validity period for this access code. The code will be activated if inactive.
                    </DialogDescription>
                </DialogHeader>
                {renewingCode && (
                     <Form {...renewCodeForm}>
                        <form onSubmit={renewCodeForm.handleSubmit(handleRenewCode)} className="grid gap-4 py-4">
                            <FormField
                                control={renewCodeForm.control}
                                name="renewalDays"
                                render={({ field }) => (
                                <FormItem className="grid grid-cols-4 items-center gap-4">
                                    <FormLabel className="text-right">Add Days</FormLabel>
                                    <FormControl className="col-span-3">
                                        <Input
                                            type="number"
                                            min="1"
                                            {...field}
                                            disabled={renewCodeForm.formState.isSubmitting || processingId === renewingCode.id}
                                        />
                                    </FormControl>
                                    <FormDescription className="col-span-4 text-xs text-muted-foreground text-right">
                                        Current expiry: {renewingCode.expiresAt ? formatTimestamp(renewingCode.expiresAt) : 'Never'}
                                    </FormDescription>
                                    <FormMessage className="col-span-4 text-right" />
                                </FormItem>
                                )}
                            />
                            <DialogFooter>
                                <DialogClose asChild>
                                    <Button type="button" variant="outline" disabled={renewCodeForm.formState.isSubmitting || processingId === renewingCode.id}>Cancel</Button>
                                </DialogClose>
                                <Button type="submit" disabled={renewCodeForm.formState.isSubmitting || processingId === renewingCode.id}>
                                    {renewCodeForm.formState.isSubmitting || processingId === renewingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarPlus className="mr-2 h-4 w-4" />}
                                    Renew Code
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                )}
            </DialogContent>
         </Dialog>


         {/* Delete Code Confirmation Dialog (ensure only one instance exists) */}
         <AlertDialog open={!!deletingCode} onOpenChange={() => setDeletingCode(null)}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center">
                        <AlertTriangle className="text-destructive mr-2 h-5 w-5" />
                        Confirm Deletion
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Are you absolutely sure you want to delete the access code
                      <span className="font-bold mx-1">{deletingCode?.code}</span>?
                      This action cannot be undone and will attempt to remove all associated IPs ({deletingCode?.authorizedIps?.length || 0}) from ControlD.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => setDeletingCode(null)} disabled={processingId === deletingCode?.id}>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        className="bg-destructive hover:bg-destructive/90"
                        onClick={handleDeleteCodeConfirmation} // Call the delete handler
                        disabled={processingId === deletingCode?.id}
                    >
                        {processingId === deletingCode?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                        Yes, Delete Code
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

     </main>
  );
}

