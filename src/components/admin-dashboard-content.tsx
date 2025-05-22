
'use client';

import type { AccessCodeData, DeviceConfig, AuthorizedIpInfo } from '@/app/actions';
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
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Copy, PlusCircle, RefreshCw, PowerOff, Power, Pencil, Trash2, AlertTriangle, CalendarPlus, Edit3, WifiOff, Server, ListChecks } from 'lucide-react';
import { formatDistanceToNow, format, isBefore, parseISO, isValid as isValidDate, formatISO, addDays, isFuture } from 'date-fns';
import {
    getAccessCodesAction,
    generateAccessCodeAction,
    deactivateAccessCodeAction,
    reactivateAccessCodeAction,
    updateAccessCodeAction,
    clearAuthorizedIpForCodeAction,
    deleteAccessCodeAction,
    renewAccessCodeAction,
    getDeviceConfigsAction,
    addDeviceConfigAction,
    updateDeviceConfigAction,
    deleteDeviceConfigAction,
} from '@/app/actions';
import { ScrollArea } from '@/components/ui/scroll-area';


const ipAddressRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;

const generateCodeSchema = z.object({
  validityDays: z.coerce.number().min(0, { message: 'Validity must be 0 (unlimited) or more days.' }),
  ipLimit: z.coerce.number().min(1, { message: 'IP limit must be at least 1.'}),
  notes: z.string().optional(),
});

const editCodeSchema = z.object({
  expiresAt: z.string().refine(val => {
      if (val === '') return true; 
      try { const date = parseISO(val); return isValidDate(date) && !isNaN(date.getTime()); } catch { return false; }
  }, { message: "Invalid date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or empty for unlimited" }),
  ipLimit: z.coerce.number().min(1, { message: 'IP limit must be at least 1.'}),
  notes: z.string().optional(),
});

const renewCodeSchema = z.object({
    renewalDays: z.coerce.number().min(1, { message: 'Renewal period must be at least 1 day.' }),
});

const deviceConfigSchema = z.object({
    name: z.string().min(1, { message: "Device name is required."}).max(50, {message: "Name too long"}),
    deviceId: z.string().min(10, {message: "ControlD Device ID seems too short."}).regex(/^[a-zA-Z0-9]+$/, {message: "Device ID should be alphanumeric."}),
    primaryDns: z.string().regex(ipAddressRegex, { message: "Primary DNS must be a valid IP address."}),
    secondaryDns: z.string().regex(ipAddressRegex, { message: "Secondary DNS must be a valid IP address."}),
});


