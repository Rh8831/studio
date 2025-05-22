
'use client';

import type { AccessCodeData, DeviceConfig } from '@/app/actions'; // Import DeviceConfig
import { useEffect, useState, useTransition } from 'react';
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
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { CheckCircle, Loader2, Copy, PlusCircle, RefreshCw, PowerOff, Power, Pencil, Trash2, X, AlertTriangle, CalendarPlus, Server, Edit3, WifiOff } from 'lucide-react'; // Added Server, Edit3, WifiOff
import { formatDistanceToNow, format, isBefore, parseISO, isValid as isValidDate, formatISO } from 'date-fns';
import {
    getAccessCodesAction,
    generateAccessCodeAction,
    deactivateAccessCodeAction,
    reactivateAccessCodeAction,
    updateAccessCodeAction,
    clearAuthorizedIpForCodeAction, // Renamed and updated
    deleteAccessCodeAction,
    renewAccessCodeAction,
    // New device actions
    getDeviceConfigsAction,
    addDeviceConfigAction,
    updateDeviceConfigAction,
    deleteDeviceConfigAction,
} from '@/app/actions';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


// Schema for generating codes (validity in days, no max IPs)
const generateCodeSchema = z.object({
  validityDays: z.coerce.number().min(0, { message: 'Validity must be 0 (unlimited) or more days.' }),
  notes: z.string().optional(),
});

// Schema for editing codes (expiresAt, notes)
const editCodeSchema = z.object({
  expiresAt: z.string().refine(val => {
      if (val === '') return true;
      try {
          const date = parseISO(val);
          return isValidDate(date) && !isNaN(date.getTime());
      } catch { return false; }
  }, { message: "Invalid date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or leave empty for unlimited" }),
  notes: z.string().optional(),
});

// Schema for renewing codes
const renewCodeSchema = z.object({
    renewalDays: z.coerce.number().min(1, { message: 'Renewal period must be at least 1 day.' }),
});

// Schema for adding/editing device configs
const deviceConfigSchema = z.object({
    name: z.string().min(1, { message: "Device name is required."}).max(50, {message: "Name too long"}),
    deviceId: z.string().min(10, {message: "ControlD Device ID seems too short."}).regex(/^[a-zA-Z0-9]+$/, {message: "Device ID should be alphanumeric."}),
});


