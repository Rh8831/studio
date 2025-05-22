
'use server';

import { v4 as uuidv4 } from 'uuid';
import { isBefore, parseISO, isValid as isValidDate, formatISO, isFuture, addDays, addMonths, addYears } from 'date-fns';
import fs from 'fs/promises';
import path from 'path';

// --- Constants ---
const ACCESS_CODES_DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'accessCodes.json');
const DEVICES_DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'devices.json');
const ADMINISTRATORS_DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'administrators.json');
const CONTROLD_API_URL = "https://api.controld.com/access";

// --- Interfaces ---
export interface AuthorizationResult {
  success: boolean;
  message: string;
  dnsServers?: string[];
}

export interface DeviceConfig {
    id: string; // Internal UUID for this entry
    deviceId: string; // Actual ControlD Device ID
    name: string; // User-friendly name (e.g., "AT&T Optimized", "My Home Network")
    createdAt: string; // ISO 8601 string
    primaryDns: string;
    secondaryDns: string;
}

export interface AuthorizedIpInfo {
    ip: string;
    deviceId: string;
    authorizedAt: string; // ISO 8601 string
}

export interface AccessCodeData {
    id: string; // Code itself
    code: string; // Same as ID
    createdAt: string;
    originalValidityValue: number; 
    originalValidityUnit: 'days' | 'months' | 'years';
    expiresAt: string; // ISO string, empty for unlimited
    isActive: boolean;
    ipLimit: number; 
    authorizedIps: AuthorizedIpInfo[]; 
    lastAuthorizedAt: string | null; 
    notes?: string; 
    generatedByAdminId: string; 
}

export interface AdministratorData {
    id: string; // UUID
    username: string;
    password?: string; // Plain text for now - TODO: Implement proper hashing
    role: 'sudo_env' | 'admin'; 
    maxAuthorizedIpsQuota: number | null; 
    currentAuthorizedIpsAllocated: number; 
    adminAccountExpiresAt: string | null; // When the admin's own account/privileges expire
    isActive: boolean;
    createdAt: string; // When the admin account was created or last renewed its term
    notes?: string;
}

// For session state after login
export interface AdminSessionData extends Omit<AdministratorData, 'password'> {
    // password field is omitted for session for security
}


interface CleanupResult {
    success: boolean;
    message: string;
    codesDeleted: number;
    ipsDeleted: number;
    ipsFailedToDelete: number;
}

// --- Password Helpers (Placeholder - TODO: Implement secure hashing like bcrypt) ---
async function hashPassword(password: string): Promise<string> {
    console.warn("SECURITY WARNING: Storing plain text password. Implement proper hashing.");
    return password; 
}

async function verifyPassword(password: string, storedPasswordOrHash: string): Promise<boolean> {
    console.warn("SECURITY WARNING: Verifying plain text password. Implement proper hashing.");
    return password === storedPasswordOrHash; 
}


// --- File System Helper Functions for Administrators ---
async function readAdministrators(): Promise<AdministratorData[]> {
  try {
    await fs.access(ADMINISTRATORS_DATA_FILE_PATH);
    const fileContent = await fs.readFile(ADMINISTRATORS_DATA_FILE_PATH, 'utf-8');
    let admins: any[] = JSON.parse(fileContent);
    if (!Array.isArray(admins)) {
        console.error("Administrators data file does not contain a valid JSON array.");
        return [];
    }
    
    return admins.map((admin: any) => {
        let adminExpiresAtISO: string | null = null;
        if (admin.adminAccountExpiresAt && isValidDate(parseISO(admin.adminAccountExpiresAt))) {
            adminExpiresAtISO = parseISO(admin.adminAccountExpiresAt).toISOString();
        } else if (typeof admin.maxCodeGenerationDays === 'number' && admin.maxCodeGenerationDays > 0 && admin.createdAt && isValidDate(parseISO(admin.createdAt))) {
            // Attempt to migrate from old maxCodeGenerationDays if it exists
            try {
                adminExpiresAtISO = addDays(parseISO(admin.createdAt), admin.maxCodeGenerationDays).toISOString();
                 console.log(`Migrated admin ${admin.username} maxCodeGenerationDays to adminAccountExpiresAt: ${adminExpiresAtISO}`);
            } catch {
                 console.warn(`Could not migrate maxCodeGenerationDays for admin ${admin.username}`);
            }
        }


        return {
            id: admin.id || uuidv4(),
            username: admin.username || '',
            password: admin.password || '', 
            role: admin.role === 'admin' ? 'admin' : 'admin', // Ensure only 'admin' for non-sudo_env
            maxAuthorizedIpsQuota: typeof admin.maxAuthorizedIpsQuota === 'number' ? admin.maxAuthorizedIpsQuota : (admin.maxCodeGenerationCount ?? null),
            currentAuthorizedIpsAllocated: typeof admin.currentAuthorizedIpsAllocated === 'number' ? admin.currentAuthorizedIpsAllocated : (admin.currentCodeGenerationCountUsed ?? 0),
            adminAccountExpiresAt: adminExpiresAtISO, 
            isActive: typeof admin.isActive === 'boolean' ? admin.isActive : false,
            createdAt: (admin.createdAt && isValidDate(parseISO(admin.createdAt))) ? parseISO(admin.createdAt).toISOString() : new Date(0).toISOString(),
            notes: admin.notes || '',
        };
    });
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      console.log("Administrators data file not found, initializing.");
      await writeAdministrators([]);
      return [];
    }
    console.error('Error reading administrators file:', error);
    return [];
  }
}

async function writeAdministrators(admins: AdministratorData[]): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(ADMINISTRATORS_DATA_FILE_PATH), { recursive: true });
    const dataToWrite = JSON.stringify(admins, null, 2);
    await fs.writeFile(ADMINISTRATORS_DATA_FILE_PATH, dataToWrite, 'utf-8');
    console.log(`Successfully wrote ${admins.length} administrators to ${ADMINISTRATORS_DATA_FILE_PATH}`);
    return true;
  } catch (error) {
    console.error('Error writing administrators file:', error);
    return false;
  }
}


// --- File System Helper Functions for Devices ---
async function readDeviceConfigs(): Promise<DeviceConfig[]> {
  try {
    await fs.access(DEVICES_DATA_FILE_PATH);
    const fileContent = await fs.readFile(DEVICES_DATA_FILE_PATH, 'utf-8');
    const devices = JSON.parse(fileContent);
    if (!Array.isArray(devices)) {
        console.error("Devices data file does not contain a valid JSON array.");
        return [];
    }
    return devices.map(device => ({
        id: device.id || uuidv4(),
        deviceId: device.deviceId || '',
        name: device.name || 'Unnamed Device',
        createdAt: (device.createdAt && isValidDate(parseISO(device.createdAt))) ? parseISO(device.createdAt).toISOString() : new Date(0).toISOString(),
        primaryDns: device.primaryDns || '', 
        secondaryDns: device.secondaryDns || '', 
    }));
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      console.log("Devices data file not found, initializing.");
      await writeDeviceConfigs([]);
      return [];
    }
    console.error('Error reading device configs file:', error);
    return [];
  }
}

async function writeDeviceConfigs(devices: DeviceConfig[]): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(DEVICES_DATA_FILE_PATH), { recursive: true });
    const dataToWrite = JSON.stringify(devices, null, 2);
    await fs.writeFile(DEVICES_DATA_FILE_PATH, dataToWrite, 'utf-8');
    console.log(`Successfully wrote ${devices.length} device configs to ${DEVICES_DATA_FILE_PATH}`);
    return true;
  } catch (error) {
    console.error('Error writing device configs file:', error);
    return false;
  }
}

