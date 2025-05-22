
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
import { Switch } from "@/components/ui/switch";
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
} from "@/components/ui/alert-dialog";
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
    recalculateAdminUsage, // Import the new action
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
      if (val === '') return true; // Empty string means "never expires"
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
    password: z.string().min(6, "Password must be at least 6 characters.").optional(), // Optional for updates
    maxAuthorizedIpsQuota: z.preprocess(
        (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
        z.number().min(0, "Quota must be 0 or positive.").nullable().optional()
    ),
    maxCodeGenerationDays: z.preprocess(
        (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
        z.number().min(0, "Quota must be 0 or positive.").nullable().optional()
    ),
    isActive: z.boolean().default(true),
    notes: z.string().optional(),
});


interface AdminDashboardContentProps {
  loggedInAdmin: AdminSessionData; // Now uses AdminSessionData
  onLogout: () => void;
  onSessionUpdate: (updatedAdminData: AdminSessionData) => void; // For refreshing session after quota updates
}

export default function AdminDashboardContent({ loggedInAdmin, onLogout, onSessionUpdate }: AdminDashboardContentProps) {
  const { toast } = useToast();
  const [accessCodes, setAccessCodes] = useState<AccessCodeData[]>([]);
  const [deviceConfigs, setDeviceConfigs] = useState<DeviceConfig[]>([]);
  const [administrators, setAdministrators] = useState<AdministratorData[]>([]); // For sudo to manage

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

  const [isManageAdminModalOpen, setIsManageAdminModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdministratorData | null>(null); // Full AdministratorData for editing
  const [deletingAdmin, setDeletingAdmin] = useState<AdministratorData | null>(null);
  const [isDeleteAdminAlertOpen, setIsDeleteAdminAlertOpen] = useState(false);


  const generateCodeForm = useForm<z.infer<typeof generateCodeSchema>>({ resolver: zodResolver(generateCodeSchema), defaultValues: { validityValue: 1, validityUnit: 'months', ipLimit: 1, notes: '' } });
  const editCodeForm = useForm<z.infer<typeof editCodeSchema>>();
  const renewCodeForm = useForm<z.infer<typeof renewCodeSchema>>({ defaultValues: { renewalValue: 1, renewalUnit: 'days' } });
  const deviceConfigForm = useForm<z.infer<typeof deviceConfigSchema>>();
  const manageAdminForm = useForm<z.infer<typeof adminManagementSchema>>();


  const isSudoByEnv = loggedInAdmin.role === 'sudo_env';

  // Function to refresh loggedInAdmin data, potentially after quota updates
  const refreshAdminSessionData = async () => {
    if (loggedInAdmin.role === 'admin') { // Only for non-sudo admins
        const admins = await getAdministratorsAction(loggedInAdmin); // This is a sudo action, need a way for admin to get their own data
        // For simplicity, we might need a dedicated action "getAdminSelf" or rely on recalculate for now
        await recalculateAdminUsage(loggedInAdmin.id); // Recalculate first
        const updatedAdminsList = await readAdministrators(); // Re-read all to find self (inefficient but simple for now)
        const self = updatedAdminsList.find(a => a.id === loggedInAdmin.id);
        if(self) {
            const { password, ...sessionData } = self;
            onSessionUpdate(sessionData as AdminSessionData);
        }
    }
  };


  const fetchData = async () => {
    setLoadingData(true);
    setGeneratedCode(null);
    try {
        // Recalculate usage for the current non-sudo admin on data refresh to ensure quotas are up-to-date
        if (loggedInAdmin.role === 'admin') {
            await recalculateAdminUsage(loggedInAdmin.id);
            // After recalculation, we need to update the loggedInAdmin state in the wrapper
            // This is tricky. The wrapper should ideally handle this.
            // For now, we'll rely on the displayed values being updated from administrators list if it's re-fetched.
        }


        const [codesResult, devicesResult, adminsResultForSudo] = await Promise.all([
            getAccessCodesAction(loggedInAdmin),
            isSudoByEnv ? getDeviceConfigsAction() : Promise.resolve({success: true, devices: [] as DeviceConfig[]}),
            isSudoByEnv ? getAdministratorsAction(loggedInAdmin) : Promise.resolve({success: true, admins: [] as AdministratorData[]})
        ]);

        if (codesResult.success) setAccessCodes(codesResult.codes);
        else toast({ title: 'Error Loading Codes', description: codesResult.message || 'Failed to load access codes.', variant: 'destructive' });

        if (isSudoByEnv && devicesResult.success) setDeviceConfigs(devicesResult.devices);
        else if (isSudoByEnv && !devicesResult.success) toast({ title: 'Error Loading Devices', description: devicesResult.message || 'Failed to load device configurations.', variant: 'destructive' });

        if (isSudoByEnv && adminsResultForSudo.success) {
             setAdministrators(adminsResultForSudo.admins.map(a => ({...a, password: ''}))); // Clear password for client state
        } else if (isSudoByEnv && !adminsResultForSudo.success) {
            toast({ title: 'Error Loading Admins', description: adminsResultForSudo.message || 'Failed to load administrators.', variant: 'destructive' });
        }
        
        // If non-sudo, refresh their session data to get updated quotas
        if (loggedInAdmin.role === 'admin') {
            await refreshAdminSessionData();
        }


    } catch (error) { toast({ title: 'Error', description: 'An unexpected error occurred while fetching data.', variant: 'destructive' });
    } finally { setLoadingData(false); }
  };

  useEffect(() => {
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedInAdmin.id]); // Re-fetch if admin ID changes (though it shouldn't in a session)


  const handleGenerateCode = async (values: z.infer<typeof generateCodeSchema>) => {
    startTransition(async () => {
        setGeneratedCode(null);
        setProcessingId('generate');

        const result = await generateAccessCodeAction(loggedInAdmin, values.validityValue, values.validityUnit, values.ipLimit, values.notes);
        if (result.success && result.accessCode) {
            toast({ title: 'Success', description: result.message });
            setGeneratedCode(result.accessCode);
            generateCodeForm.reset();
            await fetchData(); // This will also refresh admin quota data if non-sudo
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
        if (result.success) { 
            toast({ title: 'Success', description: result.message }); 
            await fetchData(); // Refresh data, including admin quotas if applicable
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

        const result = await renewAccessCodeAction(loggedInAdmin, renewingCode.id, values.renewalValue, values.renewalUnit);
        if (result.success) {
            toast({ title: 'Success', description: `${result.message} New expiry: ${result.newExpiryDate ? formatTimestamp(result.newExpiryDate) : 'Never'}`});
            await fetchData(); // Refresh data, including admin quotas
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
            await fetchData(); // Refresh data, including admin quotas
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingCode(null); setProcessingId(null); setIsDeleteCodeAlertOpen(false);
    });
  };

  // Device Config Actions (Sudo only)
  const handleOpenDeviceModal = (device: DeviceConfig | null) => {
    if (!isSudoByEnv) return;
    setEditingDevice(device);
    deviceConfigForm.reset(device ? { name: device.name, deviceId: device.deviceId, primaryDns: device.primaryDns || '', secondaryDns: device.secondaryDns || '' } : { name: '', deviceId: '', primaryDns: '', secondaryDns: '' });
    setIsDeviceModalOpen(true);
  };

  const handleSaveDeviceConfig = async (values: z.infer<typeof deviceConfigSchema>) => {
    if (!isSudoByEnv) return;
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
    if (!deletingDevice || !isSudoByEnv) return;
    startTransition(async () => {
        const result = await deleteDeviceConfigAction(deletingDevice.id);
        if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
        } else toast({ title: 'Error', description: result.message, variant: 'destructive' });
        setDeletingDevice(null); setIsDeleteDeviceAlertOpen(false);
    });
  };

  // Administrator Management Actions (Sudo only)
  const handleOpenManageAdminModal = (admin: AdministratorData | null) => {
      if (!isSudoByEnv) return;
      setEditingAdmin(admin);
      manageAdminForm.reset(admin ? {
          username: admin.username,
          password: '', // Always blank for edit
          maxAuthorizedIpsQuota: admin.maxAuthorizedIpsQuota ?? null,
          maxCodeGenerationDays: admin.maxCodeGenerationDays ?? null,
          isActive: admin.isActive,
          notes: admin.notes || '',
      } : {
          username: '', password: '', maxAuthorizedIpsQuota: null, maxCodeGenerationDays: null, isActive: true, notes: ''
      });
      setIsManageAdminModalOpen(true);
  };

  const handleSaveAdministrator = async (values: z.infer<typeof adminManagementSchema>) => {
      if (!isSudoByEnv) return;
      startTransition(async () => {
          setIsManageAdminModalOpen(false);
          let result;
          const adminDataPayload = {
              username: values.username,
              passwordPlainText: values.password || '', // Send empty if not changed for update
              maxAuthorizedIpsQuota: values.maxAuthorizedIpsQuota === null ? null : Number(values.maxAuthorizedIpsQuota),
              maxCodeGenerationDays: values.maxCodeGenerationDays === null ? null : Number(values.maxCodeGenerationDays),
              isActive: values.isActive,
              notes: values.notes,
          };

          if (editingAdmin) {
              result = await updateAdministratorAction(loggedInAdmin, editingAdmin.id, adminDataPayload);
          } else {
              if (!values.password) { // Password required for new admin
                  toast({title: "Error", description: "Password is required for new administrators.", variant: "destructive"});
                  setEditingAdmin(null); // Keep modal open if validation fails client-side? Or rely on server.
                  setIsManageAdminModalOpen(true); // Reopen modal
                  return;
              }
              result = await createAdministratorAction(loggedInAdmin, adminDataPayload);
          }

          if (result.success) { toast({ title: 'Success', description: result.message }); await fetchData();
          } else {
            toast({ title: 'Error', description: result.message, variant: 'destructive' });
            setIsManageAdminModalOpen(true); // Reopen modal on server error to allow correction
          }
          setEditingAdmin(null); // Clear editing state only on success or if modal is closed by user
      });
  };

  const handleDeleteAdminConfirmation = async () => {
      if (!deletingAdmin || !isSudoByEnv) return;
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
        if (!deviceId || !Array.isArray(deviceConfigs)) return 'N/A';
        const device = deviceConfigs.find(d => d.deviceId === deviceId);
        return device ? device.name : `Unknown (${deviceId.substring(0,6)}...)`;
    };

  const renderAdminQuotas = () => {
      if (loggedInAdmin.role !== 'admin' || isSudoByEnv) return null; // Only for non-sudo UI admins

      const ipQuotaDisplay = loggedInAdmin.maxAuthorizedIpsQuota === null ? 'Unlimited'
          : `${loggedInAdmin.currentAuthorizedIpsAllocated} / ${loggedInAdmin.maxAuthorizedIpsQuota}`;
      
      const dayQuotaDisplay = loggedInAdmin.maxCodeGenerationDays === null ? 'Unlimited'
          : `${loggedInAdmin.currentCodeGenerationDaysUsed} / ${loggedInAdmin.maxCodeGenerationDays}`;

      return (
          <Card className="mb-6 bg-secondary/50 border-border">
              <CardHeader>
                  <CardTitle className="text-lg">Your Quotas</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <p><strong>Authorized IPs Allocated:</strong> {ipQuotaDisplay}</p>
                  <p><strong>Code Days Used:</strong> {dayQuotaDisplay} days</p>
              </CardContent>
          </Card>
      );
  };

  const canGenerateCode = () => {
    if (isSudoByEnv) return true;
    if (loggedInAdmin.role === 'admin') {
        const { 
            maxAuthorizedIpsQuota, currentAuthorizedIpsAllocated,
            maxCodeGenerationDays, currentCodeGenerationDaysUsed 
        } = loggedInAdmin;

        const formValues = generateCodeForm.getValues();
        const requestedIpLimit = formValues.ipLimit || 0;
        const requestedDays = getDaysForQuota(formValues.validityValue || 0, formValues.validityUnit);

        if (maxAuthorizedIpsQuota !== null && (currentAuthorizedIpsAllocated + requestedIpLimit) > maxAuthorizedIpsQuota) {
            return false; // IP quota exceeded
        }
        if (maxCodeGenerationDays !== null && requestedDays > 0 && (currentCodeGenerationDaysUsed + requestedDays) > maxCodeGenerationDays) {
            return false; // Day quota exceeded
        }
        return true;
    }
    return false; // Should not happen if role is sudo_env or admin
  };
  
  const getDaysForQuota = (value: number, unit: 'days' | 'months' | 'years'): number => {
    if (unit === 'days') return value;
    if (unit === 'months') return value * 30; // Approximate
    if (unit === 'years') return value * 365; // Approximate
    return 0;
  };

  const canRenewCodeCheck = () => {
    if (isSudoByEnv) return true;
    if (loggedInAdmin.role === 'admin') {
        const { maxCodeGenerationDays, currentCodeGenerationDaysUsed } = loggedInAdmin;
        if (maxCodeGenerationDays === null) return true; // Unlimited day quota

        const formValues = renewCodeForm.getValues();
        const daysToAdd = getDaysForQuota(formValues.renewalValue || 0, formValues.renewalUnit);
        
        return (currentCodeGenerationDaysUsed + daysToAdd) <= maxCodeGenerationDays;
    }
    return false;
  };


  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-start p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary/50">
       <div className="flex justify-between items-center w-full mb-6">
            <div>
                <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
                <p className="text-sm text-muted-foreground">Logged in as: <span className="font-semibold text-accent">{loggedInAdmin.username}</span> ({loggedInAdmin.role === 'sudo_env' ? 'Sudo Admin (.env)' : 'Admin'})</p>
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
            <TabsList className={`grid w-full ${isSudoByEnv ? 'grid-cols-4' : 'grid-cols-2'} mb-6`}>
                <TabsTrigger value="codes">Access Codes</TabsTrigger>
                <TabsTrigger value="generate">Generate Code</TabsTrigger>
                {isSudoByEnv && <TabsTrigger value="devices">ControlD Devices</TabsTrigger>}
                {isSudoByEnv && <TabsTrigger value="admins">Administrators</TabsTrigger>}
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
                                 {isSudoByEnv && <TableHead>Generated By</TableHead>}
                                 <TableHead>Notes</TableHead><TableHead className="text-right">Actions</TableHead>
                             </TableRow></TableHeader>
                             <TableBody>
                                 {accessCodes.map((code) => {
                                     let isExpired = false;
                                     if(code.expiresAt && code.expiresAt !== "") { try { const d = parseISO(code.expiresAt); if (isValidDate(d) && !isNaN(d.getTime())) isExpired = isBefore(d, new Date()); } catch {} }
                                     const isActiveAndNotExpired = code.isActive && !isExpired;
                                     const isProcessingThis = processingId === code.id && isPending;
                                     const canModifyThisCode = isSudoByEnv || loggedInAdmin.id === code.generatedByAdminId;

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
                                                                {authIp.ip} ({getDeviceName(authIp.deviceId)?.substring(0,15)+(getDeviceName(authIp.deviceId)?.length || 0 > 15 ? '...' : '')})
                                                                - {formatRelativeTimestamp(authIp.authorizedAt)}
                                                            </li>
                                                        ))}
                                                    </ul>
                                                    </ScrollArea>
                                                ) : '-'}
                                             </TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.createdAt)}>{formatRelativeTimestamp(code.createdAt)}</TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.expiresAt)}>{code.expiresAt ? formatRelativeTimestamp(code.expiresAt) : 'Never'}{isExpired && <span className="text-destructive ml-1">(Expired)</span>}</TableCell>
                                             <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(code.lastAuthorizedAt)}>{formatRelativeTimestamp(code.lastAuthorizedAt)}</TableCell>
                                             {isSudoByEnv && <TableCell className="text-xs">{administrators.find(a => a.id === code.generatedByAdminId)?.username || code.generatedByAdminId}</TableCell>}
                                             <TableCell className="max-w-[150px] truncate text-xs" title={code.notes || undefined}>{code.notes || '-'}</TableCell>
                                             <TableCell className="text-right space-x-1 whitespace-nowrap">
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-blue-600" onClick={() => handleOpenRenewModal(code)} disabled={isProcessingThis || isPending || !canModifyThisCode || !canRenewCodeCheck()} title="Renew Code"><CalendarPlus className="h-4 w-4" /></Button>
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenEditCodeModal(code)} disabled={isProcessingThis || isPending || !canModifyThisCode} title="Edit Code"><Pencil className="h-4 w-4" /></Button>
                                                  {code.authorizedIps.length > 0 && <Button variant="ghost" size="icon" className="h-6 w-6 text-orange-500" onClick={() => handleClearAllIps(code.id)} disabled={isProcessingThis || isPending || !canModifyThisCode} title="Clear All Authorized IPs"><WifiOff className="h-4 w-4" /></Button>}
                                                  <Button variant="ghost" size="icon" className={`h-6 w-6 ${code.isActive && !isExpired ? 'text-red-600' : 'text-green-600'}`} onClick={() => handleToggleCodeStatus(code)} disabled={isProcessingThis || isPending || !canModifyThisCode || (isExpired && code.isActive)} title={code.isActive && !isExpired ? "Deactivate" : (isExpired ? "Expired" : "Reactivate")}>{code.isActive && !isExpired ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}</Button>
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending || !canModifyThisCode} title="Delete Code" onClick={() => { setDeletingCode(code); setIsDeleteCodeAlertOpen(true);}}><Trash2 className="h-4 w-4" /></Button>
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
                    <CardHeader><CardTitle>Generate New Access Code</CardTitle><CardDescription>Create a new, active code. Subject to your quotas if applicable.</CardDescription></CardHeader>
                    <CardContent>
                         <Form {...generateCodeForm}><form onSubmit={generateCodeForm.handleSubmit(handleGenerateCode)} className="space-y-6">
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={generateCodeForm.control} name="validityValue" render={({ field }) => ( <FormItem><FormLabel>Duration</FormLabel><FormControl><Input type="number" min="0" {...field} disabled={isPending || !canGenerateCode()} /></FormControl><FormDescription>0 for unlimited (days only).</FormDescription><FormMessage /></FormItem> )} />
                                <FormField control={generateCodeForm.control} name="validityUnit" render={({ field }) => ( <FormItem><FormLabel>Unit</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value} disabled={isPending || !canGenerateCode()}><FormControl><SelectTrigger><SelectValue placeholder="Select unit" /></SelectTrigger></FormControl><SelectContent><SelectItem value="days">Days</SelectItem><SelectItem value="months">Months</SelectItem><SelectItem value="years">Years</SelectItem></SelectContent></Select><FormMessage /></FormItem> )}/>
                            </div>
                            <FormField control={generateCodeForm.control} name="ipLimit" render={({ field }) => ( <FormItem><FormLabel>Max Authorized IPs</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending || !canGenerateCode()} /></FormControl><FormDescription>Simultaneous IPs allowed.</FormDescription><FormMessage /></FormItem> )} />
                            <FormField control={generateCodeForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes (Optional)</FormLabel><FormControl><Textarea placeholder="e.g., User reference" {...field} rows={3} disabled={isPending || !canGenerateCode()} /></FormControl><FormMessage /></FormItem> )} />
                            <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isPending || processingId === 'generate' || !canGenerateCode()}>{isPending && processingId === 'generate' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />} Generate Code</Button>
                            {!isSudoByEnv && !canGenerateCode() && <p className="text-sm text-destructive text-center mt-2">Cannot generate code: Quota limits (IPs or Days) would be exceeded.</p>}
                         </form></Form>
                         {generatedCode && ( <div className="mt-6 p-4 border rounded-md bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700">
                            <p className="text-sm font-medium text-green-800 dark:text-green-200">Generated Active Code:</p>
                            <div className="flex items-center justify-between mt-1"><code className="text-lg font-mono font-semibold text-green-900 dark:text-green-100">{generatedCode}</code><Button variant="ghost" size="sm" onClick={() => copyToClipboard(generatedCode)}><Copy className="h-4 w-4" /></Button></div>
                         </div> )}
                    </CardContent>
                </Card>
            </TabsContent>

            {isSudoByEnv && <TabsContent value="devices">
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

            {isSudoByEnv && <TabsContent value="admins">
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
                                     <TableHead>IPs Quota</TableHead><TableHead>Days Quota</TableHead>
                                     <TableHead>Created</TableHead><TableHead>Notes</TableHead>
                                     <TableHead className="text-right">Actions</TableHead>
                                 </TableRow></TableHeader>
                                 <TableBody>
                                     {administrators.map((admin) => {
                                         const isProcessingThis = processingId === admin.id && isPending;
                                         const ipQuotaText = admin.maxAuthorizedIpsQuota === null ? 'Unlimited' : `${admin.currentAuthorizedIpsAllocated} / ${admin.maxAuthorizedIpsQuota}`;
                                         const dayQuotaText = admin.maxCodeGenerationDays === null ? 'Unlimited' : `${admin.currentCodeGenerationDaysUsed} / ${admin.maxCodeGenerationDays}`;
                                         return (
                                             <TableRow key={admin.id} className={isProcessingThis ? 'opacity-50 pointer-events-none' : ''}>
                                                 <TableCell>{admin.username}</TableCell>
                                                 <TableCell><Badge variant={admin.isActive ? 'default' : 'secondary'}>{admin.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                                                 <TableCell>{ipQuotaText}</TableCell>
                                                 <TableCell>{dayQuotaText}</TableCell>
                                                 <TableCell className="whitespace-nowrap text-xs" title={formatTimestamp(admin.createdAt)}>{formatRelativeTimestamp(admin.createdAt)}</TableCell>
                                                 <TableCell className="max-w-[150px] truncate text-xs" title={admin.notes || undefined}>{admin.notes || '-'}</TableCell>
                                                 <TableCell className="text-right space-x-1">
                                                     <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => handleOpenManageAdminModal(admin)} disabled={isProcessingThis || isPending} title="Edit Admin"><Edit3 className="h-4 w-4" /></Button>
                                                     <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={isProcessingThis || isPending || admin.id === loggedInAdmin.id} title="Delete Admin" onClick={() => {setDeletingAdmin(admin); setIsDeleteAdminAlertOpen(true);}}><Trash2 className="h-4 w-4" /></Button>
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

         {/* Edit Code Modal */}
         <Dialog open={isEditCodeModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsEditCodeModalOpen(isOpen); if (!isOpen) setEditingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                 <DialogHeader><DialogTitle>Edit Code: {editingCode?.code}</DialogTitle><DialogDescription>Modify expiry, IP limit, and notes. Click save.</DialogDescription></DialogHeader>
                {editingCode && ( <Form {...editCodeForm}><form onSubmit={editCodeForm.handleSubmit(handleUpdateCode)} className="grid gap-4 py-4">
                    { /* Sudo admins can edit expiry directly, non-sudo must use Renew for day quota management */ }
                    { isSudoByEnv &&
                        <FormField control={editCodeForm.control} name="expiresAt" render={({ field }) => ( <FormItem><FormLabel>Expires At (Sudo only)</FormLabel><FormControl><Input type="text" placeholder="YYYY-MM-DDTHH:mm:ss.sssZ or empty" {...field} disabled={isPending} /></FormControl><FormDescription>Leave empty for unlimited.</FormDescription><FormMessage /></FormItem> )}/>
                    }
                    <FormField control={editCodeForm.control} name="ipLimit" render={({ field }) => ( <FormItem><FormLabel>Max Authorized IPs</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending} /></FormControl><FormDescription>Simultaneous IPs allowed.</FormDescription><FormMessage /></FormItem> )} />
                    <FormField control={editCodeForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea placeholder="Admin notes..." {...field} rows={3} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending || (isPending && processingId === editingCode.id)}>{isPending && processingId === editingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Save</Button></DialogFooter>
                </form></Form> )}
             </DialogContent>
         </Dialog>

        {/* Renew Code Modal */}
         <Dialog open={isRenewModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsRenewModalOpen(isOpen); if (!isOpen) setRenewingCode(null); }}}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader><DialogTitle>Renew Code: {renewingCode?.code}</DialogTitle><DialogDescription>Extend validity. Code will be activated if not already. Subject to day quota if applicable.</DialogDescription></DialogHeader>
                {renewingCode && ( <Form {...renewCodeForm}><form onSubmit={renewCodeForm.handleSubmit(handleRenewCode)} className="grid gap-4 py-4">
                    <div className="grid grid-cols-2 gap-4">
                    <FormField control={renewCodeForm.control} name="renewalValue" render={({ field }) => ( <FormItem><FormLabel>Extend by</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isPending || !canRenewCodeCheck()} /></FormControl><FormMessage /></FormItem> )}/>
                    <FormField control={renewCodeForm.control} name="renewalUnit" render={({ field }) => ( <FormItem><FormLabel>Unit</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value} disabled={isPending || !canRenewCodeCheck()}><FormControl><SelectTrigger><SelectValue placeholder="Select unit" /></SelectTrigger></FormControl><SelectContent><SelectItem value="days">Days</SelectItem><SelectItem value="months">Months</SelectItem><SelectItem value="years">Years</SelectItem></SelectContent></Select><FormMessage /></FormItem> )}/>
                    </div>
                    <FormDescription>Current expiry: {renewingCode.expiresAt ? formatTimestamp(renewingCode.expiresAt) : 'Never'}</FormDescription>
                     {!isSudoByEnv && !canRenewCodeCheck() && <p className="text-sm text-destructive text-center">Cannot renew: Day quota would be exceeded.</p>}
                     <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending || (isPending && processingId === renewingCode.id) || !canRenewCodeCheck()}>{isPending && processingId === renewingCode.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <CalendarPlus className="mr-2 h-4 w-4" />}Renew</Button></DialogFooter>
                </form></Form> )}
            </DialogContent>
         </Dialog>

        {/* Delete Code Alert Dialog */}
        <AlertDialog open={isDeleteCodeAlertOpen} onOpenChange={setIsDeleteCodeAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete code <span className="font-bold">{deletingCode?.code}</span>? All its authorized IPs will be removed from ControlD. This action cannot be undone. IP and Day quotas will be refunded if applicable.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {setDeletingCode(null); setIsDeleteCodeAlertOpen(false);}} disabled={isPending || (isPending && processingId === deletingCode?.id)}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteCodeConfirmation} disabled={isPending || (isPending && processingId === deletingCode?.id)}>{isPending && processingId === deletingCode?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Delete Code</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        {/* Device Modals (Sudo only) */}
        {isSudoByEnv && <Dialog open={isDeviceModalOpen} onOpenChange={(isOpen) => { if(!isPending) { setIsDeviceModalOpen(isOpen); if (!isOpen) setEditingDevice(null); }}}>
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

        {isSudoByEnv && <AlertDialog open={isDeleteDeviceAlertOpen} onOpenChange={setIsDeleteDeviceAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Device Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete device configuration "<span className="font-bold">{deletingDevice?.name}</span>" (ID: {deletingDevice?.deviceId})? This action cannot be undone. Ensure no access codes rely on this device for active IP authorizations.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {setDeletingDevice(null); setIsDeleteDeviceAlertOpen(false);}} disabled={isPending}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteDeviceConfirmation} disabled={isPending || (isPending && processingId === deletingDevice?.id)}>{isPending && processingId === deletingDevice?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Yes, Delete Device Config</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>}

        {/* Manage Administrator Modals (Sudo only) */}
         {isSudoByEnv && <Dialog open={isManageAdminModalOpen} onOpenChange={(isOpen) => { if (!isPending) { setIsManageAdminModalOpen(isOpen); if (!isOpen) setEditingAdmin(null);}}}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>{editingAdmin ? `Edit Administrator: ${editingAdmin.username}` : 'Add New Administrator'}</DialogTitle>
                    <DialogDescription>{editingAdmin ? `Update details. Username cannot be changed.` : 'Create a new non-sudo administrator account.'}</DialogDescription>
                </DialogHeader>
                <Form {...manageAdminForm}><form onSubmit={manageAdminForm.handleSubmit(handleSaveAdministrator)} className="space-y-4 py-4">
                    <FormField control={manageAdminForm.control} name="username" render={({ field }) => ( <FormItem><FormLabel>Username</FormLabel><FormControl><Input placeholder="admin_user_1" {...field} disabled={isPending || !!editingAdmin} /></FormControl>{!!editingAdmin && <FormDescription className="text-xs">Username cannot be changed after creation.</FormDescription>}<FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="password" render={({ field }) => ( <FormItem><FormLabel>{editingAdmin ? 'New Password (Optional)' : 'Password'}</FormLabel><FormControl><Input type="password" placeholder={editingAdmin ? 'Leave blank to keep current' : 'Min. 6 characters'} {...field} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="maxAuthorizedIpsQuota" render={({ field }) => ( <FormItem><FormLabel>Max Authorized IPs Quota</FormLabel><FormControl><Input type="number" min="0" placeholder="e.g., 100 or empty for unlimited" {...field} value={field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? null : Number(e.target.value))} disabled={isPending} /></FormControl><FormDescription>Total authorized IP slots this admin can allocate. Empty or 0 for unlimited.</FormDescription><FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="maxCodeGenerationDays" render={({ field }) => ( <FormItem><FormLabel>Max Code Days Quota</FormLabel><FormControl><Input type="number" min="0" placeholder="e.g., 365 or empty for unlimited" {...field} value={field.value === null ? '' : String(field.value)} onChange={e => field.onChange(e.target.value === '' ? null : Number(e.target.value))} disabled={isPending} /></FormControl><FormDescription>Total days value this admin can assign across all codes. Empty or 0 for unlimited.</FormDescription><FormMessage /></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="isActive" render={({ field }) => ( <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm"><div className="space-y-0.5"><FormLabel>Active Status</FormLabel><FormDescription>Allow this admin to log in and generate codes.</FormDescription></div><FormControl><Controller name="isActive" control={manageAdminForm.control} render={({ field: controllerField }) => (<Switch checked={controllerField.value} onCheckedChange={controllerField.onChange} disabled={isPending} /> )} /></FormControl></FormItem> )}/>
                    <FormField control={manageAdminForm.control} name="notes" render={({ field }) => ( <FormItem><FormLabel>Notes (Optional)</FormLabel><FormControl><Textarea placeholder="Internal notes about this admin..." {...field} rows={3} disabled={isPending} /></FormControl><FormMessage /></FormItem> )}/>
                    <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={isPending}>Cancel</Button></DialogClose><Button type="submit" disabled={isPending}>{isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (editingAdmin ? 'Save Changes' : 'Create Administrator')}</Button></DialogFooter>
                </form></Form>
            </DialogContent>
        </Dialog>}

        {isSudoByEnv && <AlertDialog open={isDeleteAdminAlertOpen} onOpenChange={setIsDeleteAdminAlertOpen}>
            <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle className="flex items-center"><AlertTriangle className="text-destructive mr-2 h-5 w-5" />Confirm Admin Deletion</AlertDialogTitle>
                    <AlertDialogDescription>Delete administrator "<span className="font-bold">{deletingAdmin?.username}</span>"? Codes generated by this admin will remain but become orphaned (or attributable to a 'deleted_admin' ID). This action cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {setDeletingAdmin(null); setIsDeleteAdminAlertOpen(false);}} disabled={isPending || (isPending && processingId === deletingAdmin?.id)}>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDeleteAdminConfirmation} disabled={isPending || (isPending && processingId === deletingAdmin?.id)}>{isPending && processingId === deletingAdmin?.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}Yes, Delete Administrator</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>}

     </main>
  );
}

// Helper function to read administrators from data file - can be removed if getAdministratorsAction is always used
async function readAdministrators(): Promise<AdministratorData[]> {
  try {
    const filePath = path.join(process.cwd(), 'data', 'administrators.json');
    const fileContent = await fs.readFile(filePath, 'utf-8');
    const admins = JSON.parse(fileContent);
    if (!Array.isArray(admins)) return [];
    return admins.map((admin: any) => ({
        id: admin.id || uuidv4(),
        username: admin.username || '',
        password: admin.password || '',
        role: admin.role === 'admin' ? 'admin' : 'admin',
        maxAuthorizedIpsQuota: admin.maxAuthorizedIpsQuota ?? null,
        currentAuthorizedIpsAllocated: admin.currentAuthorizedIpsAllocated ?? 0,
        maxCodeGenerationDays: admin.maxCodeGenerationDays ?? null,
        currentCodeGenerationDaysUsed: admin.currentCodeGenerationDaysUsed ?? 0,
        isActive: typeof admin.isActive === 'boolean' ? admin.isActive : false,
        createdAt: admin.createdAt || new Date(0).toISOString(),
        notes: admin.notes || '',
    }));
  } catch (error) {
    return [];
  }
}