export default function AdminDashboardContent() {
  const { toast } = useToast();
  const [accessCodes, setAccessCodes] = useState<AccessCodeData[]>([]);
  const [deviceConfigs, setDeviceConfigs] = useState<DeviceConfig[]>([]); // New state for devices
  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // States for modals
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState<AccessCodeData | null>(null);
  const [isEditCodeModalOpen, setIsEditCodeModalOpen] = useState(false);
  const [renewingCode, setRenewingCode] = useState<AccessCodeData | null>(null);
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [deletingCode, setDeletingCode] = useState<AccessCodeData | null>(null);

  // States for device config modals
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DeviceConfig | null>(null); // Device being edited or null for new
  const [deletingDevice, setDeletingDevice] = useState<DeviceConfig | null>(null);


  // --- Forms ---
  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({
    resolver: zodResolver(generateCodeSchema),
    defaultValues: { validityDays: 30, notes: '' },
  });
  const editCodeForm = useForm<z.infer<typeof editCodeSchema>>();
  const renewCodeForm = useForm<z.infer<typeof renewCodeSchema>>({ defaultValues: { renewalDays: 30 } });
  const deviceConfigForm = useForm<z.infer<typeof deviceConfigSchema>>();


  // --- Fetching Data ---
  const fetchData = async () => {
    setLoadingData(true);
    setGeneratedCode(null);
    try {
        const [codesResult, devicesResult] = await Promise.all([
            getAccessCodesAction(),
            getDeviceConfigsAction() // Fetch devices
        ]);

        if (codesResult.success) setAccessCodes(codesResult.codes);
        else toast({ title: 'Error Codes', description: codesResult.message || 'Failed to load access codes.', variant: 'destructive' });

        if (devicesResult.success) setDeviceConfigs(devicesResult.devices);
        else toast({ title: 'Error Devices', description: devicesResult.message || 'Failed to load device configurations.', variant: 'destructive' });

    } catch (error) {
      toast({ title: 'Error', description: 'An unexpected error occurred while fetching data.', variant: 'destructive' });
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => { fetchData(); }, []);


  // --- Handlers for Access Codes ---
  const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
    startTransition(async () => {
        setGeneratedCode(null);
        const result = await generateAccessCodeAction(values.validityDays, values.notes);
        if (result.success && result.accessCode) {
            toast({ title: 'Success', description: result.message });
            setGeneratedCode(result.accessCode);
            generateCodeForm.reset();
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
    });
  };

  const handleToggleCodeStatus = async (code: AccessCodeData) => {
    startTransition(async () => {
        setProcessingId(code.id);
        const action = code.isActive ? deactivateAccessCodeAction : reactivateAccessCodeAction;
        const result = await action(code.id);
        if (result.success) {
            toast({ title: 'Success', description: result.message });
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
    });
  };

  const handleOpenEditCodeModal = (code: AccessCodeData) => {
    setEditingCode(code);
    editCodeForm.reset({
        expiresAt: formatExpiryForInput(code.expiresAt),
        notes: code.notes || '',
    });
    setIsEditCodeModalOpen(true);
  };

  const handleUpdateCode = async (values: z.infer<typeof editCodeSchema>) => {
    if (!editingCode) return;
    startTransition(async () => {
        setProcessingId(editingCode.id);
        setIsEditCodeModalOpen(false);
        const result = await updateAccessCodeAction(editingCode.id, values);
        if (result.success) {
            toast({ title: 'Success', description: result.message });
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
        setEditingCode(null);
    });
  };

  const handleOpenRenewModal = (code: AccessCodeData) => {
    setRenewingCode(code);
    renewCodeForm.reset({ renewalDays: 30 });
    setIsRenewModalOpen(true);
  };

  const handleRenewCode = async (values: z.infer<typeof renewCodeSchema>) => {
    if (!renewingCode) return;
    startTransition(async () => {
        setProcessingId(renewingCode.id);
        setIsRenewModalOpen(false);
        const result = await renewAccessCodeAction(renewingCode.id, values.renewalDays);
        if (result.success) {
            toast({ title: 'Success', description: `${result.message} New expiry: ${result.newExpiryDate ? formatTimestamp(result.newExpiryDate) : 'Never'}`});
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
        setRenewingCode(null);
    });
  };

  const handleClearIp = async (codeId: string) => {
    startTransition(async () => {
        setProcessingId(codeId);
        const result = await clearAuthorizedIpForCodeAction(codeId);
        if (result.success) {
            toast({ title: 'Success', description: result.message });
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
    });
  };

  const handleDeleteCodeConfirmation = async () => {
    if (!deletingCode) return;
    startTransition(async () => {
        setProcessingId(deletingCode.id);
        const result = await deleteAccessCodeAction(deletingCode.id);
        if (result.success) {
            toast({ title: 'Success', description: result.message });
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingCode(null);
        setProcessingId(null);
    });
  };

  // --- Handlers for Device Configs ---
  const handleOpenDeviceModal = (device: DeviceConfig | null) => {
    setEditingDevice(device);
    deviceConfigForm.reset(device ? { name: device.name, deviceId: device.deviceId } : { name: '', deviceId: '' });
    setIsDeviceModalOpen(true);
  };

  const handleSaveDeviceConfig = async (values: z.infer<typeof deviceConfigSchema>) => {
    startTransition(async () => {
        setIsDeviceModalOpen(false);
        const result = editingDevice
            ? await updateDeviceConfigAction(editingDevice.id, values.name) // Note: deviceId cannot be edited once set, only name.
            : await addDeviceConfigAction(values.name, values.deviceId);

        if (result.success) {
            toast({ title: 'Success', description: result.message });
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setEditingDevice(null);
    });
  };

   const handleDeleteDeviceConfirmation = async () => {
    if (!deletingDevice) return;
    startTransition(async () => {
        const result = await deleteDeviceConfigAction(deletingDevice.id);
        if (result.success) {
            toast({ title: 'Success', description: result.message });
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingDevice(null);
    });
  };


  // --- Helpers ---
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
      .then(() => toast({ title: 'Copied!', description: `${text} copied.`, variant: 'default' }))
      .catch(() => toast({ title: 'Error', description: 'Failed to copy.', variant: 'destructive' }));
  };

   const formatTimestamp = (isoString: string | null): string => {
       if (!isoString) return '-';
       try {
           const date = parseISO(isoString);
           return (isValidDate(date) && !isNaN(date.getTime())) ? format(date, 'PPpp') : 'Invalid Date';
       } catch { return 'Format Error'; }
   };

   const formatRelativeTimestamp = (isoString: string | null): string => {
        if (!isoString) return '-';
        try {
             const date = parseISO(isoString);
             return (isValidDate(date) && !isNaN(date.getTime())) ? formatDistanceToNow(date, { addSuffix: true }) : 'Invalid Date';
        } catch { return 'Format Error'; }
   };

    const formatExpiryForInput = (isoString: string | null | undefined): string => {
        if (!isoString) return '';
        try {
            const date = parseISO(isoString);
            return (isValidDate(date) && !isNaN(date.getTime())) ? formatISO(date).substring(0, 19) + 'Z' : '';
        } catch { return ''; }
    };

    const getDeviceName = (deviceId: string | null) => {
        if (!deviceId) return 'N/A';
        const device = deviceConfigs.find(d => d.deviceId === deviceId);
        return device ? device.name : `Unknown (${deviceId.substring(0,6)}...)`;
    };


  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-start p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary/50">
       <div className="flex justify-between items-center w-full mb-6">
            <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
             <Button variant="outline" size="sm" onClick={fetchData} disabled={loadingData || isPending}>
                <RefreshCw className={`h-4 w-4 ${(loadingData || isPending) ? 'animate-spin' : ''}`} />
                <span className="ml-2 hidden sm:inline">Refresh Data</span>
             </Button>
       </div>

        <Tabs defaultValue="codes" className="w-full">
            <TabsList className="grid w-full grid-cols-3 mb-6"> {/* Updated for 3 tabs */}
                <TabsTrigger value="codes">Access Codes</TabsTrigger>
                <TabsTrigger value="generate">Generate Code</TabsTrigger>
                <TabsTrigger value="devices">ControlD Devices</TabsTrigger> {/* New Tab */}
            </TabsList>

            {/* Access Codes Tab */}
            <TabsContent value="codes">
                 <Card className="w-full shadow-lg rounded-xl border border-border">
                     <CardHeader>
                         <CardTitle>Access Codes ({accessCodes.length})</CardTitle>
                         <CardDescription>Manage access codes. Newest first. Expired codes are auto-cleaned.</CardDescription>
                     </CardHeader>
                     <CardContent>
                          {(loadingData || isPending) && accessCodes.length === 0 ? (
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
                                     <TableHead>Authorized IP</TableHead>
                                     <TableHead>On Device</TableHead> {/* New Column */}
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
                                             if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime())) isExpired = isBefore(expiresAtDate, new Date());
                                         } catch {}
                                     }
                                     const isActiveAndNotExpired = code.isActive && !isExpired;
                                     const isProcessingThis = processingId === code.id && isPending;

                                     return (
                                         <TableRow key={code.id} className={isProcessingThis ? 'opacity-50 pointer-events-none' : ''}>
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
                                             <TableCell className="font-mono text-xs">{code.authorizedIp || '-'}</TableCell>
                                             <TableCell className="text-xs">{getDeviceName(code.authorizedOnDeviceId)}</TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.lastAuthorizedAt)}>
                                                {formatRelativeTimestamp(code.lastAuthorizedAt)}
                                             </TableCell>
                                             <TableCell className="max-w-[150px] truncate text-xs" title={code.notes || undefined}>{code.notes || '-'}</TableCell>
                                             <TableCell className="text-right space-x-1 whitespace-nowrap">
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-blue-600" onClick={() => handleOpenRenewModal(code)} disabled={isProcessingThis || isPending} title="Renew Code"><CalendarPlus className="h-4 w-4" /></Button>
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenEditCodeModal(code)} disabled={isProcessingThis || isPending} title="Edit Code"><Pencil className="h-4 w-4" /></Button>
                                                  {code.authorizedIp && <Button variant="ghost" size="icon" className="h-6 w-6 text-orange-500" onClick={() => handleClearIp(code.id)} disabled={isProcessingThis || isPending} title="Clear Authorized IP"><WifiOff className="h-4 w-4" /></Button>}
                                                  <Button variant="ghost" size="icon" className={`h-6 w-6 ${code.isActive && !isExpired ? 'text-red-600' : 'text-green-600'}`} onClick={() => handleToggleCodeStatus(code)} disabled={isProcessingThis || isPending} title={code.isActive ? "Deactivate" : "Reactivate"}>{code.isActive && !isExpired ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}</Button>
                                                  <AlertDialog>
                                                      <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending} title="Delete Code" onClick={() => setDeletingCode(code)}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                                                      {/* AlertDialogContent for delete code is below */}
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
                    <CardHeader><CardTitle>Generate New Access Code</CardTitle><CardDescription>Create a new, active code.</CardDescription></CardHeader>
                    <CardContent>
                         <Form {...generateCodeForm}>
                            <form onSubmit={generateCodeForm.handleSubmit(handleGenerateCode)} className="space-y-6">
                                <FormField control={generateCodeForm.control} name="validityDays" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Validity (Days)</FormLabel>
                                        <FormControl><Input type="number" min="0" {...field} disabled={isPending} /></FormControl>
                                        <p className="text-xs text-muted-foreground">0 for unlimited.</p><FormMessage />
                                    </FormItem> )} />
                                <FormField control={generateCodeForm.control} name="notes" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Notes (Optional)</FormLabel>
                                        <FormControl><Textarea placeholder="e.g., User reference" {...field} rows={3} disabled={isPending} /></FormControl>
                                        <FormMessage />
                                    </FormItem> )} />
                                 <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isPending}>
                                    {isPending && processingId !== 'generate' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />} Generate Code
                                </Button>
                            </form>
                         </Form>
                         {generatedCode && (
                            <div className="mt-6 p-4 border rounded-md bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700">
                                <p className="text-sm font-medium text-green-800 dark:text-green-200">Generated Active Code:</p>
                                <div className="flex items-center justify-between mt-1">
                                    <code className="text-lg font-mono font-semibold text-green-900 dark:text-green-100">{generatedCode}</code>
                                    <Button variant="ghost" size="sm" onClick={() => copyToClipboard(generatedCode)}><Copy className="h-4 w-4" /></Button>
                                </div>
                            </div>
                         )}
                    </CardContent>
                </Card>
            </TabsContent>

            {/* ControlD Devices Tab - New */}
            <TabsContent value="devices">
                <Card className="w-full shadow-lg rounded-xl border border-border">
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <div>
                                <CardTitle>ControlD Device Configurations ({deviceConfigs.length})</CardTitle>
                                <CardDescription>Manage named ControlD Device IDs for user selection.</CardDescription>
                            </div>
                            <Button onClick={() => handleOpenDeviceModal(null)} disabled={isPending}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Device
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {(loadingData || isPending) && deviceConfigs.length === 0 ? (
                             <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
                        ) : deviceConfigs.length === 0 ? (
                            <p className="text-center text-muted-foreground py-8">No device configurations found. Add one to allow users to activate IPs.</p>
                        ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>ControlD Device ID</TableHead>
                                    <TableHead>Created</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {deviceConfigs.map((device) => {
                                    const isProcessingThis = processingId === device.id && isPending;
                                    return (
                                    <TableRow key={device.id} className={isProcessingThis ? 'opacity-50 pointer-events-none' : ''}>
                                        <TableCell>{device.name}</TableCell>
                                        <TableCell className="font-mono text-xs">{device.deviceId}</TableCell>
                                        <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(device.createdAt)}>{formatRelativeTimestamp(device.createdAt)}</TableCell>
                                        <TableCell className="text-right space-x-1">
                                            <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenDeviceModal(device)} disabled={isProcessingThis || isPending} title="Edit Device Name"><Edit3 className="h-4 w-4" /></Button>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending} title="Delete Device" onClick={() => setDeletingDevice(device)}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                                                {/* AlertDialogContent for delete device is below */}
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                )})}
                            </TableBody>
                        </Table>
                        )}
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>

         {/* Edit Code Modal */}
         <Dialog open={isEditCodeModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsEditCodeModalOpen(isOpen); if (!isOpen) setEditingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                 <DialogHeader><DialogTitle>Edit Code: {editingCode?.code}</DialogTitle><DialogDescription>Modify expiry and notes. Click save.</DialogDescription></DialogHeader>
                {editingCode && ( <Form {...editCodeForm}><form onSubmit={editCodeForm.handleSubmit(handleUpdateCode)} className="grid gap-4 py-4">
                    <FormField control={editCodeForm.control} name="expiresAt" render={({ field }) => ( <FormItem><FormLabel>Expires At</FormLabel><FormControl><Input type="text" placeholder="YYYY-MM-DDTHH:mm:ss.sssZ or empty" {...field} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <FormField control={editCodeForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea placeholder="Admin notes..." {...field} rows={3} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending && processingId === editingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Save</Button></DialogFooter>
                </form></Form> )}
             </DialogContent>
         </Dialog>

         {/* Renew Code Modal */}
         <Dialog open={isRenewModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsRenewModalOpen(isOpen); if (!isOpen) setRenewingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader><DialogTitle>Renew Code: {renewingCode?.code}</DialogTitle><DialogDescription>Extend validity. Code will be activated.</DialogDescription></DialogHeader>
                {renewingCode && ( <Form {...renewCodeForm}><form onSubmit={renewCodeForm.handleSubmit(handleRenewCode)} className="grid gap-4 py-4">
                    <FormField control={renewCodeForm.control} name="renewalDays" render={({ field }) => ( <FormItem><FormLabel>Add Days</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending} /></FormControl><FormDescription>Current expiry: {renewingCode.expiresAt ? formatTimestamp(renewingCode.expiresAt) : 'Never'}</FormDescription><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending && processingId === renewingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <CalendarPlus className="mr-2 h-4 w-4" />}Renew</Button></DialogFooter>
                </form></Form> )}
            </DialogContent>
         </Dialog>

        {/* Delete Code Confirmation Dialog */}
         <AlertDialog open={!!deletingCode} onOpenChange={(isOpen) => { if (!isPending) setDeletingCode(isOpen ? deletingCode : null); }}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete code <span className="font-bold">{deletingCode?.code}</span>? Authorized IP (if any) will be removed from ControlD. Cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel onClick={() => setDeletingCode(null)} disabled={isPending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteCodeConfirmation} disabled={isPending}>{isPending && processingId === deletingCode?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Delete Code</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        {/* Add/Edit Device Config Modal */}
        <Dialog open={isDeviceModalOpen} onOpenChange={(isOpen) => { if(!isPending) { setIsDeviceModalOpen(isOpen); if (!isOpen) setEditingDevice(null); }}}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{editingDevice ? 'Edit Device Configuration' : 'Add New Device Configuration'}</DialogTitle>
                    <DialogDescription>{editingDevice ? `Update the name for ${editingDevice.deviceId}. Device ID cannot be changed.` : 'Add a new ControlD device profile.'}</DialogDescription>
                </DialogHeader>
                <Form {...deviceConfigForm}>
                    <form onSubmit={deviceConfigForm.handleSubmit(handleSaveDeviceConfig)} className="space-y-4 py-4">
                        <FormField control={deviceConfigForm.control} name="name" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Device Name</FormLabel>
                                <FormControl><Input placeholder="e.g., AT&T Fiber, Gaming Profile" {...field} disabled={isPending} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={deviceConfigForm.control} name="deviceId" render={({ field }) => (
                            <FormItem>
                                <FormLabel>ControlD Device ID</FormLabel>
                                <FormControl><Input placeholder="ControlD's unique device_id string" {...field} disabled={isPending || !!editingDevice} /></FormControl>
                                {!!editingDevice && <FormDescription className="text-xs">Device ID cannot be changed after creation.</FormDescription>}
                                <FormMessage />
                            </FormItem>
                        )} />
                        <DialogFooter>
                            <DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose>
                            <Button type="submit" disabled={isPending}>{isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (editingDevice ? 'Save Changes' : 'Add Device')}</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>

        {/* Delete Device Config Confirmation Dialog */}
        <AlertDialog open={!!deletingDevice} onOpenChange={(isOpen) => { if (!isPending) setDeletingDevice(isOpen ? deletingDevice : null); }}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Device Deletion</AlertDialogTitle>
                    <AlertDialogDescription>
                        Delete device configuration "<span className="font-bold">{deletingDevice?.name}</span>" (ID: {deletingDevice?.deviceId})?
                        This action cannot be undone. Ensure no access codes rely on this device if you proceed.
                        (Note: This will only delete the configuration from this system, not from ControlD itself).
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => setDeletingDevice(null)} disabled={isPending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteDeviceConfirmation} disabled={isPending}>
                        {isPending && processingId === deletingDevice?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                        Yes, Delete Device Config
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
     </main>
  );
}

    