// --- File System Helper Functions for Access Codes ---
async function readAccessCodes(): Promise<AccessCodeData[]> {
  try {
    await fs.access(ACCESS_CODES_DATA_FILE_PATH);
    const fileContent = await fs.readFile(ACCESS_CODES_DATA_FILE_PATH, 'utf-8');
    const codes = JSON.parse(fileContent);
    if (!Array.isArray(codes)) {
        console.error("Access codes data file does not contain a valid JSON array.");
        return [];
    }
    return codes.map(code => {
      let createdAtISO = new Date(0).toISOString();
      try {
          const parsedCreatedAt = parseISO(code.createdAt);
          if (isValidDate(parsedCreatedAt) && !isNaN(parsedCreatedAt.getTime())) createdAtISO = parsedCreatedAt.toISOString();
      } catch {}

      let expiresAtISO = "";
      if (code.expiresAt && code.expiresAt !== "") {
        try {
            const parsedExpiresAt = parseISO(code.expiresAt);
            if (isValidDate(parsedExpiresAt) && !isNaN(parsedExpiresAt.getTime())) expiresAtISO = parsedExpiresAt.toISOString();
            else if (code.expiresAt !== "") expiresAtISO = new Date(0).toISOString(); // Mark as invalid if not parseable but present
        } catch {}
      }

       let lastAuthorizedAtISO: string | null = null;
       if (code.lastAuthorizedAt) {
           try {
               const parsedLastAuth = parseISO(code.lastAuthorizedAt);
               if (isValidDate(parsedLastAuth) && !isNaN(parsedLastAuth.getTime())) lastAuthorizedAtISO = parsedLastAuth.toISOString();
           } catch {}
       }

       let migratedAuthorizedIps: AuthorizedIpInfo[] = [];
       if (Array.isArray(code.authorizedIps)) {
           migratedAuthorizedIps = code.authorizedIps.map((authIp: any) => ({
               ip: authIp.ip || '',
               deviceId: authIp.deviceId || '',
               authorizedAt: (authIp.authorizedAt && isValidDate(parseISO(authIp.authorizedAt))) ? parseISO(authIp.authorizedAt).toISOString() : new Date(0).toISOString(),
           })).filter(aip => aip.ip && aip.deviceId);
       } else if (typeof code.authorizedIp === 'string' && code.authorizedIp && typeof code.authorizedOnDeviceId === 'string' && code.authorizedOnDeviceId) {
            // Migration from old single IP structure to multi-IP-per-code
            migratedAuthorizedIps.push({
                ip: code.authorizedIp,
                deviceId: code.authorizedOnDeviceId,
                authorizedAt: lastAuthorizedAtISO || createdAtISO,
            });
       }

       return {
          id: code.id || `CD-${uuidv4().substring(0, 8).toUpperCase()}`,
          code: code.code || code.id || `CD-${uuidv4().substring(0, 8).toUpperCase()}`,
          createdAt: createdAtISO,
          originalValidityValue: typeof code.originalValidityValue === 'number' ? code.originalValidityValue : (code.validityDays ?? 0), 
          originalValidityUnit: code.originalValidityUnit || 'days',
          expiresAt: expiresAtISO,
          isActive: typeof code.isActive === 'boolean' ? code.isActive : false,
          ipLimit: typeof code.ipLimit === 'number' && code.ipLimit > 0 ? code.ipLimit : 1,
          authorizedIps: migratedAuthorizedIps,
          lastAuthorizedAt: lastAuthorizedAtISO,
          notes: code.notes || '',
          generatedByAdminId: code.generatedByAdminId || 'sudo_env', 
       };
    });
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      console.log("Access codes data file not found, initializing.");
      await writeAccessCodes([]);
      return [];
    }
    console.error('Error reading access codes file:', error);
    return [];
  }
}

async function writeAccessCodes(codes: AccessCodeData[]): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(ACCESS_CODES_DATA_FILE_PATH), { recursive: true });
    const dataToWrite = JSON.stringify(codes, null, 2);
    await fs.writeFile(ACCESS_CODES_DATA_FILE_PATH, dataToWrite, 'utf-8');
    console.log(`Successfully wrote ${codes.length} codes to ${ACCESS_CODES_DATA_FILE_PATH}`);
    return true;
  } catch (error) {
    console.error('Error writing access codes file:', error);
    return false;
  }
}

// --- Helper Functions ---
function generateAccessCode(): string {
  return `CD-${uuidv4().substring(0, 8).toUpperCase()}`;
}

function calculateNewExpiryDate(baseDate: Date, value: number, unit: 'days' | 'months' | 'years'): string {
    if (value <= 0 && unit === 'days') return ""; // 0 days means unlimited (for code expiry or admin account)
    if (value <=0 && (unit === 'months' || unit === 'years')) return ""; // Should be positive for these units for codes/admins
    
    let expiryDate = new Date(baseDate.getTime()); // Clone baseDate

    try {
        if (unit === 'days') expiryDate = addDays(expiryDate, value);
        else if (unit === 'months') expiryDate = addMonths(expiryDate, value);
        else if (unit === 'years') expiryDate = addYears(expiryDate, value);
        else return ""; // Should not happen with Zod validation

        return formatISO(expiryDate);
    } catch (error) {
        console.error("Error calculating expiry date:", error);
        return new Date(0).toISOString(); // Fallback, should not happen
    }
}

// --- Internal ControlD API Helper ---
async function _callControlDApi(method: 'POST' | 'DELETE', ipAddress: string, deviceId: string): Promise<AuthorizationResult> {
  const apiKey = process.env.CONTROLD_API_KEY;

  if (!apiKey) {
    console.error('Error: ControlD API Key not configured in environment variables.');
    return { success: false, message: 'Server configuration error: Missing API Key.' };
  }
  if (!deviceId) {
    console.error('Error: ControlD Device ID was not provided for the API call.');
    return { success: false, message: 'Server configuration error: Missing Device ID for API call.' };
  }

  const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/; // Corrected: \. instead of \\.
  if (!ipRegex.test(ipAddress)) {
      return { success: false, message: 'Invalid IP address format provided to API call.' };
  }

  const payload = new URLSearchParams({ "device_id": deviceId, "ips[]": ipAddress });
  const headers = {
    "accept": "application/json",
    "content-type": "application/x-www-form-urlencoded",
    "authorization": `Bearer ${apiKey}`,
  };

  try {
    const response = await fetch(CONTROLD_API_URL, {
      method: method,
      headers: headers,
      body: payload.toString(),
      cache: 'no-store',
    });

    let responseData: any;
    try {
        responseData = await response.json();
        console.log(`ControlD API ${method} Response for IP ${ipAddress} on Device ${deviceId}:`, responseData);
    } catch (jsonError) {
        const textResponse = await response.text();
        console.error(`ControlD API ${method} (Device ${deviceId}) non-JSON (Status ${response.status}):`, textResponse);
        return { success: false, message: `ControlD API error (Status ${response.status}): ${textResponse.substring(0, 100)}...` };
    }

    if (!response.ok) {
      let errorMessage = responseData?.error?.message || responseData?.message || `API ${method} request failed (Status ${response.status}).`;
      if (errorMessage.includes("IP doesn't exists") && method === 'DELETE') {
        console.log(`ControlD (Device ${deviceId}) reported IP ${ipAddress} doesn't exist during DELETE. Treating as success.`);
        return { success: true, message: `IP ${ipAddress} was not found in ControlD (already removed).` };
      }
      return { success: false, message: `Error from ControlD: ${errorMessage}` };
    }

    if (responseData.success === true) {
      return {
        success: true,
        message: responseData.message || `IP address ${method === 'POST' ? 'authorized' : 'deleted'} successfully.`,
      };
    } else {
      return { success: false, message: responseData.message || `ControlD reported unsuccessful ${method} (Status ${response.status}).` };
    }
  } catch (error) {
    console.error(`Error during ControlD API ${method} call for IP ${ipAddress} on Device ${deviceId}:`, error);
    return { success: false, message: `Unexpected error contacting ControlD service (${method}).` };
  }
}

// --- Public Server Actions for IP Management (used by user-facing page) ---
export async function authorizeIpAction(ipAddress: string, deviceId: string): Promise<AuthorizationResult> {
  console.log(`Attempting to authorize IP: ${ipAddress} on device: ${deviceId}.`);
  return _callControlDApi('POST', ipAddress, deviceId);
}

export async function deleteIpAction(ipAddress: string, deviceId: string): Promise<AuthorizationResult> {
    console.log(`Attempting to delete IP: ${ipAddress} from device: ${deviceId}.`);
    const result = await _callControlDApi('DELETE', ipAddress, deviceId);
    if (result.success || (result.message.includes("IP doesn't exists") && !result.success)) {
        return { success: true, message: result.message || `IP ${ipAddress} deleted or already removed from device ${deviceId}.` };
    }
    return { success: false, message: result.message };
}