export default function AdminDashboardContent() {
  const { toast } = useToast();
  const [accessCodes, setAccessCodes] = useState<AccessCodeData[]>([]);
  const [deviceConfigs, setDeviceConfigs] = useState<DeviceConfig[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState<AccessCodeData | null>(null);
  const [isEditCodeModalOpen, setIsEditCodeModalOpen] = useState(false);
  const [renewingCode, setRenewingCode] = useState<AccessCodeData | null>(null);
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [deletingCode, setDeletingCode] = useState<AccessCodeData | null>(null);

  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DeviceConfig | null>(null);
  const [deletingDevice, setDeletingDevice] = useState<DeviceConfig | null>(null);

  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({ resolver: zodResolver(generateCodeSchema), defaultValues: { validityDays: 30, ipLimit: 1, notes: '' } });
  const editCodeForm = useForm<z.infer<typeof editCodeSchema>>();
  const renewCodeForm = useForm<z.infer<typeof renewCodeSchema>>({ defaultValues: { renewalDays: 1 } }); // Changed default to 1
  const deviceConfigForm = useForm<z.infer<typeof deviceConfigSchema>>();

  const fetchData = async () => {
    setLoadingData(true);
    setGeneratedCode(null);
    try {
        const [codesResult, devicesResult] = await Promise.all([ getAccessCodesAction(), getDeviceConfigsAction() ]);
        if (codesResult.success) setAccessCodes(codesResult.codes);
        else toast({ title: 'Error Codes', description: codesResult.message || 'Failed to load access codes.', variant: 'destructive' });
        if (devicesResult.success) setDeviceConfigs(devicesResult.devices);
        else toast({ title: 'Error Devices', description: devicesResult.message || 'Failed to load device configurations.', variant: 'destructive' });
    } catch (error) { toast({ title: 'Error', description: 'An unexpected error occurred while fetching data.', variant: 'destructive' });
    } finally { setLoadingData(false); }
  };
  useEffect(() => { fetchData(); }, [toast]); // Added toast to dependency array

  const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
    startTransition(async () => {
        setGeneratedCode(null);
        setProcessingId('generate');
        const result = await generateAccessCodeAction(values.validityDays, values.ipLimit, values.notes);
        if (result.success && result.accessCode) {
            toast({ title: 'Success', description: result.message });
            setGeneratedCode(result.accessCode);
            generateCodeForm.reset();
            await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
    });
  };

  const handleToggleCodeStatus = async (code: AccessCodeData) => {
    startTransition(async () => {
        setProcessingId(code.id);
        const action = code.isActive ? deactivateAccessCodeAction : reactivateAccessCodeAction;
        const result = await action(code.id);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
    });
  };

  const handleOpenEditCodeModal = (code: AccessCodeData) => {
    setEditingCode(code);
    editCodeForm.reset({ 
        expiresAt: formatExpiryForInput(code.expiresAt), 
        ipLimit: code.ipLimit, 
        notes: code.notes || '' 
    });
    setIsEditCodeModalOpen(true);
  };

  const handleUpdateCode = async (values: z.infer<typeof editCodeSchema>) => {
    if (!editingCode) return;
    startTransition(async () => {
        setProcessingId(editingCode.id);
        setIsEditCodeModalOpen(false);
        const result = await updateAccessCodeAction(editingCode.id, values);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null); setEditingCode(null);
    });
  };

  const handleOpenRenewModal = (code: AccessCodeData) => {
    setRenewingCode(code);
    renewCodeForm.reset({ renewalDays: 1 }); // Ensure reset also uses 1
    setIsRenewModalOpen(true);
  };

  const handleRenewCode = async (values: z.infer<typeof renewCodeSchema>) => {
    if (!renewingCode) return;
    startTransition(async () => {
        setProcessingId(renewingCode.id);
        setIsRenewModalOpen(false);
        const result = await renewAccessCodeAction(renewingCode.id, values.renewalDays);
        if (result.success) { toast({ title: 'Success', description: `${result.message} New expiry: ${result.newExpiryDate ? formatTimestamp(result.newExpiryDate) : 'Never'}`}); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null); setRenewingCode(null);
    });
  };

  const handleClearAllIps = async (codeId: string) => {
    startTransition(async () => {
        setProcessingId(codeId);
        const result = await clearAuthorizedIpForCodeAction(codeId);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
    });
  };

  const handleDeleteCodeConfirmation = async () => {
    if (!deletingCode) return;
    startTransition(async () => {
        setProcessingId(deletingCode.id);
        const result = await deleteAccessCodeAction(deletingCode.id);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingCode(null); setProcessingId(null);
    });
  };

  const handleOpenDeviceModal = (device: DeviceConfig | null) => {
    setEditingDevice(device);
    deviceConfigForm.reset(device ? { name: device.name, deviceId: device.deviceId, primaryDns: device.primaryDns || '', secondaryDns: device.secondaryDns || '' } : { name: '', deviceId: '', primaryDns: '', secondaryDns: '' });
    setIsDeviceModalOpen(true);
  };

  const handleSaveDeviceConfig = async (values: z.infer<typeof deviceConfigSchema>) => {
    startTransition(async () => {
        setIsDeviceModalOpen(false);
        const result = editingDevice
            ? await updateDeviceConfigAction(editingDevice.id, {
                name: values.name,
                primaryDns: values.primaryDns, 
                secondaryDns: values.secondaryDns,
              })
            : await addDeviceConfigAction(values.name, values.deviceId, values.primaryDns, values.secondaryDns);

        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setEditingDevice(null);
    });
  };

   const handleDeleteDeviceConfirmation = async () => {
    if (!deletingDevice) return;
    startTransition(async () => {
        const result = await deleteDeviceConfigAction(deletingDevice.id);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingDevice(null);
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
      .then(() => toast({ title: 'Copied!', description: `${text} copied.`, variant: 'default' }))
      .catch(() => toast({ title: 'Error', description: 'Failed to copy.', variant: 'destructive' }));
  };

   const formatTimestamp = (isoString: string | null): string => {
       if (!isoString) return '-';
       try { const date = parseISO(isoString); return (isValidDate(date) && !isNaN(date.getTime())) ? format(date, 'PPpp') : 'Invalid Date';
       } catch { return 'Format Error'; }
   };
   const formatRelativeTimestamp = (isoString: string | null): string => {
        if (!isoString) return '-';
        try { const date = parseISO(isoString); return (isValidDate(date) && !isNaN(date.getTime())) ? formatDistanceToNow(date, { addSuffix: true }) : 'Invalid Date';
        } catch { return 'Format Error'; }
   };
    const formatExpiryForInput = (isoString: string | null | undefined): string => {
        if (!isoString) return '';
        try { const date = parseISO(isoString); return (isValidDate(date) && !isNaN(date.getTime())) ? formatISO(date).substring(0, 19) + 'Z' : '';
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
            <TabsList className="grid w-full grid-cols-3 mb-6">
                <TabsTrigger value="codes">Access Codes</TabsTrigger>
                <TabsTrigger value="generate">Generate Code</TabsTrigger>
                <TabsTrigger value="devices">ControlD Devices</TabsTrigger>
            </TabsList>

            <TabsContent value="codes">
                 <Card className="w-full shadow-lg rounded-xl border border-border">
                     <CardHeader><CardTitle>Access Codes ({accessCodes.length})</CardTitle><CardDescription>Manage access codes. Newest first. Expired codes are auto-cleaned.</CardDescription></CardHeader>
                     <CardContent>
                          {(loadingData || isPending) && accessCodes.length === 0 ? ( <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
                         ) : accessCodes.length === 0 ? ( <p className="text-center text-muted-foreground py-8">No access codes found.</p>
                         ) : (
                         <ScrollArea className="h-[600px] w-full"> {/* Added ScrollArea */}
                         <Table>
                             <TableHeader><TableRow>
                                 <TableHead>Code</TableHead><TableHead>Status</TableHead><TableHead>IP Limit</TableHead>
                                 <TableHead>Authorized IPs ({`IP (Device) - Since`})</TableHead>
                                 <TableHead>Created</TableHead><TableHead>Expires</TableHead>
                                 <TableHead>Last Used/Mod.</TableHead>
                                 <TableHead>Notes</TableHead><TableHead className="text-right">Actions</TableHead>
                             </TableRow></TableHeader>
                             <TableBody>
                                 {accessCodes.map((code) => {
                                     let isExpired = false;
                                     if(code.expiresAt) { try { const d = parseISO(code.expiresAt); if (isValidDate(d) && !isNaN(d.getTime())) isExpired = isBefore(d, new Date()); } catch {} }
                                     const isActiveAndNotExpired = code.isActive && !isExpired;
                                     const isProcessingThis = processingId === code.id && isPending;
                                     return (
                                         <TableRow key={code.id} className={isProcessingThis ? 'opacity-50 pointer-events-none' : ''}>
                                             <TableCell className="font-mono"><span className="cursor-pointer flex items-center" onClick={() => copyToClipboard(code.code)}>{code.code} <Copy className="ml-1 h-3 w-3 text-muted-foreground"/></span></TableCell>
                                             <TableCell><Badge variant={isActiveAndNotExpired ? 'default' : (isExpired ? 'destructive' : 'secondary')}>{isActiveAndNotExpired ? 'Active' : (isExpired ? 'Expired' : 'Inactive')}</Badge></TableCell>
                                             <TableCell className="text-center">{code.authorizedIps.length} / {code.ipLimit}</TableCell>
                                             <TableCell className="text-xs max-w-[300px]">
                                                {code.authorizedIps.length > 0 ? (
                                                    <ScrollArea className="h-[60px] pr-2">
                                                    <ul className="list-none p-0 m-0 space-y-1">
                                                        {code.authorizedIps.slice().sort((a,b) => new Date(b.authorizedAt).getTime() - new Date(a.authorizedAt).getTime()).map(authIp => ( // Sort newest first for display
                                                            <li key={authIp.ip + authIp.deviceId} className="font-mono truncate" title={`${authIp.ip} on ${getDeviceName(authIp.deviceId)} (Authorized: ${formatTimestamp(authIp.authorizedAt)})`}>
                                                                {authIp.ip} ({getDeviceName(authIp.deviceId).substring(0,15)+(getDeviceName(authIp.deviceId).length > 15 ? '...' : '')})
                                                            </li>
                                                        ))}
                                                    </ul>
                                                    </ScrollArea>
                                                ) : '-'}
                                             </TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.createdAt)}>{formatRelativeTimestamp(code.createdAt)}</TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.expiresAt)}>{code.expiresAt ? formatRelativeTimestamp(code.expiresAt) : 'Never'}{isExpired && <span className="text-destructive ml-1">(Expired)</span>}</TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.lastAuthorizedAt)}>{formatRelativeTimestamp(code.lastAuthorizedAt)}</TableCell>
                                             <TableCell className="max-w-[150px] truncate text-xs" title={code.notes || undefined}>{code.notes || '-'}</TableCell>
                                             <TableCell className="text-right space-x-1 whitespace-nowrap">
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-blue-600" onClick={() => handleOpenRenewModal(code)} disabled={isProcessingThis || isPending} title="Renew Code"><CalendarPlus className="h-4 w-4" /></Button>
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenEditCodeModal(code)} disabled={isProcessingThis || isPending} title="Edit Code"><Pencil className="h-4 w-4" /></Button>
                                                  {code.authorizedIps.length > 0 && <Button variant="ghost" size="icon" className="h-6 w-6 text-orange-500" onClick={() => handleClearAllIps(code.id)} disabled={isProcessingThis || isPending} title="Clear All Authorized IPs"><WifiOff className="h-4 w-4" /></Button>}
                                                  <Button variant="ghost" size="icon" className={`h-6 w-6 ${code.isActive && !isExpired ? 'text-red-600' : 'text-green-600'}`} onClick={() => handleToggleCodeStatus(code)} disabled={isProcessingThis || isPending} title={code.isActive ? "Deactivate" : "Reactivate"}>{code.isActive && !isExpired ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}</Button>
                                                  <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending} title="Delete Code" onClick={() => setDeletingCode(code)}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger></AlertDialog>
                                             </TableCell>
                                         </TableRow>
                                     );
                                 })}
                             </TableBody>
                         </Table>
                         </ScrollArea> 
                          )}
                     </CardContent>
                 </Card>
             </TabsContent>

            <TabsContent value="generate">
                <Card className="w-full max-w-md mx-auto shadow-lg rounded-xl border border-border">
                    <CardHeader><CardTitle>Generate New Access Code</CardTitle><CardDescription>Create a new, active code.</CardDescription></CardHeader>
                    <CardContent>
                         <Form {...generateCodeForm}><form onSubmit={generateCodeForm.handleSubmit(handleGenerateCode)} className="space-y-6">
                            <FormField control={generateCodeForm.control} name="validityDays" render={({ field }) => ( <FormItem><FormLabel>Validity (Days)</FormLabel><FormControl><Input type="number" min="0" {...field} disabled={isPending} /></FormControl><FormDescription>0 for unlimited.</FormDescription><FormMessage /></FormItem> )} />
                            <FormField control={generateCodeForm.control} name="ipLimit" render={({ field }) => ( <FormItem><FormLabel>Max Authorized IPs</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending} /></FormControl><FormDescription>Number of simultaneous IPs allowed.</FormDescription><FormMessage /></FormItem> )} />
                            <FormField control={generateCodeForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes (Optional)</FormLabel><FormControl><Textarea placeholder="e.g., User reference" {...field} rows={3} disabled={isPending} /></FormControl><FormMessage /></FormItem> )} />
                            <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isPending || processingId === 'generate'}>{isPending && processingId === 'generate' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />} Generate Code</Button>
                         </form></Form>
                         {generatedCode && ( <div className="mt-6 p-4 border rounded-md bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700">
                            <p className="text-sm font-medium text-green-800 dark:text-green-200">Generated Active Code:</p>
                            <div className="flex items-center justify-between mt-1"><code className="text-lg font-mono font-semibold text-green-900 dark:text-green-100">{generatedCode}</code><Button variant="ghost" size="sm" onClick={() => copyToClipboard(generatedCode)}><Copy className="h-4 w-4" /></Button></div>
                         </div> )}
                    </CardContent>
                </Card>
            </TabsContent>

            <TabsContent value="devices">
                <Card className="w-full shadow-lg rounded-xl border border-border">
                    <CardHeader><div className="flex justify-between items-center"><div><CardTitle>ControlD Device Configurations ({deviceConfigs.length})</CardTitle><CardDescription>Manage named ControlD Device IDs and their DNS servers.</CardDescription></div><Button onClick={() => handleOpenDeviceModal(null)} disabled={isPending}><PlusCircle className="mr-2 h-4 w-4" /> Add Device</Button></div></CardHeader>
                    <CardContent>
                        {(loadingData || isPending) && deviceConfigs.length === 0 ? ( <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
                        ) : deviceConfigs.length === 0 ? ( <p className="text-center text-muted-foreground py-8">No device configurations found. Add one to allow users to activate IPs.</p>
                        ) : (
                        <Table>
                            <TableHeader><TableRow>
                                <TableHead>Name</TableHead><TableHead>ControlD Device ID</TableHead><TableHead>Primary DNS</TableHead><TableHead>Secondary DNS</TableHead><TableHead>Created</TableHead><TableHead className="text-right">Actions</TableHead>
                            </TableRow></TableHeader>
                            <TableBody>
                                {deviceConfigs.map((device) => {
                                    const isProcessingThis = processingId === device.id && isPending;
                                    return (
                                    <TableRow key={device.id} className={isProcessingThis ? 'opacity-50 pointer-events-none' : ''}>
                                        <TableCell>{device.name}</TableCell>
                                        <TableCell className="font-mono text-xs">{device.deviceId}</TableCell>
                                        <TableCell className="font-mono text-xs">{device.primaryDns || '-'}</TableCell>
                                        <TableCell className="font-mono text-xs">{device.secondaryDns || '-'}</TableCell>
                                        <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(device.createdAt)}>{formatRelativeTimestamp(device.createdAt)}</TableCell>
                                        <TableCell className="text-right space-x-1">
                                            <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenDeviceModal(device)} disabled={isProcessingThis || isPending} title="Edit Device"><Edit3 className="h-4 w-4" /></Button>
                                            <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending} title="Delete Device" onClick={() => setDeletingDevice(device)}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger></AlertDialog>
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

         <Dialog open={isEditCodeModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsEditCodeModalOpen(isOpen); if (!isOpen) setEditingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                 <DialogHeader><DialogTitle>Edit Code: {editingCode?.code}</DialogTitle><DialogDescription>Modify expiry, IP limit, and notes. Click save.</DialogDescription></DialogHeader>
                {editingCode && ( <Form {...editCodeForm}><form onSubmit={editCodeForm.handleSubmit(handleUpdateCode)} className="grid gap-4 py-4">
                    <FormField control={editCodeForm.control} name="expiresAt" render={({ field }) => ( <FormItem><FormLabel>Expires At</FormLabel><FormControl><Input type="text" placeholder="YYYY-MM-DDTHH:mm:ss.sssZ or empty" {...field} disabled={isPending} /></FormControl><FormDescription>Leave empty for unlimited.</FormDescription><FormMessage /></FormItem> )}/>
                    <FormField control={editCodeForm.control} name="ipLimit" render={({ field }) => ( <FormItem><FormLabel>Max Authorized IPs</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending} /></FormControl><FormDescription>Number of simultaneous IPs allowed.</FormDescription><FormMessage /></FormItem> )} />
                    <FormField control={editCodeForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea placeholder="Admin notes..." {...field} rows={3} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending && processingId === editingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Save</Button></DialogFooter>
                </form></Form> )}
             </DialogContent>
         </Dialog>

         <Dialog open={isRenewModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsRenewModalOpen(isOpen); if (!isOpen) setRenewingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader><DialogTitle>Renew Code: {renewingCode?.code}</DialogTitle><DialogDescription>Extend validity. Code will be activated.</DialogDescription></DialogHeader>
                {renewingCode && ( <Form {...renewCodeForm}><form onSubmit={renewCodeForm.handleSubmit(handleRenewCode)} className="grid gap-4 py-4">
                    <FormField control={renewCodeForm.control} name="renewalDays" render={({ field }) => ( <FormItem><FormLabel>Add Days</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending} /></FormControl><FormDescription>Current expiry: {renewingCode.expiresAt ? formatTimestamp(renewingCode.expiresAt) : 'Never'}</FormDescription><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending && processingId === renewingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <CalendarPlus className="mr-2 h-4 w-4" />}Renew</Button></DialogFooter>
                </form></Form> )}
            </DialogContent>
         </Dialog>

         <AlertDialog open={!!deletingCode} onOpenChange={(isOpen) => { if (!isPending) setDeletingCode(isOpen ? deletingCode : null); }}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete code <span className="font-bold">{deletingCode?.code}</span>? All its authorized IPs will be removed from ControlD. This action cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel onClick={() => setDeletingCode(null)} disabled={isPending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteCodeConfirmation} disabled={isPending}>{isPending && processingId === deletingCode?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Delete Code</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        <Dialog open={isDeviceModalOpen} onOpenChange={(isOpen) => { if(!isPending) { setIsDeviceModalOpen(isOpen); if (!isOpen) setEditingDevice(null); }}}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>{editingDevice ? 'Edit Device Configuration' : 'Add New Device Configuration'}</DialogTitle>
                    <DialogDescription>{editingDevice ? `Update details for ${editingDevice.name}. Device ID cannot be changed.` : 'Add a new ControlD device profile and its DNS servers.'}</DialogDescription>
                </DialogHeader>
                <Form {...deviceConfigForm}><form onSubmit={deviceConfigForm.handleSubmit(handleSaveDeviceConfig)} className="space-y-4 py-4">
                    <FormField control={deviceConfigForm.control} name="name" render={({ field }) => ( <FormItem><FormLabel>Device Name</FormLabel><FormControl><Input placeholder="e.g., AT&T Fiber, Gaming Profile" {...field} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <FormField control={deviceConfigForm.control} name="deviceId" render={({ field }) => ( <FormItem><FormLabel>ControlD Device ID</FormLabel><FormControl><Input placeholder="ControlD's unique device_id string" {...field} disabled={isPending || !!editingDevice} /></FormControl>{!!editingDevice && <FormDescription className="text-xs">Device ID cannot be changed after creation.</FormDescription>}<FormMessage /></FormItem> )}/>
                    <FormField control={deviceConfigForm.control} name="primaryDns" render={({ field }) => ( <FormItem><FormLabel>Primary DNS</FormLabel><FormControl><Input placeholder="e.g., 76.76.2.113" {...field} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <FormField control={deviceConfigForm.control} name="secondaryDns" render={({ field }) => ( <FormItem><FormLabel>Secondary DNS</FormLabel><FormControl><Input placeholder="e.g., 76.76.10.113" {...field} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (editingDevice ? 'Save Changes' : 'Add Device')}</Button></DialogFooter>
                </form></Form>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!deletingDevice} onOpenChange={(isOpen) => { if (!isPending) setDeletingDevice(isOpen ? deletingDevice : null); }}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Device Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete device configuration "<span className="font-bold">{deletingDevice?.name}</span>" (ID: {deletingDevice?.deviceId})? This action cannot be undone. Ensure no access codes rely on this device for active IP authorizations.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel onClick={() => setDeletingDevice(null)} disabled={isPending}>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteDeviceConfirmation} disabled={isPending}>{isPending && processingId === deletingDevice?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Yes, Delete Device Config</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
     </main>
  );
}

    