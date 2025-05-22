'use client';

import type { AccessCodeData, DeviceConfig, AdministratorData, AdminSessionData } from '@/app/actions';
import { useEffect, useState, useTransition } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
} from "@/components/ui/alert-dialog"; // Removed AlertDialogTrigger, will use Button onClick
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Copy, PlusCircle, RefreshCw, PowerOff, Power, Pencil, Trash2, AlertTriangle, CalendarPlus, Edit3, WifiOff, Server, Users, UserPlus, LogOut } from 'lucide-react';
import { formatDistanceToNow, format, isBefore, parseISO, isValid as isValidDate, formatISO } from 'date-fns';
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
    getAdministratorsAction,
    createAdministratorAction,
    updateAdministratorAction,
    deleteAdministratorAction,
} from '@/app/actions';
import { ScrollArea } from '@/components/ui/scroll-area';


const ipAddressRegex = /^(?:[0-9]{1,3}\\.){3}[0-9]{1,3}$/;

const generateCodeSchema = z.object({
  validityValue: z.coerce.number().min(0, { message: 'Duration must be 0 or more.' }),
  validityUnit: z.enum(['days', 'months', 'years']),
  ipLimit: z.coerce.number().min(1, { message: 'IP limit must be at least 1.'}),
  notes: z.string().optional(),
}).refine(data => !(data.validityValue <= 0 && (data.validityUnit === 'months' || data.validityUnit === 'years')), {
    message: "For unlimited duration, use 0 days. Months/Years must be positive.",
    path: ["validityValue"],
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
    renewalValue: z.coerce.number().min(1, { message: 'Renewal period must be at least 1.' }),
    renewalUnit: z.enum(['days', 'months', 'years']),
});

const deviceConfigSchema = z.object({
    name: z.string().min(1, { message: "Device name is required."}).max(50, {message: "Name too long"}),
    deviceId: z.string().min(10, {message: "ControlD Device ID seems too short."}).regex(/^[a-zA-Z0-9]+$/, {message: "Device ID should be alphanumeric."}),
    primaryDns: z.string().regex(ipAddressRegex, { message: "Primary DNS must be a valid IP address."}),
    secondaryDns: z.string().regex(ipAddressRegex, { message: "Secondary DNS must be a valid IP address."}),
});

const adminManagementSchema = z.object({
    username: z.string().min(3, "Username must be at least 3 characters.").max(30, "Username too long."),
    password: z.string().min(6, "Password must be at least 6 characters.").optional(), // Optional for edit, required for create
    maxCodeGenerationDays: z.coerce.number().min(0, "Quota must be 0 or positive.").nullable(),
    maxCodeGenerationCount: z.coerce.number().min(0, "Quota must be 0 or positive.").nullable(),
    isActive: z.boolean().default(true),
    notes: z.string().optional(),
});


interface AdminDashboardContentProps {
  loggedInAdmin: AdminSessionData;
  onLogout: () => void;
}