export async function authorizeIpWithCodeAction(accessCode: string, newIpAddress: string, targetDeviceId: string): Promise<AuthorizationResult> {
   if (!accessCode || !newIpAddress || !targetDeviceId) {
        return { success: false, message: 'Access code, IP address, and target device are required.' };
   }
   const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/; // Corrected: \. instead of \\.
   if (!ipRegex.test(newIpAddress)) {
       return { success: false, message: 'The provided IP address format is invalid.' };
   }

   const deviceConfigs = await readDeviceConfigs();
   const targetDevice = deviceConfigs.find(d => d.deviceId === targetDeviceId);
   if (!targetDevice) {
       return { success: false, message: 'The selected device is invalid.' };
   }
   console.log(`Auth IP ${newIpAddress} with code ${accessCode} on device ${targetDeviceId} (${targetDevice.name})`);

   try {
     let codes = await readAccessCodes();
     const codeIndex = codes.findIndex(c => c.code === accessCode);

     if (codeIndex === -1) return { success: false, message: 'Invalid access code.' };
     const codeData = codes[codeIndex];

     // Check if the generating admin's account is active
     if (codeData.generatedByAdminId !== 'sudo_env') {
        const admins = await readAdministrators();
        const generatingAdmin = admins.find(a => a.id === codeData.generatedByAdminId);
        if (!generatingAdmin || !generatingAdmin.isActive) {
            return { success: false, message: 'Access code is invalid or the generating account is inactive.' };
        }
        if (generatingAdmin.adminAccountExpiresAt) {
            try {
                const adminExpiryDate = parseISO(generatingAdmin.adminAccountExpiresAt);
                if (isValidDate(adminExpiryDate) && !isNaN(adminExpiryDate.getTime()) && isBefore(adminExpiryDate, new Date())) {
                    return { success: false, message: 'Access code is invalid as the generating administrative account has expired.' };
                }
            } catch { /* ignore parsing error */ }
        }
     }


     if (!codeData.isActive) return { success: false, message: 'Access code is not active.' };

     if (codeData.expiresAt) {
         try {
             const expiresAtDate = parseISO(codeData.expiresAt);
             if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, new Date())) {
                 console.log(`Code ${accessCode} expired. Deleting code.`);
                 await deleteAccessCodeAction(null, codeData.id); 
                 return { success: false, message: 'Access code has expired and has been deleted.' };
             }
         } catch { /* ignore parsing error, proceed */ }
     }

     codeData.authorizedIps.sort((a, b) => new Date(a.authorizedAt).getTime() - new Date(b.authorizedAt).getTime());

     const existingAuthIndex = codeData.authorizedIps.findIndex(auth => auth.ip === newIpAddress);
     let messageForUser = `IP ${newIpAddress} authorized on device ${targetDevice.name}.`;
     const nowISO = formatISO(new Date());

     if (existingAuthIndex !== -1) { 
         const existingAuth = codeData.authorizedIps[existingAuthIndex];
         if (existingAuth.deviceId === targetDeviceId) { 
             existingAuth.authorizedAt = nowISO; 
             const refreshResult = await authorizeIpAction(newIpAddress, targetDeviceId);
             if (!refreshResult.success) return { success: false, message: `ControlD re-authorization failed: ${refreshResult.message}` };
             messageForUser = `IP ${newIpAddress} re-authorized on device ${targetDevice.name}.`;
         } else { 
             const deleteOldResult = await deleteIpAction(existingAuth.ip, existingAuth.deviceId);
             if (!deleteOldResult.success) console.warn(`Failed to delete IP ${existingAuth.ip} from old device ${existingAuth.deviceId} during move: ${deleteOldResult.message}`);
             
             codeData.authorizedIps.splice(existingAuthIndex, 1); 
             
             const authorizeNewResult = await authorizeIpAction(newIpAddress, targetDeviceId);
             if (!authorizeNewResult.success) return { success: false, message: `ControlD authorization failed for new device: ${authorizeNewResult.message}` };
             codeData.authorizedIps.push({ ip: newIpAddress, deviceId: targetDeviceId, authorizedAt: nowISO });
             messageForUser = `IP ${newIpAddress} moved to device ${targetDevice.name}.`;
         }
     } else { 
         if (codeData.authorizedIps.length >= codeData.ipLimit) { 
             const oldestAuth = codeData.authorizedIps.shift(); 
             if (oldestAuth) {
                 const deleteOldestResult = await deleteIpAction(oldestAuth.ip, oldestAuth.deviceId);
                 if (!deleteOldestResult.success) console.warn(`Failed to delete oldest IP ${oldestAuth.ip} from device ${oldestAuth.deviceId}: ${deleteOldestResult.message}`);
                 messageForUser = `IP ${newIpAddress} authorized on ${targetDevice.name}. Oldest IP ${oldestAuth.ip} (on ${deviceConfigs.find(d=>d.deviceId === oldestAuth.deviceId)?.name || 'unknown device'}) removed due to IP limit.`;
             }
         }
         const authorizeResult = await authorizeIpAction(newIpAddress, targetDeviceId);
         if (!authorizeResult.success) return { success: false, message: `ControlD authorization failed: ${authorizeResult.message}` };
         codeData.authorizedIps.push({ ip: newIpAddress, deviceId: targetDeviceId, authorizedAt: nowISO });
     }

     codeData.authorizedIps.sort((a, b) => new Date(a.authorizedAt).getTime() - new Date(b.authorizedAt).getTime());
     try { codeData.lastAuthorizedAt = nowISO; } catch { codeData.lastAuthorizedAt = null; }

     codes[codeIndex] = codeData; 
     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) {
        return {
            success: true, 
            message: 'IP authorized with ControlD, but failed to update local record. Please contact support.',
            dnsServers: [targetDevice.primaryDns, targetDevice.secondaryDns].filter(Boolean),
         };
     }

     console.log(`Successfully processed IP ${newIpAddress} on device ${targetDeviceId} for code ${accessCode}.`);
     return {
       success: true,
       message: messageForUser,
       dnsServers: [targetDevice.primaryDns, targetDevice.secondaryDns].filter(Boolean),
     };

   } catch (error) {
     console.error(`Error in authorizeIpWithCodeAction for ${accessCode}, IP ${newIpAddress}, Device ${targetDeviceId}:`, error);
     return { success: false, message: 'Unexpected server error.' };
   }
}

// --- Admin Actions for Device Configs ---
export async function getDeviceConfigsAction(): Promise<{ success: boolean; devices: DeviceConfig[]; message?: string }> {
    try {
        const devices = await readDeviceConfigs();
        devices.sort((a, b) => a.name.localeCompare(b.name));
        return { success: true, devices };
    } catch (error) {
        console.error("Error getting device configs:", error);
        return { success: false, devices: [], message: 'Failed to retrieve device configurations.' };
    }
}

export async function addDeviceConfigAction(
    name: string,
    deviceId: string,
    primaryDns: string,
    secondaryDns: string
): Promise<{ success: boolean; message: string; device?: DeviceConfig }> {
    if (!name || !deviceId || !primaryDns || !secondaryDns) {
        return { success: false, message: 'Name, Device ID, Primary DNS, and Secondary DNS are required.' };
    }
    if (!/^[a-zA-Z0-9]{10,}$/.test(deviceId)) {
        return { success: false, message: 'Invalid ControlD Device ID format. Must be alphanumeric and at least 10 characters.' };
    }
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/; // Corrected: \. instead of \\.
    if (!ipRegex.test(primaryDns)) return { success: false, message: 'Invalid Primary DNS IP format.'};
    if (!ipRegex.test(secondaryDns)) return { success: false, message: 'Invalid Secondary DNS IP format.'};

    try {
        const devices = await readDeviceConfigs();
        if (devices.some(d => d.deviceId === deviceId)) {
            return { success: false, message: `Device ID ${deviceId} already exists.` };
        }
        if (devices.some(d => d.name.toLowerCase() === name.toLowerCase())) {
            return { success: false, message: `Device name "${name}" already exists.` };
        }

        const newDevice: DeviceConfig = {
            id: uuidv4(),
            name,
            deviceId,
            primaryDns,
            secondaryDns,
            createdAt: formatISO(new Date()),
        };
        devices.push(newDevice);
        const writeSuccess = await writeDeviceConfigs(devices);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save the new device configuration.' };
        }
        return { success: true, message: 'Device configuration added successfully.', device: newDevice };
    } catch (error) {
        console.error('Error adding device config:', error);
        return { success: false, message: 'Server error while adding device.' };
    }
}