export default function AdminDashboardContent({ loggedInAdmin, onLogout }: AdminDashboardContentProps) {
  const { toast } = useToast();
  const [accessCodes, setAccessCodes] = useState<AccessCodeData[]>([]);
  const [deviceConfigs, setDeviceConfigs] = useState<DeviceConfig[]>([]);
  const [administrators, setAdministrators] = useState<AdministratorData[]>([]); // For sudo admin to manage others

  const [loadingData, setLoadingData] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState<AccessCodeData | null>(null);
  const [isEditCodeModalOpen, setIsEditCodeModalOpen] = useState(false);
  const [renewingCode, setRenewingCode] = useState<AccessCodeData | null>(null);
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [deletingCode, setDeletingCode] = useState<AccessCodeData | null>(null);
  const [isDeleteCodeAlertOpen, setIsDeleteCodeAlertOpen] = useState(false);


  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DeviceConfig | null>(null);
  const [deletingDevice, setDeletingDevice] = useState<DeviceConfig | null>(null);
  const [isDeleteDeviceAlertOpen, setIsDeleteDeviceAlertOpen] = useState(false);

  // For Admin Management (Sudo only)
  const [isManageAdminModalOpen, setIsManageAdminModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdministratorData | null>(null);
  const [deletingAdmin, setDeletingAdmin] = useState<AdministratorData | null>(null);
  const [isDeleteAdminAlertOpen, setIsDeleteAdminAlertOpen] = useState(false);


  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({ resolver: zodResolver(generateCodeSchema), defaultValues: { validityValue: 1, validityUnit: 'months', ipLimit: 1, notes: '' } });
  const editCodeForm = useForm<z.infer<typeof editCodeSchema>>();
  const renewCodeForm = useForm<z.infer<typeof renewCodeSchema>>({ defaultValues: { renewalValue: 1, renewalUnit: 'days' } });
  const deviceConfigForm = useForm<z.infer<typeof deviceConfigSchema>>();
  const manageAdminForm = useForm<z.infer<typeof adminManagementSchema>>();


  const isSudo = loggedInAdmin.role === 'sudo_env';

  const fetchData = async () => {
    setLoadingData(true);
    setGeneratedCode(null);
    try {
        const [codesResult, devicesResult, adminsResult] = await Promise.all([
            getAccessCodesAction(loggedInAdmin),
            isSudo ? getDeviceConfigsAction() : Promise.resolve({success: true, devices: []}), // Non-sudo don't need devices directly
            isSudo ? getAdministratorsAction(loggedInAdmin) : Promise.resolve({success: true, admins: []})
        ]);

        if (codesResult.success) setAccessCodes(codesResult.codes);
        else toast({ title: 'Error Loading Codes', description: codesResult.message || 'Failed to load access codes.', variant: 'destructive' });

        if (isSudo && devicesResult.success) setDeviceConfigs(devicesResult.devices);
        else if (isSudo && !devicesResult.success) toast({ title: 'Error Loading Devices', description: devicesResult.message || 'Failed to load device configurations.', variant: 'destructive' });

        if (isSudo && adminsResult.success) setAdministrators(adminsResult.admins);
        else if (isSudo && !adminsResult.success) toast({ title: 'Error Loading Admins', description: adminsResult.message || 'Failed to load administrators.', variant: 'destructive' });

    } catch (error) { toast({ title: 'Error', description: 'An unexpected error occurred while fetching data.', variant: 'destructive' });
    } finally { setLoadingData(false); }
  };
  useEffect(() => { fetchData(); }, [loggedInAdmin, toast]);


  const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
    startTransition(async () => {
        setGeneratedCode(null);
        setProcessingId('generate');
        // Quota check for non-sudo admins
        if (loggedInAdmin.role === 'admin') {
            if (loggedInAdmin.maxCodeGenerationCount !== null && loggedInAdmin.currentCodeGenerationCountUsed >= loggedInAdmin.maxCodeGenerationCount) {
                toast({ title: 'Quota Reached', description: 'You have reached your code generation limit.', variant: 'destructive'});
                setProcessingId(null);
                return;
            }
            let daysRequested = 0;
            if (values.validityUnit === 'days') daysRequested = values.validityValue;
            else if (values.validityUnit === 'months') daysRequested = values.validityValue * 30;
            else if (values.validityUnit === 'years') daysRequested = values.validityValue * 365;

            if (loggedInAdmin.maxCodeGenerationDays !== null && (loggedInAdmin.currentCodeGenerationDaysUsed + daysRequested) > loggedInAdmin.maxCodeGenerationDays && daysRequested > 0) {
                 toast({ title: 'Quota Reached', description: `Generating this code would exceed your remaining day quota (${loggedInAdmin.maxCodeGenerationDays - loggedInAdmin.currentCodeGenerationDaysUsed} days).`, variant: 'destructive'});
                 setProcessingId(null);
                 return;
            }
        }

        const result = await generateAccessCodeAction(loggedInAdmin, values.validityValue, values.validityUnit, values.ipLimit, values.notes);
        if (result.success && result.accessCode) {
            toast({ title: 'Success', description: result.message });
            setGeneratedCode(result.accessCode);
            generateCodeForm.reset();
            await fetchData(); // Refetch to update quotas for non-sudo if applicable
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
    });
  };

  const handleToggleCodeStatus = async (code: AccessCodeData) => {
    startTransition(async () => {
        setProcessingId(code.id);
        const action = code.isActive ? deactivateAccessCodeAction : reactivateAccessCodeAction;
        const result = await action(loggedInAdmin, code.id);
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
        const result = await updateAccessCodeAction(loggedInAdmin, editingCode.id, values);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null); setEditingCode(null);
    });
  };

  const handleOpenRenewModal = (code: AccessCodeData) => {
    setRenewingCode(code);
    renewCodeForm.reset({ renewalValue: 1, renewalUnit: 'days' });
    setIsRenewModalOpen(true);
  };

  const handleRenewCode = async (values: z.infer<typeof renewCodeSchema>) => {
    if (!renewingCode) return;
    startTransition(async () => {
        setProcessingId(renewingCode.id);
        setIsRenewModalOpen(false);
        // Quota check for non-sudo admins
         if (loggedInAdmin.role === 'admin') {
            let daysForExtension = 0;
            if (values.renewalUnit === 'days') daysForExtension = values.renewalValue;
            else if (values.renewalUnit === 'months') daysForExtension = values.renewalValue * 30;
            else if (values.renewalUnit === 'years') daysForExtension = values.renewalValue * 365;

            if (loggedInAdmin.maxCodeGenerationDays !== null && (loggedInAdmin.currentCodeGenerationDaysUsed + daysForExtension) > loggedInAdmin.maxCodeGenerationDays) {
                 toast({ title: 'Quota Reached', description: `Renewing this code would exceed your remaining day quota (${loggedInAdmin.maxCodeGenerationDays - loggedInAdmin.currentCodeGenerationDaysUsed} days).`, variant: 'destructive'});
                 setProcessingId(null); setRenewingCode(null);
                 return;
            }
        }

        const result = await renewAccessCodeAction(loggedInAdmin, renewingCode.id, values.renewalValue, values.renewalUnit);
        if (result.success) {
            toast({ title: 'Success', description: `${result.message} New expiry: ${result.newExpiryDate ? formatTimestamp(result.newExpiryDate) : 'Never'}`});
            await fetchData(); // Refetch to update quotas for non-sudo if applicable
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null); setRenewingCode(null);
    });
  };

  const handleClearAllIps = async (codeId: string) => {
    startTransition(async () => {
        setProcessingId(codeId);
        const result = await clearAuthorizedIpForCodeAction(loggedInAdmin, codeId);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setProcessingId(null);
    });
  };

  const handleDeleteCodeConfirmation = async () => {
    if (!deletingCode) return;
    startTransition(async () => {
        setProcessingId(deletingCode.id);
        const result = await deleteAccessCodeAction(loggedInAdmin, deletingCode.id);
        if (result.success) {
            toast({ title: 'Success', description: result.message });
            await fetchData(); // Refetch to update quotas for non-sudo if applicable
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingCode(null); setProcessingId(null); setIsDeleteCodeAlertOpen(false);
    });
  };

  const handleOpenDeviceModal = (device: DeviceConfig | null) => {
    if (!isSudo) return;
    setEditingDevice(device);
    deviceConfigForm.reset(device ? { name: device.name, deviceId: device.deviceId, primaryDns: device.primaryDns || '', secondaryDns: device.secondaryDns || '' } : { name: '', deviceId: '', primaryDns: '', secondaryDns: '' });
    setIsDeviceModalOpen(true);
  };

  const handleSaveDeviceConfig = async (values: z.infer<typeof deviceConfigSchema>) => {
    if (!isSudo) return;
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
    if (!deletingDevice || !isSudo) return;
    startTransition(async () => {
        const result = await deleteDeviceConfigAction(deletingDevice.id);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingDevice(null); setIsDeleteDeviceAlertOpen(false);
    });
  };

  // Admin Management (Sudo Only)
  const handleOpenManageAdminModal = (admin: AdministratorData | null) => {
      if (!isSudo) return;
      setEditingAdmin(admin);
      manageAdminForm.reset(admin ? {
          username: admin.username,
          password: '', // Password field is for setting new password, not displaying old
          maxCodeGenerationDays: admin.maxCodeGenerationDays,
          maxCodeGenerationCount: admin.maxCodeGenerationCount,
          isActive: admin.isActive,
          notes: admin.notes || '',
      } : {
          username: '', password: '', maxCodeGenerationDays: null, maxCodeGenerationCount: null, isActive: true, notes: ''
      });
      setIsManageAdminModalOpen(true);
  };

  const handleSaveAdministrator = async (values: z.infer<typeof adminManagementSchema>) => {
      if (!isSudo) return;
      startTransition(async () => {
          setIsManageAdminModalOpen(false);
          let result;
          if (editingAdmin) { // Update existing admin
              if (!values.password && editingAdmin.username === values.username) { // If password is empty and username unchanged, don't update password
                  const { password, ...updatesWithoutPassword } = values;
                  result = await updateAdministratorAction(loggedInAdmin, editingAdmin.id, updatesWithoutPassword);
              } else if (!values.password && editingAdmin.username !== values.username) {
                  toast({title: "Error", description: "Cannot change username without setting a new password.", variant: "destructive"});
                  setEditingAdmin(null);
                  return;
              }
               else { // Password or username changed
                  result = await updateAdministratorAction(loggedInAdmin, editingAdmin.id, {
                    passwordPlainText: values.password, // Password will be plain text
                    maxCodeGenerationDays: values.maxCodeGenerationDays,
                    maxCodeGenerationCount: values.maxCodeGenerationCount,
                    isActive: values.isActive,
                    notes: values.notes,
                  });
              }
          } else { // Create new admin
              if (!values.password) {
                  toast({title: "Error", description: "Password is required for new administrators.", variant: "destructive"});
                  setEditingAdmin(null);
                  return;
              }
              result = await createAdministratorAction(loggedInAdmin, {
                  username: values.username,
                  passwordPlainText: values.password, // Password will be plain text
                  maxCodeGenerationDays: values.maxCodeGenerationDays,
                  maxCodeGenerationCount: values.maxCodeGenerationCount,
                  notes: values.notes,
              });
          }

          if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
          } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
          setEditingAdmin(null);
      });
  };

  const handleDeleteAdminConfirmation = async () => {
      if (!deletingAdmin || !isSudo) return;
      startTransition(async () => {
          const result = await deleteAdministratorAction(loggedInAdmin, deletingAdmin.id);
          if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
          } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
          setDeletingAdmin(null); setIsDeleteAdminAlertOpen(false);
      });
  };


  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
      .then(() => toast({ title: 'Copied!', description: `${text} copied to clipboard.`, variant: 'default' }))
      .catch(() => toast({ title: 'Error', description: 'Failed to copy to clipboard.', variant: 'destructive' }));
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

  // Quota display for non-sudo admins
  const renderAdminQuotas = () => {
      if (loggedInAdmin.role !== 'admin') return null;
      const codesRemaining = loggedInAdmin.maxCodeGenerationCount === null ? 'Unlimited' : loggedInAdmin.maxCodeGenerationCount - loggedInAdmin.currentCodeGenerationCountUsed;
      const daysRemaining = loggedInAdmin.maxCodeGenerationDays === null ? 'Unlimited' : loggedInAdmin.maxCodeGenerationDays - loggedInAdmin.currentCodeGenerationDaysUsed;

      return (
          <Card className="mb-6 bg-secondary/50 border-border">
              <CardHeader>
                  <CardTitle className="text-lg">Your Quotas</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <p><strong>Codes Remaining:</strong> {codesRemaining} {loggedInAdmin.maxCodeGenerationCount !== null ? `(Used: ${loggedInAdmin.currentCodeGenerationCountUsed}/${loggedInAdmin.maxCodeGenerationCount})` : ''}</p>
                  <p><strong>Days Quota Remaining:</strong> {daysRemaining} {loggedInAdmin.maxCodeGenerationDays !== null ? `(Used: ${loggedInAdmin.currentCodeGenerationDaysUsed}/${loggedInAdmin.maxCodeGenerationDays})` : ''}</p>
              </CardContent>
          </Card>
      );
  };


  const canGenerateCode = () => {
      if (loggedInAdmin.role === 'sudo_env') return true;
      if (loggedInAdmin.role === 'admin') {
          const countLimitHit = loggedInAdmin.maxCodeGenerationCount !== null && loggedInAdmin.currentCodeGenerationCountUsed >= loggedInAdmin.maxCodeGenerationCount;
          
          // For day limit, it's trickier as it depends on the code's duration.
          // We'll do a basic check: if day limit is 0, they can't generate codes with duration.
          const dayLimitEffectivelyHit = loggedInAdmin.maxCodeGenerationDays !== null && loggedInAdmin.currentCodeGenerationDaysUsed >= loggedInAdmin.maxCodeGenerationDays;
          // If day limit is hit, they can only generate 0-day (unlimited) codes if their count limit allows.
          // This logic is mostly handled server-side, but we can disable the form slightly.
          
          return !countLimitHit; // Simplified check for form enablement, server will do precise day check
      }
      return false;
  }


  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-start p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary/50">
       <div className="flex justify-between items-center w-full mb-6">
            <div>
                <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
                <p className="text-sm text-muted-foreground">Logged in as: <span className="font-semibold text-accent">{loggedInAdmin.username}</span> ({loggedInAdmin.role === 'sudo_env' ? 'Sudo Admin' : 'Admin'})</p>
            </div>
            <div className="flex items-center gap-2">
             <Button variant="outline" size="sm" onClick={fetchData} disabled={loadingData || isPending}>
                <RefreshCw className={`h-4 w-4 ${(loadingData || isPending) ? 'animate-spin' : ''}`} />
                <span className="ml-2 hidden sm:inline">Refresh Data</span>
             </Button>
             <Button variant="ghost" size="sm" onClick={onLogout} title="Logout">
                <LogOut className="h-4 w-4" />
                <span className="ml-2 hidden sm:inline">Logout</span>
             </Button>
            </div>
       </div>

        {renderAdminQuotas()}

        <Tabs defaultValue="codes" className="w-full">
            <TabsList className={`grid w-full ${isSudo ? 'grid-cols-4' : 'grid-cols-2'} mb-6`}>
                <TabsTrigger value="codes">Access Codes</TabsTrigger>
                <TabsTrigger value="generate">Generate Code</TabsTrigger>
                {isSudo && <TabsTrigger value="devices">ControlD Devices</TabsTrigger>}
                {isSudo && <TabsTrigger value="admins">Administrators</TabsTrigger>}
            </TabsList>

            <TabsContent value="codes">
                 <Card className="w-full shadow-lg rounded-xl border border-border">
                     <CardHeader><CardTitle>Access Codes ({accessCodes.length})</CardTitle><CardDescription>Manage access codes. Newest first. Expired codes are auto-cleaned.</CardDescription></CardHeader>
                     <CardContent>
                          {(loadingData) && accessCodes.length === 0 ? ( <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
                         ) : accessCodes.length === 0 ? ( <p className="text-center text-muted-foreground py-8">No access codes found.</p>
                         ) : (
                         <ScrollArea className="h-[600px] w-full">
                         <Table>
                             <TableHeader><TableRow>
                                 <TableHead>Code</TableHead><TableHead>Status</TableHead><TableHead>IP Limit</TableHead>
                                 <TableHead>Authorized IPs ({`IP (Profile) - Since`})</TableHead>
                                 <TableHead>Created</TableHead><TableHead>Expires</TableHead>
                                 <TableHead>Last Used/Mod.</TableHead>
                                 {isSudo && <TableHead>Generated By</TableHead>}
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
                                                        {code.authorizedIps.slice().sort((a,b) => new Date(b.authorizedAt).getTime() - new Date(a.authorizedAt).getTime()).map(authIp => (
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
                                             {isSudo && <TableCell className="text-xs">{administrators.find(a => a.id === code.generatedByAdminId)?.username || code.generatedByAdminId}</TableCell>}
                                             <TableCell className="max-w-[150px] truncate text-xs" title={code.notes || undefined}>{code.notes || '-'}</TableCell>
                                             <TableCell className="text-right space-x-1 whitespace-nowrap">
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-blue-600" onClick={() => handleOpenRenewModal(code)} disabled={isProcessingThis || isPending || (loggedInAdmin.role === 'admin' && loggedInAdmin.maxCodeGenerationDays !== null && loggedInAdmin.currentCodeGenerationDaysUsed >= loggedInAdmin.maxCodeGenerationDays)} title="Renew Code"><CalendarPlus className="h-4 w-4" /></Button>
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenEditCodeModal(code)} disabled={isProcessingThis || isPending} title="Edit Code"><Pencil className="h-4 w-4" /></Button>
                                                  {code.authorizedIps.length > 0 && <Button variant="ghost" size="icon" className="h-6 w-6 text-orange-500" onClick={() => handleClearAllIps(code.id)} disabled={isProcessingThis || isPending} title="Clear All Authorized IPs"><WifiOff className="h-4 w-4" /></Button>}
                                                  <Button variant="ghost" size="icon" className={`h-6 w-6 ${code.isActive && !isExpired ? 'text-red-600' : 'text-green-600'}`} onClick={() => handleToggleCodeStatus(code)} disabled={isProcessingThis || isPending} title={code.isActive ? "Deactivate" : "Reactivate"}>{code.isActive && !isExpired ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}</Button>
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending} title="Delete Code" onClick={() => { setDeletingCode(code); setIsDeleteCodeAlertOpen(true);}}><Trash2 className="h-4 w-4" /></Button>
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
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={generateCodeForm.control} name="validityValue" render={({ field }) => ( <FormItem><FormLabel>Duration</FormLabel><FormControl><Input type="number" min="0" {...field} disabled={isPending || !canGenerateCode()} /></FormControl><FormDescription>0 for unlimited (days only).</FormDescription><FormMessage /></FormItem> )} />
                                <FormField control={generateCodeForm.control} name="validityUnit" render={({ field }) => ( <FormItem><FormLabel>Unit</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value} disabled={isPending || !canGenerateCode()}><FormControl><SelectTrigger><SelectValue placeholder="Select unit" /></SelectTrigger></FormControl><SelectContent><SelectItem value="days">Days</SelectItem><SelectItem value="months">Months</SelectItem><SelectItem value="years">Years</SelectItem></SelectContent></Select><FormMessage /></FormItem> )}/>
                            </div>
                            <FormField control={generateCodeForm.control} name="ipLimit" render={({ field }) => ( <FormItem><FormLabel>Max Authorized IPs</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending || !canGenerateCode()} /></FormControl><FormDescription>Simultaneous IPs allowed.</FormDescription><FormMessage /></FormItem> )} />
                            <FormField control={generateCodeForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes (Optional)</FormLabel><FormControl><Textarea placeholder="e.g., User reference" {...field} rows={3} disabled={isPending || !canGenerateCode()} /></FormControl><FormMessage /></FormItem> )} />
                            <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isPending || processingId === 'generate' || !canGenerateCode()}>{isPending && processingId === 'generate' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />} Generate Code</Button>
                            {!canGenerateCode() && <p className="text-sm text-destructive text-center mt-2">Cannot generate code: Quota limit reached.</p>}
                         </form></Form>
                         {generatedCode && ( <div className="mt-6 p-4 border rounded-md bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700">
                            <p className="text-sm font-medium text-green-800 dark:text-green-200">Generated Active Code:</p>
                            <div className="flex items-center justify-between mt-1"><code className="text-lg font-mono font-semibold text-green-900 dark:text-green-100">{generatedCode}</code><Button variant="ghost" size="sm" onClick={() => copyToClipboard(generatedCode)}><Copy className="h-4 w-4" /></Button></div>
                         </div> )}
                    </CardContent>
                </Card>
            </TabsContent>

            {isSudo && <TabsContent value="devices">
                <Card className="w-full shadow-lg rounded-xl border border-border">
                    <CardHeader><div className="flex justify-between items-center"><div><CardTitle>ControlD Device Configurations ({deviceConfigs.length})</CardTitle><CardDescription>Manage named ControlD Device IDs and their DNS servers.</CardDescription></div><Button onClick={() => handleOpenDeviceModal(null)} disabled={isPending}><PlusCircle className="mr-2 h-4 w-4" /> Add Device</Button></div></CardHeader>
                    <CardContent>
                        {(loadingData) && deviceConfigs.length === 0 ? ( <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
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
                                            <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending} title="Delete Device" onClick={() => {setDeletingDevice(device); setIsDeleteDeviceAlertOpen(true);}}><Trash2 className="h-4 w-4" /></Button>
                                        </TableCell>
                                    </TableRow>
                                )})}
                            </TableBody>
                        </Table>
                        )}
                    </CardContent>
                </Card>
            </TabsContent>}

            {isSudo && <TabsContent value="admins">
                <Card className="w-full shadow-lg rounded-xl border border-border">
                    <CardHeader><div className="flex justify-between items-center"><div><CardTitle>Manage Administrators ({administrators.length})</CardTitle><CardDescription>Create and manage non-sudo administrator accounts and their quotas.</CardDescription></div><Button onClick={() => handleOpenManageAdminModal(null)} disabled={isPending}><UserPlus className="mr-2 h-4 w-4" /> Add Administrator</Button></div></CardHeader>
                    <CardContent>
                         {(loadingData) && administrators.length === 0 ? ( <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
                         ) : administrators.length === 0 ? ( <p className="text-center text-muted-foreground py-8">No non-sudo administrators found.</p>
                         ) : (
                            <ScrollArea className="h-[600px] w-full">
                             <Table>
                                 <TableHeader><TableRow>
                                     <TableHead>Username</TableHead><TableHead>Status</TableHead>
                                     <TableHead>Code Count Quota</TableHead><TableHead>Day Quota</TableHead>
                                     <TableHead>Created</TableHead><TableHead>Notes</TableHead>
                                     <TableHead className="text-right">Actions</TableHead>
                                 </TableRow></TableHeader>
                                 <TableBody>
                                     {administrators.map((admin) => {
                                         const isProcessingThis = processingId === admin.id && isPending;
                                         return (
                                             <TableRow key={admin.id} className={isProcessingThis ? 'opacity-50 pointer-events-none' : ''}>
                                                 <TableCell>{admin.username}</TableCell>
                                                 <TableCell><Badge variant={admin.isActive ? 'default' : 'secondary'}>{admin.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                                                 <TableCell>{admin.currentCodeGenerationCountUsed} / {admin.maxCodeGenerationCount === null ? 'Unlimited' : admin.maxCodeGenerationCount}</TableCell>
                                                 <TableCell>{admin.currentCodeGenerationDaysUsed} / {admin.maxCodeGenerationDays === null ? 'Unlimited' : admin.maxCodeGenerationDays}</TableCell>
                                                 <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(admin.createdAt)}>{formatRelativeTimestamp(admin.createdAt)}</TableCell>
                                                 <TableCell className="max-w-[150px] truncate text-xs" title={admin.notes || undefined}>{admin.notes || '-'}</TableCell>
                                                 <TableCell className="text-right space-x-1">
                                                     <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenManageAdminModal(admin)} disabled={isProcessingThis || isPending} title="Edit Admin"><Edit3 className="h-4 w-4" /></Button>
                                                     <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending} title="Delete Admin" onClick={() => {setDeletingAdmin(admin); setIsDeleteAdminAlertOpen(true);}}><Trash2 className="h-4 w-4" /></Button>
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
            </TabsContent>}
        </Tabs>

        {/* Modals and Dialogs */}
         <Dialog open={isEditCodeModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsEditCodeModalOpen(isOpen); if (!isOpen) setEditingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                 <DialogHeader><DialogTitle>Edit Code: {editingCode?.code}</DialogTitle><DialogDescription>Modify expiry, IP limit, and notes. Click save.</DialogDescription></DialogHeader>
                {editingCode && ( <Form {...editCodeForm}><form onSubmit={editCodeForm.handleSubmit(handleUpdateCode)} className="grid gap-4 py-4">
                    { loggedInAdmin.role === 'sudo_env' && // Only sudo can directly edit expiry string. Non-sudo must use Renew.
                        <FormField control={editCodeForm.control} name="expiresAt" render={({ field }) => ( <FormItem><FormLabel>Expires At (Sudo only)</FormLabel><FormControl><Input type="text" placeholder="YYYY-MM-DDTHH:mm:ss.sssZ or empty" {...field} disabled={isPending} /></FormControl><FormDescription>Leave empty for unlimited.</FormDescription><FormMessage /></FormItem> )}/>
                    }
                    <FormField control={editCodeForm.control} name="ipLimit" render={({ field }) => ( <FormItem><FormLabel>Max Authorized IPs</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending} /></FormControl><FormDescription>Simultaneous IPs allowed.</FormDescription><FormMessage /></FormItem> )} />
                    <FormField control={editCodeForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea placeholder="Admin notes..." {...field} rows={3} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending && processingId === editingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Save</Button></DialogFooter>
                </form></Form> )}
             </DialogContent>
         </Dialog>

         <Dialog open={isRenewModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsRenewModalOpen(isOpen); if (!isOpen) setRenewingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader><DialogTitle>Renew Code: {renewingCode?.code}</DialogTitle><DialogDescription>Extend validity. Code will be activated if not already.</DialogDescription></DialogHeader>
                {renewingCode && ( <Form {...renewCodeForm}><form onSubmit={renewCodeForm.handleSubmit(handleRenewCode)} className="grid gap-4 py-4">
                    <div className="grid grid-cols-2 gap-4">
                    <FormField control={renewCodeForm.control} name="renewalValue" render={({ field }) => ( <FormItem><FormLabel>Extend by</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <FormField control={renewCodeForm.control} name="renewalUnit" render={({ field }) => ( <FormItem><FormLabel>Unit</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value} disabled={isPending}><FormControl><SelectTrigger><SelectValue placeholder="Select unit" /></SelectTrigger></FormControl><SelectContent><SelectItem value="days">Days</SelectItem><SelectItem value="months">Months</SelectItem><SelectItem value="years">Years</SelectItem></SelectContent></Select><FormMessage /></FormItem> )}/>
                    </div>
                    <FormDescription>Current expiry: {renewingCode.expiresAt ? formatTimestamp(renewingCode.expiresAt) : 'Never'}</FormDescription>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending || (loggedInAdmin.role === 'admin' && loggedInAdmin.maxCodeGenerationDays !== null && loggedInAdmin.currentCodeGenerationDaysUsed >= loggedInAdmin.maxCodeGenerationDays )}>{isPending && processingId === renewingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <CalendarPlus className="mr-2 h-4 w-4" />}Renew</Button></DialogFooter>
                </form></Form> )}
            </DialogContent>
         </Dialog>

        <AlertDialog open={isDeleteCodeAlertOpen} onOpenChange={setIsDeleteCodeAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete code <span className="font-bold">{deletingCode?.code}</span>? All its authorized IPs will be removed from ControlD. This action cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {setDeletingCode(null); setIsDeleteCodeAlertOpen(false);}} disabled={isPending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteCodeConfirmation} disabled={isPending}>{isPending && processingId === deletingCode?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Delete Code</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        {isSudo && <Dialog open={isDeviceModalOpen} onOpenChange={(isOpen) => { if(!isPending) { setIsDeviceModalOpen(isOpen); if (!isOpen) setEditingDevice(null); }}}>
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
        </Dialog>}

        {isSudo && <AlertDialog open={isDeleteDeviceAlertOpen} onOpenChange={setIsDeleteDeviceAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Device Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete device configuration "<span className="font-bold">{deletingDevice?.name}</span>" (ID: {deletingDevice?.deviceId})? This action cannot be undone. Ensure no access codes rely on this device for active IP authorizations.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {setDeletingDevice(null); setIsDeleteDeviceAlertOpen(false);}} disabled={isPending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteDeviceConfirmation} disabled={isPending}>{isPending && processingId === deletingDevice?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Yes, Delete Device Config</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>}

         {isSudo && <Dialog open={isManageAdminModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsManageAdminModalOpen(isOpen); if (!isOpen) setEditingAdmin(null);}}}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>{editingAdmin ? 'Edit Administrator' : 'Add New Administrator'}</DialogTitle>
                    <DialogDescription>{editingAdmin ? `Update details for ${editingAdmin.username}.` : 'Create a new non-sudo administrator account.'}</DialogDescription>
                </DialogHeader>
                <Form {...manageAdminForm}><form onSubmit={manageAdminForm.handleSubmit(handleSaveAdministrator)} className="space-y-4 py-4">
                    <FormField control={manageAdminForm.control} name="username" render={({ field }) => ( <FormItem><FormLabel>Username</FormLabel><FormControl><Input placeholder="admin_user_1" {...field} disabled={isPending || !!editingAdmin} /></FormControl>{!!editingAdmin && <FormDescription className="text-xs">Username cannot be changed after creation.</FormDescription>}<FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="password" render={({ field }) => ( <FormItem><FormLabel>{editingAdmin ? 'New Password (Optional)' : 'Password'}</FormLabel><FormControl><Input type="password" placeholder={editingAdmin ? 'Leave blank to keep current' : 'Min. 6 characters'} {...field} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="maxCodeGenerationCount" render={({ field }) => ( <FormItem><FormLabel>Max Codes Quota</FormLabel><FormControl><Input type="number" min="0" placeholder="e.g., 100 or empty for unlimited" {...field} value={field.value === null ? '' : field.value} onChange={e => field.onChange(e.target.value === '' ? null : Number(e.target.value))} disabled={isPending} /></FormControl><FormDescription>Total number of codes this admin can generate. Empty or 0 for unlimited.</FormDescription><FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="maxCodeGenerationDays" render={({ field }) => ( <FormItem><FormLabel>Max Days Quota</FormLabel><FormControl><Input type="number" min="0" placeholder="e.g., 365 or empty for unlimited" {...field} value={field.value === null ? '' : field.value} onChange={e => field.onChange(e.target.value === '' ? null : Number(e.target.value))} disabled={isPending} /></FormControl><FormDescription>Total days value this admin can assign across all codes. Empty or 0 for unlimited.</FormDescription><FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="isActive" render={({ field }) => ( <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm"><div className="space-y-0.5"><FormLabel>Active Status</FormLabel><FormDescription>Allow this admin to log in and generate codes.</FormDescription></div><FormControl><Controller name="isActive" control={manageAdminForm.control} render={({ field: controllerField }) => (<Switch checked={controllerField.value} onCheckedChange={controllerField.onChange} disabled={isPending} /> )} /></FormControl></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes (Optional)</FormLabel><FormControl><Textarea placeholder="Internal notes about this admin..." {...field} rows={3} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (editingAdmin ? 'Save Changes' : 'Create Administrator')}</Button></DialogFooter>
                </form></Form>
            </DialogContent>
        </Dialog>}

        {isSudo && <AlertDialog open={isDeleteAdminAlertOpen} onOpenChange={setIsDeleteAdminAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Admin Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete administrator "<span className="font-bold">{deletingAdmin?.username}</span>"? Codes generated by this admin will remain but become orphaned. This action cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {setDeletingAdmin(null); setIsDeleteAdminAlertOpen(false);}} disabled={isPending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteAdminConfirmation} disabled={isPending}>{isPending && processingId === deletingAdmin?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Yes, Delete Administrator</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>}

     </main>
  );
}