export async function updateDeviceConfigAction(
    id: string,
    updates: { name?: string; primaryDns?: string; secondaryDns?: string }
): Promise<{ success: boolean; message: string }> {
    if (!id) return { success: false, message: 'Device internal ID is required.' };

    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/; // Corrected: \. instead of \\.
    if (updates.primaryDns && !ipRegex.test(updates.primaryDns)) return { success: false, message: 'Invalid Primary DNS IP format.'};
    if (updates.secondaryDns && !ipRegex.test(updates.secondaryDns)) return { success: false, message: 'Invalid Secondary DNS IP format.'};
    
    if (updates.primaryDns && !updates.secondaryDns) return { success: false, message: 'If updating Primary DNS, Secondary DNS must also be provided.'};
    if (!updates.primaryDns && updates.secondaryDns) return { success: false, message: 'If updating Secondary DNS, Primary DNS must also be provided.'};


    if (Object.keys(updates).filter(k => updates[k as keyof typeof updates] !== undefined).length === 0) {
        return { success: true, message: 'No changes provided.' };
    }

    try {
        let devices = await readDeviceConfigs();
        const deviceIndex = devices.findIndex(d => d.id === id);
        if (deviceIndex === -1) {
            return { success: false, message: 'Device configuration not found.' };
        }

        const deviceToUpdate = devices[deviceIndex];
        let changed = false;

        if (updates.name && updates.name !== deviceToUpdate.name) {
             if (devices.some(d => d.id !== id && d.name.toLowerCase() === updates.name?.toLowerCase())) {
                return { success: false, message: `Another device with the name "${updates.name}" already exists.` };
            }
            deviceToUpdate.name = updates.name;
            changed = true;
        }
        if (updates.primaryDns && updates.secondaryDns) { 
            if(updates.primaryDns !== deviceToUpdate.primaryDns || updates.secondaryDns !== deviceToUpdate.secondaryDns) {
                deviceToUpdate.primaryDns = updates.primaryDns;
                deviceToUpdate.secondaryDns = updates.secondaryDns;
                changed = true;
            }
        }

        if (!changed) return { success: true, message: 'No effective changes detected.' };

        const writeSuccess = await writeDeviceConfigs(devices);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save updated device configuration.' };
        }
        return { success: true, message: 'Device configuration updated successfully.' };
    } catch (error) {
        console.error(`Error updating device config ${id}:`, error);
        return { success: false, message: 'Server error while updating device.' };
    }
}

export async function deleteDeviceConfigAction(id: string): Promise<{ success: boolean; message: string }> {
    if (!id) return { success: false, message: 'Device internal ID is required.' };
    try {
        let devices = await readDeviceConfigs();
        const deviceConfigToDelete = devices.find(d => d.id === id);
        if (!deviceConfigToDelete) return { success: true, message: 'Device configuration not found (already deleted).' };

        const accessCodes = await readAccessCodes();
        const isInUse = accessCodes.some(code =>
            code.authorizedIps.some(authIp => authIp.deviceId === deviceConfigToDelete.deviceId)
        );
        if (isInUse) {
            return { success: false, message: `Cannot delete device "${deviceConfigToDelete.name}". It is currently in use by one or more access codes. Please clear its usage first or delete the codes.` };
        }

        const updatedDevices = devices.filter(d => d.id !== id);
        const writeSuccess = await writeDeviceConfigs(updatedDevices);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save device configurations after deletion.' };
        }
        return { success: true, message: `Device configuration "${deviceConfigToDelete.name}" deleted successfully.` };
    } catch (error) {
        console.error(`Error deleting device config ${id}:`, error);
        return { success: false, message: 'Server error while deleting device.' };
    }
}

// --- Admin Authentication and Management Actions ---
export async function verifyAdminCredentials(username?: string, password?: string): Promise<{ success: boolean; message: string; admin?: AdminSessionData }> {
    const sudoUsername = process.env.SUDO_ADMIN_USERNAME;
    const sudoPassword = process.env.SUDO_ADMIN_PASSWORD;

    if (!sudoUsername || !sudoPassword) {
        return { success: false, message: 'Sudo admin credentials are not configured on the server.' };
    }

    if (username === sudoUsername && password === sudoPassword) {
        return {
            success: true,
            message: 'Sudo login successful.',
            admin: { 
                id: 'sudo_env_admin', 
                username: sudoUsername,
                role: 'sudo_env',
                maxAuthorizedIpsQuota: null, 
                currentAuthorizedIpsAllocated: 0, 
                adminAccountExpiresAt: null, // Sudo admin account never expires
                isActive: true,
                createdAt: new Date(0).toISOString(), 
            }
        };
    }

    const admins = await readAdministrators();
    const nonSudoAdmin = admins.find(admin => admin.username === username);

    if (nonSudoAdmin) {
        if (!nonSudoAdmin.isActive) {
            return { success: false, message: 'This admin account is inactive.' };
        }
        // Check if non-sudo admin account itself is expired
        if (nonSudoAdmin.adminAccountExpiresAt) {
            try {
                const expiry = parseISO(nonSudoAdmin.adminAccountExpiresAt);
                if (isValidDate(expiry) && !isNaN(expiry.getTime()) && isBefore(expiry, new Date())) {
                    return { success: false, message: 'This admin account has expired.' };
                }
            } catch { /* ignore parsing error */ }
        }

        // TODO: Replace with secure password verification (e.g., bcrypt.compare)
        const passwordMatch = await verifyPassword(password || '', nonSudoAdmin.password || '');
        if (passwordMatch) {
            const { password: _, ...adminSessionData } = nonSudoAdmin; 
            return { success: true, message: 'Admin login successful.', admin: adminSessionData as AdminSessionData };
        }
    }

    return { success: false, message: 'Invalid username or password.' };
}

export async function getAdministratorsAction(actingAdmin: AdminSessionData): Promise<{ success: boolean; admins: AdministratorData[]; message?: string }> {
    if (actingAdmin.role !== 'sudo_env') {
        return { success: false, admins: [], message: 'Unauthorized: Only sudo admins can manage administrators.' };
    }
    try {
        const admins = await readAdministrators();
        // Exclude password hashes/plain text passwords before sending to client
        const adminsForClient = admins.map(({ password, ...admin }) => admin);
        adminsForClient.sort((a,b) => a.username.localeCompare(b.username));
        return { success: true, admins: adminsForClient as AdministratorData[] };
    } catch (error) {
        console.error("Error getting administrators:", error);
        return { success: false, admins: [], message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
    }
}

export async function createAdministratorAction(
    actingAdmin: AdminSessionData,
    newAdminData: { 
        username: string; 
        passwordPlainText: string; 
        maxAuthorizedIpsQuota: number | null; 
        accountValidityValue: number;
        accountValidityUnit: 'days' | 'months' | 'years';
        notes?: string 
    }
): Promise<{ success: boolean; message: string; adminId?: string }> {
    if (actingAdmin.role !== 'sudo_env') {
        return { success: false, message: 'Unauthorized: Only sudo admins can create administrators.' };
    }
    if (!newAdminData.username || !newAdminData.passwordPlainText) {
        return { success: false, message: 'Username and password are required.' };
    }
    if (newAdminData.maxAuthorizedIpsQuota !== null && newAdminData.maxAuthorizedIpsQuota < 0) {
        return { success: false, message: 'IP Quota limits cannot be negative.' };
    }
    if (newAdminData.accountValidityValue <= 0 && newAdminData.accountValidityUnit !== 'days') { // Allow 0 days for never expires
        return { success: false, message: "Account validity must be positive for months/years, or 0 for unlimited days."}
    }


    try {
        const admins = await readAdministrators();
        if (admins.some(admin => admin.username === newAdminData.username) || newAdminData.username === process.env.SUDO_ADMIN_USERNAME) {
            return { success: false, message: `Username "${newAdminData.username}" is already taken.` };
        }
        
        const now = new Date();
        const adminAccountExpiresAt = calculateNewExpiryDate(now, newAdminData.accountValidityValue, newAdminData.accountValidityUnit);

        // TODO: Replace with secure password hashing (e.g., bcrypt.hash)
        const hashedPassword = await hashPassword(newAdminData.passwordPlainText);

        const newAdmin: AdministratorData = {
            id: uuidv4(),
            username: newAdminData.username,
            password: hashedPassword, // Store the (currently plain text) password
            role: 'admin', // All UI-created admins are 'admin' role
            maxAuthorizedIpsQuota: newAdminData.maxAuthorizedIpsQuota,
            currentAuthorizedIpsAllocated: 0,
            adminAccountExpiresAt: adminAccountExpiresAt,
            isActive: true,
            createdAt: formatISO(now),
            notes: newAdminData.notes || '',
        };
        admins.push(newAdmin);
        const writeSuccess = await writeAdministrators(admins);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save new administrator.' };
        }
        return { success: true, message: 'Administrator created successfully.', adminId: newAdmin.id };
    } catch (error) {
        console.error('Error creating administrator:', error);
        return { success: false, message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
    }
}

export async function updateAdministratorAction(
    actingAdmin: AdminSessionData,
    adminIdToUpdate: string,
    updates: { 
        passwordPlainText?: string; 
        maxAuthorizedIpsQuota?: number | null; 
        adminAccountExpiresAt?: string | null; // Allow direct update of expiry by sudo
        isActive?: boolean; 
        notes?: string 
    }
): Promise<{ success: boolean; message: string }> {
     if (actingAdmin.role !== 'sudo_env') {
        return { success: false, message: 'Unauthorized: Only sudo admins can update administrators.' };
    }
    if (!adminIdToUpdate) return { success: false, message: 'Administrator ID is required.' };
    if (adminIdToUpdate === 'sudo_env_admin') return { success: false, message: 'Sudo admin (.env) cannot be modified via this interface.'};

    if (updates.maxAuthorizedIpsQuota !== undefined && updates.maxAuthorizedIpsQuota !== null && updates.maxAuthorizedIpsQuota < 0) {
        return { success: false, message: 'IP Quota limits cannot be negative.' };
    }
    if (updates.adminAccountExpiresAt !== undefined && updates.adminAccountExpiresAt !== null && updates.adminAccountExpiresAt !== "") {
        try {
            const date = parseISO(updates.adminAccountExpiresAt);
            if (!isValidDate(date) || isNaN(date.getTime())) {
                return { success: false, message: 'Invalid admin account expiry date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or empty/null for unlimited.' };
            }
        } catch {
             return { success: false, message: 'Invalid admin account expiry date format parsing.' };
        }
    }


    try {
        let admins = await readAdministrators();
        const adminIndex = admins.findIndex(admin => admin.id === adminIdToUpdate);
        if (adminIndex === -1) {
            return { success: false, message: 'Administrator not found.' };
        }
        const adminToUpdate = admins[adminIndex];
        let changed = false;

        if (updates.passwordPlainText && updates.passwordPlainText.length > 0) {
            // TODO: Replace with secure password hashing
            adminToUpdate.password = await hashPassword(updates.passwordPlainText); 
            changed = true;
        }
        if (updates.maxAuthorizedIpsQuota !== undefined) {
            adminToUpdate.maxAuthorizedIpsQuota = updates.maxAuthorizedIpsQuota;
            changed = true;
        }
        if (updates.adminAccountExpiresAt !== undefined) { // Sudo can directly set expiry
            adminToUpdate.adminAccountExpiresAt = updates.adminAccountExpiresAt === "" ? null : updates.adminAccountExpiresAt;
            // If expiry is updated, consider also updating createdAt to reflect start of new term if renewed.
            // For simplicity, direct update doesn't change createdAt. Renew action handles this better.
            changed = true;
        }
        if (updates.isActive !== undefined && adminToUpdate.isActive !== updates.isActive) {
            adminToUpdate.isActive = updates.isActive;
            changed = true;
        }
        if (updates.notes !== undefined && adminToUpdate.notes !== updates.notes) {
            adminToUpdate.notes = updates.notes;
            changed = true;
        }

        if (!changed) return { success: true, message: 'No changes detected.' };

        const writeSuccess = await writeAdministrators(admins);
        return writeSuccess ? { success: true, message: 'Administrator updated successfully.' } : { success: false, message: 'Failed to save administrator updates.' };
    } catch (error) {
        console.error(`Error updating administrator ${adminIdToUpdate}:`, error);
        return { success: false, message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
    }
}

export async function renewAdministratorAccountAction(
    actingAdmin: AdminSessionData,
    adminIdToRenew: string,
    renewalValue: number,
    renewalUnit: 'days' | 'months' | 'years'
): Promise<{ success: boolean; message: string; newExpiryDate?: string | null }> {
    if (actingAdmin.role !== 'sudo_env') {
        return { success: false, message: 'Unauthorized: Only sudo admins can renew accounts.' };
    }
    if (!adminIdToRenew) return { success: false, message: 'Administrator ID required.' };
    if (renewalValue <= 0 && renewalUnit !== 'days') { // Allow 0 days for unlimited
        return { success: false, message: 'Renewal period must be positive for months/years.' };
    }

    try {
        let admins = await readAdministrators();
        const adminIndex = admins.findIndex(a => a.id === adminIdToRenew);
        if (adminIndex === -1) {
            return { success: false, message: 'Administrator not found.' };
        }
        const adminToRenew = admins[adminIndex];
        if (adminToRenew.role === 'sudo_env') return { success: false, message: 'Sudo admin account does not need renewal.' };

        const now = new Date();
        let baseDateForRenewal = now;
        if (adminToRenew.adminAccountExpiresAt) {
            try {
                const currentAdminExpiry = parseISO(adminToRenew.adminAccountExpiresAt);
                if (isValidDate(currentAdminExpiry) && !isNaN(currentAdminExpiry.getTime()) && isFuture(currentAdminExpiry)) {
                    baseDateForRenewal = currentAdminExpiry; // Renew from existing future expiry
                }
            } catch {}
        }
        
        const newAdminExpiryISO = calculateNewExpiryDate(baseDateForRenewal, renewalValue, renewalUnit);
        
        adminToRenew.adminAccountExpiresAt = newAdminExpiryISO === "" ? null : newAdminExpiryISO;
        adminToRenew.createdAt = formatISO(now); // Reset createdAt to mark start of new term
        adminToRenew.isActive = true; // Renewal should make them active
        
        admins[adminIndex] = adminToRenew;
        const writeSuccess = await writeAdministrators(admins);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save administrator renewal.' };
        }
        return { success: true, message: `Administrator ${adminToRenew.username} account renewed.`, newExpiryDate: adminToRenew.adminAccountExpiresAt };

    } catch (error) {
        console.error(`Error renewing admin account ${adminIdToRenew}:`, error);
        return { success: false, message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}`};
    }
}


export async function deleteAdministratorAction(actingAdmin: AdminSessionData, adminIdToDelete: string): Promise<{ success: boolean; message: string }> {
    if (actingAdmin.role !== 'sudo_env') {
        return { success: false, message: 'Unauthorized: Only sudo admins can delete administrators.' };
    }
    if (!adminIdToDelete) return { success: false, message: 'Administrator ID required.' };
    if (adminIdToDelete === 'sudo_env_admin') return { success: false, message: 'Sudo admin (.env) cannot be deleted.'};

    try {
        let admins = await readAdministrators();
        const adminToDelete = admins.find(admin => admin.id === adminIdToDelete);
        if (!adminToDelete) return { success: true, message: 'Administrator not found (already deleted).' };

        // Delete codes generated by this admin
        let allCodes = await readAccessCodes();
        const codesGeneratedByAdmin = allCodes.filter(code => code.generatedByAdminId === adminIdToDelete);
        let codesSuccessfullyDeleted = 0;
        let ipsSuccessfullyDeauthorized = 0;

        for (const code of codesGeneratedByAdmin) {
            let deauthSuccessCountForCode = 0;
            const totalIpsToClearForCode = code.authorizedIps.length;
            for (const authIp of [...code.authorizedIps]) {
                const deleteIpRes = await deleteIpAction(authIp.ip, authIp.deviceId);
                if (deleteIpRes.success) {
                    deauthSuccessCountForCode++;
                } else {
                    console.warn(`Failed to delete IP ${authIp.ip} for code ${code.code} during admin deletion: ${deleteIpRes.message}.`);
                }
            }
            ipsSuccessfullyDeauthorized += deauthSuccessCountForCode;
            // Even if some IPs failed to deauth, we still remove the code locally.
            codesSuccessfullyDeleted++;
        }
        
        const remainingCodes = allCodes.filter(code => code.generatedByAdminId !== adminIdToDelete);
        const writeCodesSuccess = await writeAccessCodes(remainingCodes);
        if (!writeCodesSuccess) {
             console.error(`Failed to write access codes after removing codes for admin ${adminIdToDelete}.`);
             // Continue to delete admin, but log error
        }
        
        const updatedAdmins = admins.filter(admin => admin.id !== adminIdToDelete);
        const writeAdminsSuccess = await writeAdministrators(updatedAdmins);

        let message = `Administrator "${adminToDelete.username}" deleted. `;
        message += `${codesSuccessfullyDeleted} associated access code(s) and ${ipsSuccessfullyDeauthorized} IP(s) processed for deletion.`;
        if (!writeAdminsSuccess) message += ' Failed to save administrator list after deletion.';
        if (!writeCodesSuccess && codesGeneratedByAdmin.length > 0) message += ' Failed to update access codes file after deleting associated codes.';

        return { 
            success: writeAdminsSuccess && (codesGeneratedByAdmin.length > 0 ? writeCodesSuccess : true), 
            message 
        };
    } catch (error) {
        console.error(`Error deleting administrator ${adminIdToDelete}:`, error);
        return { success: false, message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
    }
}


// --- Admin Actions for Access Codes ---
export async function getAccessCodesAction(actingAdmin: AdminSessionData | null): Promise<{ success: boolean; codes: AccessCodeData[]; message?: string }> {
    if (!actingAdmin) return {success: false, codes: [], message: "Not authenticated."};
    try {
        let codes = await readAccessCodes();
        // Cleanup expired codes (this should be done by the Sudo Admin or a cron job, not tied to every get request)
        // For now, keeping it simple and letting Sudo admin trigger it if needed or implicitly via deleteAccessCodeAction for expired codes
        // const cleanup = await cleanupExpiredCodesAction(codes, actingAdmin); 
        // if (!cleanup.success || cleanup.codesDeleted > 0 || cleanup.ipsDeleted > 0) {
        //      codes = await readAccessCodes(); 
        //      console.log(`Cleanup Result: ${cleanup.message}`);
        // }

        if (actingAdmin.role === 'admin') { 
            codes = codes.filter(code => code.generatedByAdminId === actingAdmin.id);
        }
        
        codes.sort((a, b) => {
             try {
                const dateA = parseISO(a.createdAt);
                const dateB = parseISO(b.createdAt);
                if (!isValidDate(dateA) || isNaN(dateA.getTime())) return 1;
                if (!isValidDate(dateB) || isNaN(dateB.getTime())) return -1;
                return dateB.getTime() - dateA.getTime();
             } catch { return 0; }
        });
        return { success: true, codes: codes };
    } catch (error) {
        console.error("Error getting access codes:", error);
        return { success: false, codes: [], message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
    }
}

export async function generateAccessCodeAction(
    actingAdmin: AdminSessionData,
    validityValue: number,
    validityUnit: 'days' | 'months' | 'years',
    ipLimit: number,
    notes?: string
): Promise<{ success: boolean; message: string; accessCode?: string }> {
   if (validityValue < 0 && validityUnit === 'days') return { success: false, message: 'Validity period cannot be negative (except 0 for unlimited days).' };
   if (validityValue <= 0 && (validityUnit === 'months' || validityUnit === 'years')) return { success: false, message: 'Month/Year validity must be positive.'};
   if (ipLimit <=0) return { success: false, message: 'IP limit must be at least 1.' };

    if (actingAdmin.role === 'admin') {
        let admins = await readAdministrators();
        const currentAdminData = admins.find(a => a.id === actingAdmin.id); // Get fresh data
        if (!currentAdminData) return { success: false, message: 'Admin account not found for quota check.' };

        if (!currentAdminData.isActive || (currentAdminData.adminAccountExpiresAt && isBefore(parseISO(currentAdminData.adminAccountExpiresAt), new Date()))) {
            return { success: false, message: "Your admin account is inactive or expired. Cannot generate codes."};
        }

        if (currentAdminData.maxAuthorizedIpsQuota !== null && (currentAdminData.currentAuthorizedIpsAllocated + ipLimit) > currentAdminData.maxAuthorizedIpsQuota) {
            return { success: false, message: `IP allocation quota exceeded. Requested: ${ipLimit} IPs, Used: ${currentAdminData.currentAuthorizedIpsAllocated}, Limit: ${currentAdminData.maxAuthorizedIpsQuota}.` };
        }
        // Day quota for individual code generation is removed, admin account expiry is the new mechanism
    }


   const newCodeValue = generateAccessCode();
   const expiresAt = calculateNewExpiryDate(new Date(), validityValue, validityUnit);
   let createdAtISO: string;
    try { createdAtISO = formatISO(new Date()); } catch { createdAtISO = new Date(0).toISOString(); }

   const newCodeData: AccessCodeData = {
     id: newCodeValue,
     code: newCodeValue,
     createdAt: createdAtISO,
     originalValidityValue: validityValue,
     originalValidityUnit: validityUnit,
     expiresAt: expiresAt,
     isActive: true,
     ipLimit: ipLimit,
     authorizedIps: [],
     lastAuthorizedAt: null,
     notes: notes || '',
     generatedByAdminId: actingAdmin.id,
   };

   try {
     const codes = await readAccessCodes();
     if (codes.some(c => c.code === newCodeValue)) return { success: false, message: 'Code generation collision. Try again.' };
     codes.push(newCodeData);
     const writeSuccessCodes = await writeAccessCodes(codes);
     if (!writeSuccessCodes) return { success: false, message: 'Failed to save new access code.' };

     if (actingAdmin.role === 'admin') {
         let admins = await readAdministrators();
         const adminIndex = admins.findIndex(a => a.id === actingAdmin.id);
         if (adminIndex !== -1) {
             admins[adminIndex].currentAuthorizedIpsAllocated += ipLimit;
             // Day quota accumulation is removed
             await writeAdministrators(admins);
         }
     }

     return { success: true, message: 'Access code generated.', accessCode: newCodeValue };
   } catch (error) {
     return { success: false, message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
   }
}

export async function deactivateAccessCodeAction(actingAdmin: AdminSessionData, accessCodeId: string): Promise<{ success: boolean; message: string }> {
   if (!accessCodeId) return { success: false, message: 'Access code ID required.' };
   try {
     let codes = await readAccessCodes();
     const codeIndex = codes.findIndex(c => c.id === accessCodeId);
     if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
     
     if (actingAdmin.role === 'admin' && codes[codeIndex].generatedByAdminId !== actingAdmin.id) {
         return { success: false, message: 'Unauthorized: You can only modify codes you generated.'};
     }
     if (actingAdmin.role === 'admin' && actingAdmin.adminAccountExpiresAt && isBefore(parseISO(actingAdmin.adminAccountExpiresAt), new Date())) {
        return { success: false, message: "Your admin account is expired. Cannot modify codes."};
     }

     if (!codes[codeIndex].isActive) return { success: true, message: `Code already inactive.` };
     codes[codeIndex].isActive = false;
     const writeSuccess = await writeAccessCodes(codes);
     return writeSuccess ? { success: true, message: `Code deactivated.` } : { success: false, message: 'Failed to save deactivated code.' };
   } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function reactivateAccessCodeAction(actingAdmin: AdminSessionData, accessCodeId: string): Promise<{ success: boolean; message: string }> {
    if (!accessCodeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === accessCodeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };

        if (actingAdmin.role === 'admin' && codes[codeIndex].generatedByAdminId !== actingAdmin.id) {
            return { success: false, message: 'Unauthorized: You can only modify codes you generated.'};
        }
        if (actingAdmin.role === 'admin' && actingAdmin.adminAccountExpiresAt && isBefore(parseISO(actingAdmin.adminAccountExpiresAt), new Date())) {
             return { success: false, message: "Your admin account is expired. Cannot reactivate codes."};
        }


        if (codes[codeIndex].expiresAt) {
            try {
                 const expiresAtDate = parseISO(codes[codeIndex].expiresAt);
                 if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, new Date())) {
                    console.warn(`Attempt to reactivate expired code ${codes[codeIndex].code}. Expiry: ${codes[codeIndex].expiresAt}. Code remains inactive.`);
                    return { success: false, message: `Code is expired. Please renew it to make it active.` };
                 }
            } catch { /* ignore parse error, proceed */ }
        }
        if (codes[codeIndex].isActive) return { success: true, message: `Code already active.` };
        codes[codeIndex].isActive = true;
        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess ? { success: true, message: `Code reactivated.` } : { success: false, message: 'Failed to save reactivated code.' };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function updateAccessCodeAction(
    actingAdmin: AdminSessionData,
    codeId: string,
    updates: { expiresAt?: string; notes?: string; ipLimit?: number }
): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID is required.' };

    let validatedExpiresAt: string | undefined | null = undefined; 
    if (updates.expiresAt !== undefined) {
        if (updates.expiresAt === "" || updates.expiresAt === null) {
            validatedExpiresAt = null; 
        } else {
            try {
                const date = parseISO(updates.expiresAt);
                if (!isValidDate(date) || isNaN(date.getTime())) {
                    return { success: false, message: 'Invalid expiry date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or leave empty/null for unlimited.' };
                }
                validatedExpiresAt = date.toISOString();
            } catch {
                return { success: false, message: 'Invalid expiry date format parsing.' };
            }
        }
    }
    if (updates.ipLimit !== undefined && updates.ipLimit <= 0) {
        return { success: false, message: "IP Limit must be a positive number."};
    }


    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        const codeToUpdate = codes[codeIndex];

        if (actingAdmin.role === 'admin' && codeToUpdate.generatedByAdminId !== actingAdmin.id) {
            return { success: false, message: 'Unauthorized: You can only modify codes you generated.'};
        }
         if (actingAdmin.role === 'admin' && actingAdmin.adminAccountExpiresAt && isBefore(parseISO(actingAdmin.adminAccountExpiresAt), new Date())) {
             return { success: false, message: "Your admin account is expired. Cannot update codes."};
        }


        let changed = false;
        let ipLimitDelta = 0;

        if (validatedExpiresAt !== undefined && codeToUpdate.expiresAt !== (validatedExpiresAt === null ? "" : validatedExpiresAt) ) {
             if (actingAdmin.role === 'admin') { // Non-sudo admins cannot change code expiry via direct edit, only renew.
                 return { success: false, message: 'Non-sudo admins can only change code expiry via the Renew action.' };
            }
            // Sudo admin can change expiry directly
            codeToUpdate.expiresAt = validatedExpiresAt === null ? "" : validatedExpiresAt;
            codeToUpdate.originalValidityValue = 0; // Mark as direct edit, not renewable from original values
            codeToUpdate.originalValidityUnit = 'days';
            changed = true;
        }
        if (updates.notes !== undefined && codeToUpdate.notes !== updates.notes) {
            codeToUpdate.notes = updates.notes;
            changed = true;
        }
        if (updates.ipLimit !== undefined && codeToUpdate.ipLimit !== updates.ipLimit) {
            const newIpLimit = updates.ipLimit;
            ipLimitDelta = newIpLimit - codeToUpdate.ipLimit;

            if (actingAdmin.role === 'admin') {
                let admins = await readAdministrators();
                const adminToUpdateQuota = admins.find(a => a.id === actingAdmin.id); 
                if (!adminToUpdateQuota) return { success: false, message: "Admin account not found for quota check."};
                if (adminToUpdateQuota.maxAuthorizedIpsQuota !== null && (adminToUpdateQuota.currentAuthorizedIpsAllocated + ipLimitDelta) > adminToUpdateQuota.maxAuthorizedIpsQuota) {
                     return { success: false, message: `Updating IP limit would exceed your IP allocation quota. Change: ${ipLimitDelta > 0 ? '+' : ''}${ipLimitDelta}, Current Allocation: ${adminToUpdateQuota.currentAuthorizedIpsAllocated}, Limit: ${adminToUpdateQuota.maxAuthorizedIpsQuota}.`};
                }
            }

            if (codeToUpdate.authorizedIps.length > newIpLimit) {
                codeToUpdate.authorizedIps.sort((a,b) => new Date(a.authorizedAt).getTime() - new Date(b.authorizedAt).getTime());
                const ipsToDeauthorize = codeToUpdate.authorizedIps.splice(0, codeToUpdate.authorizedIps.length - newIpLimit);
                for (const authIp of ipsToDeauthorize) {
                    console.log(`IP Limit reduced for code ${codeToUpdate.code} to ${newIpLimit}. De-authorizing surplus IP ${authIp.ip} from device ${authIp.deviceId}.`);
                    await deleteIpAction(authIp.ip, authIp.deviceId);
                }
            }
            codeToUpdate.ipLimit = newIpLimit;
            changed = true;
        }

        if (!changed) return { success: true, message: 'No changes detected.' };
        
        codes[codeIndex] = codeToUpdate;
        const writeSuccessCodes = await writeAccessCodes(codes);
        if (!writeSuccessCodes) {
            return { success: false, message: 'Failed to save updated code.' };
        }

        if (ipLimitDelta !== 0 && actingAdmin.role === 'admin') {
            let admins = await readAdministrators();
            const adminIndex = admins.findIndex(a => a.id === actingAdmin.id);
            if (adminIndex !== -1) {
                admins[adminIndex].currentAuthorizedIpsAllocated += ipLimitDelta;
                await writeAdministrators(admins);
            }
        }

        return { success: true, message: 'Access code updated.' };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function renewAccessCodeAction(
    actingAdmin: AdminSessionData,
    codeId: string,
    renewalValue: number,
    renewalUnit: 'days' | 'months' | 'years'
): Promise<{ success: boolean; message: string; newExpiryDate?: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    if (renewalValue <= 0 && renewalUnit !== 'days') { 
        return { success: false, message: 'Renewal period must be positive for months/years (or 0 for unlimited days).' };
    }
     if (actingAdmin.role === 'admin' && actingAdmin.adminAccountExpiresAt && isBefore(parseISO(actingAdmin.adminAccountExpiresAt), new Date())) {
        return { success: false, message: "Your admin account is expired. Cannot renew codes."};
    }


    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        const codeToRenew = codes[codeIndex];

        if (actingAdmin.role === 'admin' && codeToRenew.generatedByAdminId !== actingAdmin.id) {
            return { success: false, message: 'Unauthorized: You can only renew codes you generated.'};
        }
        
        // Day quota check for non-sudo admins is removed from individual code renewal. Admin account must be active.

        const now = new Date();
        let baseDateForRenewal = new Date(now); 

        if (codeToRenew.expiresAt && codeToRenew.expiresAt !== "") {
            try {
                const currentExpiryDate = parseISO(codeToRenew.expiresAt);
                if (isValidDate(currentExpiryDate) && !isNaN(currentExpiryDate.getTime()) && isFuture(currentExpiryDate)) {
                    baseDateForRenewal = new Date(currentExpiryDate); 
                }
            } catch (error){
                console.warn(`Could not parse existing expiry date "${codeToRenew.expiresAt}" for code ${codeId}. Renewing from current date. Error: ${error}`);
            }
        }
        
        const newExpiryDateISO = calculateNewExpiryDate(baseDateForRenewal, renewalValue, renewalUnit);

        codeToRenew.expiresAt = newExpiryDateISO;
        codeToRenew.isActive = true; 
        codeToRenew.originalValidityValue = renewalValue; // Store the latest renewal values
        codeToRenew.originalValidityUnit = renewalUnit;

        codes[codeIndex] = codeToRenew;
        const writeSuccessCodes = await writeAccessCodes(codes);
        if (!writeSuccessCodes) {
            return { success: false, message: 'Failed to save renewed code.' };
        }
        
        // IP and day quotas for admin are handled at code generation/ipLimit update, not simple renewal of code's own expiry

        return { success: true, message: `Code renewed for ${renewalValue} ${renewalUnit}.`, newExpiryDate: newExpiryDateISO };
    } catch (e) {
        console.error(`Error in renewAccessCodeAction for ${codeId} with ${renewalValue} ${renewalUnit}:`, e);
        return { success: false, message: `Server error: ${e instanceof Error ? e.message : "Unknown error during renewal."}`};
    }
}


export async function clearAuthorizedIpForCodeAction(actingAdmin: AdminSessionData, codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        const codeData = codes[codeIndex];

        if (actingAdmin.role === 'admin' && codeData.generatedByAdminId !== actingAdmin.id) {
            return { success: false, message: 'Unauthorized: You can only clear IPs for codes you generated.'};
        }
         if (actingAdmin.role === 'admin' && actingAdmin.adminAccountExpiresAt && isBefore(parseISO(actingAdmin.adminAccountExpiresAt), new Date())) {
             return { success: false, message: "Your admin account is expired. Cannot clear IPs for codes."};
        }


        if (codeData.authorizedIps.length === 0) {
            return { success: true, message: 'No IPs currently authorized for this code.' };
        }

        let deauthSuccessCount = 0;
        const totalIpsToClear = codeData.authorizedIps.length;

        for (const authIp of [...codeData.authorizedIps]) { 
            console.log(`Clearing IP ${authIp.ip} from device ${authIp.deviceId} for code ${codeData.code}.`);
            const deleteResult = await deleteIpAction(authIp.ip, authIp.deviceId);
            if (deleteResult.success) {
                deauthSuccessCount++;
            } else {
                console.warn(`Failed to delete IP ${authIp.ip} from ControlD device ${authIp.deviceId}: ${deleteResult.message}.`);
            }
        }

        codeData.authorizedIps = []; 
        
        codes[codeIndex] = codeData;
        const writeSuccess = await writeAccessCodes(codes);
        let message = `Cleared ${deauthSuccessCount} of ${totalIpsToClear} authorized IPs from ControlD.`;
        if (!writeSuccess) message += ' Failed to update local code record.';

        return { success: writeSuccess && deauthSuccessCount === totalIpsToClear, message };
    } catch (e) {
        console.error(`Error in clearAuthorizedIpForCodeAction for ${codeId}:`, e);
        return { success: false, message: `Server error: ${e instanceof Error ? e.message : "Unknown error"}`};
    }
}

export async function deleteAccessCodeAction(actingAdmin: AdminSessionData | null, codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: true, message: 'Code not found (already deleted).' };

        const codeToDelete = codes[codeIndex];
        
        if (actingAdmin) { 
            if (actingAdmin.role === 'admin' && codeToDelete.generatedByAdminId !== actingAdmin.id) {
                 return { success: false, message: 'Unauthorized: You can only delete codes you generated.'};
            }
            if (actingAdmin.role === 'admin' && actingAdmin.adminAccountExpiresAt && isBefore(parseISO(actingAdmin.adminAccountExpiresAt), new Date())) {
                return { success: false, message: "Your admin account is expired. Cannot delete codes."};
            }
        }


        const authorizedIpsCopy = [...codeToDelete.authorizedIps];

        if (authorizedIpsCopy.length > 0) {
            console.log(`Deleting code ${codeToDelete.code}. Attempting to remove its ${authorizedIpsCopy.length} authorized IP(s).`);
            let deauthSuccessCount = 0;
            for (const authIp of authorizedIpsCopy) {
                 const deleteIpRes = await deleteIpAction(authIp.ip, authIp.deviceId);
                 if (deleteIpRes.success) {
                    deauthSuccessCount++;
                 } else {
                    console.warn(`Failed to delete IP ${authIp.ip} for code ${codeToDelete.code} from ControlD: ${deleteIpRes.message}.`);
                 }
            }
            console.log(`Successfully de-authorized ${deauthSuccessCount} of ${authorizedIpsCopy.length} IPs from ControlD for code ${codeToDelete.code}.`);
        }

        codes.splice(codeIndex, 1); 
        const writeSuccessCodes = await writeAccessCodes(codes);

        if (!writeSuccessCodes) {
            return { success: false, message: `Code IPs cleared from ControlD (if any), but failed to remove the code from local storage. Contact support.` };
        }

        // Adjust quotas if a non-sudo admin (identified by actingAdmin or codeToDelete.generatedByAdminId if actingAdmin is null for cleanup)
        const generatingAdminId = codeToDelete.generatedByAdminId;
        if (generatingAdminId !== 'sudo_env') {
            let admins = await readAdministrators();
            const adminIdx = admins.findIndex(a => a.id === generatingAdminId);
            if (adminIdx !== -1 && admins[adminIdx].role === 'admin') { 
                admins[adminIdx].currentAuthorizedIpsAllocated = Math.max(0, admins[adminIdx].currentAuthorizedIpsAllocated - codeToDelete.ipLimit);
                // Day quota refund based on original duration is removed
                await writeAdministrators(admins);
            }
        }


        return { success: true, message: `Access code ${codeToDelete.code} and its authorized IP(s) (if any) deleted successfully.` };
    } catch (e) {
        console.error(`Server error during deleteAccessCodeAction for ${codeId}:`, e);
        return { success: false, message: `Server error while deleting code.`};
    }
}

export async function cleanupExpiredCodesAction(currentCodes?: AccessCodeData[], actingAdmin?: AdminSessionData | null): Promise<CleanupResult> {
    const codesToProcess = currentCodes || await readAccessCodes();
    const now = new Date();
    let codesDeletedCount = 0;
    let totalIpsDeauthAttempted = 0; 
    
    const codesRemainingAfterCleanup: AccessCodeData[] = [];

    for (const code of codesToProcess) {
        let isExpired = false;
        if (code.expiresAt && code.expiresAt !== "") {
            try {
                const expiresAtDate = parseISO(code.expiresAt);
                if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, now)) {
                    isExpired = true;
                }
            } catch (error) {
                console.error(`Error parsing expiry for code ${code.code} ("${code.expiresAt}"):`, error);
            }
        }

        if (isExpired) {
            console.log(`Expired code found: ${code.code}. Attempting to delete and de-authorize IPs.`);
            const deleteResult = await deleteAccessCodeAction(null, code.id); // actingAdmin is null for automated cleanup
            if (deleteResult.success) {
                codesDeletedCount++;
                totalIpsDeauthAttempted += code.ipLimit; 
            } else {
                console.warn(`Failed to delete expired code ${code.code}: ${deleteResult.message}. It will be kept for now.`);
                codesRemainingAfterCleanup.push(code); 
            }
        } else {
            codesRemainingAfterCleanup.push(code);
        }
    }

    let anyFileWriteFailed = false;
    if (codesDeletedCount > 0) { 
        const writeSuccess = await writeAccessCodes(codesRemainingAfterCleanup);
        if (!writeSuccess) {
            anyFileWriteFailed = true;
            console.error("Failed to write access codes file after cleaning up expired codes.");
        }
    }

    let finalMessage = `Cleanup processed. ${codesDeletedCount} expired codes processed for deletion.`;
    if (totalIpsDeauthAttempted > 0) {
        finalMessage += ` Approximately ${totalIpsDeauthAttempted} IP slots associated with these codes were cleared.`;
    }
    if (anyFileWriteFailed) {
        finalMessage += " WARNING: File write operation for access codes during cleanup may not have completed successfully. Check logs.";
    }
    
    return {
        success: !anyFileWriteFailed,
        message: finalMessage,
        codesDeleted: codesDeletedCount,
        ipsDeleted: totalIpsDeauthAttempted, 
        ipsFailedToDelete: 0, 
    };
}

export async function recalculateAdminUsage(adminId: string): Promise<boolean> {
    const allAdmins = await readAdministrators();
    const adminIndex = allAdmins.findIndex(a => a.id === adminId && a.role === 'admin');
    if (adminIndex === -1) {
        console.warn(`Admin ${adminId} not found or not a non-sudo admin for usage recalculation.`);
        return false;
    }

    const adminToUpdate = allAdmins[adminIndex];
    const allCodes = await readAccessCodes();
    
    let newCurrentAuthorizedIpsAllocated = 0;
    // currentCodeGenerationDaysUsed is no longer tracked this way

    allCodes.filter(code => code.generatedByAdminId === adminId).forEach(code => {
        newCurrentAuthorizedIpsAllocated += code.ipLimit;
    });

    adminToUpdate.currentAuthorizedIpsAllocated = newCurrentAuthorizedIpsAllocated;

    return writeAdministrators(allAdmins);
}

    



