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
    expiresAt: string; // ISO string, empty for unlimited
    isActive: boolean;
    ipLimit: number; // Max number of IPs that can be authorized simultaneously by this code
    authorizedIps: AuthorizedIpInfo[]; // List of currently authorized IPs with their device and timestamp
    lastAuthorizedAt: string | null; // Timestamp of the last successful authorization event for this code
    notes?: string; // Admin notes for this code
    generatedByAdminId: string; // ID of the admin who generated this code
}

export interface AdministratorData {
    id: string; // UUID
    username: string;
    password?: string; // Plain text for now - TODO: Implement proper hashing
    role: 'sudo_env' | 'admin'; // sudo_env for .env admin, 'admin' for UI-created admins
    maxCodeGenerationDays: number | null; // null for unlimited (sudo_env)
    currentCodeGenerationDaysUsed: number;
    maxCodeGenerationCount: number | null; // null for unlimited (sudo_env)
    currentCodeGenerationCountUsed: number;
    isActive: boolean;
    createdAt: string;
    notes?: string; // Notes about this admin account
}

// For session state after login
export interface AdminSessionData extends AdministratorData {
    // password field will be omitted for session for security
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
    // TODO: Replace with bcrypt or other strong hashing library
    // For now, storing plain text or a reversible "hash" for prototype
    console.warn("SECURITY WARNING: Storing plain text password. Implement proper hashing.");
    return password; // Plain text for now
}

async function verifyPassword(password: string, storedPasswordOrHash: string): Promise<boolean> {
    // TODO: Replace with bcrypt.compare or equivalent
    console.warn("SECURITY WARNING: Verifying plain text password. Implement proper hashing.");
    return password === storedPasswordOrHash; // Plain text comparison
}


// --- File System Helper Functions for Administrators ---
async function readAdministrators(): Promise<AdministratorData[]> {
  try {
    await fs.access(ADMINISTRATORS_DATA_FILE_PATH);
    const fileContent = await fs.readFile(ADMINISTRATORS_DATA_FILE_PATH, 'utf-8');
    const admins = JSON.parse(fileContent);
    if (!Array.isArray(admins)) {
        console.error("Administrators data file does not contain a valid JSON array.");
        return [];
    }
    return admins.map((admin: any) => ({
        id: admin.id || uuidv4(),
        username: admin.username || '',
        password: admin.password || '', // Storing plain for now
        role: admin.role === 'admin' ? 'admin' : 'admin', // Default new admins to 'admin'
        maxCodeGenerationDays: typeof admin.maxCodeGenerationDays === 'number' ? admin.maxCodeGenerationDays : null,
        currentCodeGenerationDaysUsed: typeof admin.currentCodeGenerationDaysUsed === 'number' ? admin.currentCodeGenerationDaysUsed : 0,
        maxCodeGenerationCount: typeof admin.maxCodeGenerationCount === 'number' ? admin.maxCodeGenerationCount : null,
        currentCodeGenerationCountUsed: typeof admin.currentCodeGenerationCountUsed === 'number' ? admin.currentCodeGenerationCountUsed : 0,
        isActive: typeof admin.isActive === 'boolean' ? admin.isActive : false,
        createdAt: admin.createdAt || new Date(0).toISOString(),
        notes: admin.notes || '',
    }));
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
    // Omit password before writing if we were to hash, but since it's plain, we write it.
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
        createdAt: device.createdAt || new Date(0).toISOString(),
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
            else if (code.expiresAt !== "") expiresAtISO = new Date(0).toISOString();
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
       } else if (typeof code.authorizedIp === 'string' && typeof code.authorizedOnDeviceId === 'string') { // Migration from old single IP structure
            // This path is for codes created before multi-IP-per-code was introduced.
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
          expiresAt: expiresAtISO,
          isActive: typeof code.isActive === 'boolean' ? code.isActive : false,
          ipLimit: typeof code.ipLimit === 'number' && code.ipLimit > 0 ? code.ipLimit : 1,
          authorizedIps: migratedAuthorizedIps,
          lastAuthorizedAt: lastAuthorizedAtISO,
          notes: code.notes || '',
          generatedByAdminId: code.generatedByAdminId || 'sudo_env', // Default to sudo_env if missing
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

function calculateExpiryDate(value: number, unit: 'days' | 'months' | 'years'): string {
    if (value <= 0 && unit === 'days') return ""; // 0 days means unlimited
    if (value <=0 && (unit === 'months' || unit === 'years')) return ""; // 0 months/years should also mean unlimited for simplicity or error
    
    const now = new Date();
    let expiryDate = now;

    try {
        if (unit === 'days') expiryDate = addDays(now, value);
        else if (unit === 'months') expiryDate = addMonths(now, value);
        else if (unit === 'years') expiryDate = addYears(now, value);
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

  const ipRegex = /^(?:[0-9]{1,3}\\.){3}[0-9]{1,3}$/;
  if (!ipRegex.test(ipAddress)) {
      return { success: false, message: 'Invalid IP address format.' };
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
   const ipRegex = /^(?:[0-9]{1,3}\\.){3}[0-9]{1,3}$/;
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

     if (!codeData.isActive) return { success: false, message: 'Access code is not active.' };

     if (codeData.expiresAt) {
         try {
             const expiresAtDate = parseISO(codeData.expiresAt);
             if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, new Date())) {
                 console.log(`Code ${accessCode} expired. Deleting code.`);
                 // Pass actingAdmin as null or a system identifier if needed by deleteAccessCodeAction's future signature
                 await deleteAccessCodeAction(codeData.id, null);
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
                 messageForUser = `IP ${newIpAddress} authorized on ${targetDevice.name}. Oldest IP ${oldestAuth.ip} on ${oldestAuth.deviceId} removed due to limit.`;
             }
         }
         const authorizeResult = await authorizeIpAction(newIpAddress, targetDeviceId);
         if (!authorizeResult.success) return { success: false, message: `ControlD authorization failed: ${authorizeResult.message}` };
         codeData.authorizedIps.push({ ip: newIpAddress, deviceId: targetDeviceId, authorizedAt: nowISO });
     }

     codeData.authorizedIps.sort((a, b) => new Date(a.authorizedAt).getTime() - new Date(b.authorizedAt).getTime());
     try { codeData.lastAuthorizedAt = nowISO; } catch { codeData.lastAuthorizedAt = null; }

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
    const ipRegex = /^(?:[0-9]{1,3}\\.){3}[0-9]{1,3}$/;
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

    const ipRegex = /^(?:[0-9]{1,3}\\.){3}[0-9]{1,3}$/;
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
                id: 'sudo_env_admin', // Special ID for env-based sudo
                username: sudoUsername,
                role: 'sudo_env',
                maxCodeGenerationDays: null, // Unlimited
                currentCodeGenerationDaysUsed: 0,
                maxCodeGenerationCount: null, // Unlimited
                currentCodeGenerationCountUsed: 0,
                isActive: true,
                createdAt: new Date(0).toISOString(), // Epoch for sudo_env admin
            }
        };
    }

    // Check non-sudo admins from administrators.json
    const admins = await readAdministrators();
    const nonSudoAdmin = admins.find(admin => admin.username === username);

    if (nonSudoAdmin) {
        if (!nonSudoAdmin.isActive) {
            return { success: false, message: 'This admin account is inactive.' };
        }
        // TODO: Replace with secure password verification (e.g., bcrypt)
        const passwordMatch = await verifyPassword(password || '', nonSudoAdmin.password || '');
        if (passwordMatch) {
            const { password: _, ...adminSessionData } = nonSudoAdmin; // Exclude password from session data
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
        // Exclude passwords from being sent to client, even for sudo admin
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
    newAdminData: { username: string; passwordPlainText: string; maxCodeGenerationDays: number | null; maxCodeGenerationCount: number | null; notes?: string }
): Promise<{ success: boolean; message: string; adminId?: string }> {
    if (actingAdmin.role !== 'sudo_env') {
        return { success: false, message: 'Unauthorized: Only sudo admins can create administrators.' };
    }
    if (!newAdminData.username || !newAdminData.passwordPlainText) {
        return { success: false, message: 'Username and password are required.' };
    }
    if ((newAdminData.maxCodeGenerationDays !== null && newAdminData.maxCodeGenerationDays < 0) || (newAdminData.maxCodeGenerationCount !== null && newAdminData.maxCodeGenerationCount < 0)) {
        return { success: false, message: 'Quota limits cannot be negative.' };
    }

    try {
        const admins = await readAdministrators();
        if (admins.some(admin => admin.username === newAdminData.username) || newAdminData.username === process.env.SUDO_ADMIN_USERNAME) {
            return { success: false, message: `Username "${newAdminData.username}" is already taken.` };
        }

        // TODO: Implement proper password hashing (e.g. bcrypt)
        // const hashedPassword = await hashPassword(newAdminData.passwordPlainText);

        const newAdmin: AdministratorData = {
            id: uuidv4(),
            username: newAdminData.username,
            password: newAdminData.passwordPlainText, // Storing plain text for now
            role: 'admin',
            maxCodeGenerationDays: newAdminData.maxCodeGenerationDays,
            currentCodeGenerationDaysUsed: 0,
            maxCodeGenerationCount: newAdminData.maxCodeGenerationCount,
            currentCodeGenerationCountUsed: 0,
            isActive: true,
            createdAt: formatISO(new Date()),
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
    updates: { passwordPlainText?: string; maxCodeGenerationDays?: number | null; maxCodeGenerationCount?: number | null; isActive?: boolean; notes?: string }
): Promise<{ success: boolean; message: string }> {
     if (actingAdmin.role !== 'sudo_env') {
        return { success: false, message: 'Unauthorized: Only sudo admins can update administrators.' };
    }
    if (!adminIdToUpdate) return { success: false, message: 'Administrator ID is required.' };
    if (adminIdToUpdate === 'sudo_env_admin') return { success: false, message: 'Sudo admin (.env) cannot be modified via this interface.'};

    if ((updates.maxCodeGenerationDays !== undefined && updates.maxCodeGenerationDays !== null && updates.maxCodeGenerationDays < 0) ||
        (updates.maxCodeGenerationCount !== undefined && updates.maxCodeGenerationCount !== null && updates.maxCodeGenerationCount < 0)) {
        return { success: false, message: 'Quota limits cannot be negative.' };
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
            // TODO: Implement proper password hashing
            adminToUpdate.password = updates.passwordPlainText; // Storing plain text
            changed = true;
        }
        if (updates.maxCodeGenerationDays !== undefined) {
            adminToUpdate.maxCodeGenerationDays = updates.maxCodeGenerationDays;
            changed = true;
        }
        if (updates.maxCodeGenerationCount !== undefined) {
            adminToUpdate.maxCodeGenerationCount = updates.maxCodeGenerationCount;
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

export async function deleteAdministratorAction(actingAdmin: AdminSessionData, adminIdToDelete: string): Promise<{ success: boolean; message: string }> {
    if (actingAdmin.role !== 'sudo_env') {
        return { success: false, message: 'Unauthorized: Only sudo admins can delete administrators.' };
    }
    if (!adminIdToDelete) return { success: false, message: 'Administrator ID required.' };
    if (adminIdToDelete === 'sudo_env_admin') return { success: false, message: 'Sudo admin (.env) cannot be deleted.'};


    try {
        let admins = await readAdministrators();
        const initialLength = admins.length;
        admins = admins.filter(admin => admin.id !== adminIdToDelete);

        if (admins.length === initialLength) {
            return { success: true, message: 'Administrator not found (already deleted).' };
        }

        // Optional: Decide what to do with codes generated by this admin.
        // For now, codes remain but will be orphaned or attributable to a deleted admin.
        // A future enhancement could be to reassign them or delete them.
        // console.log(`Admin ${adminIdToDelete} deleted. Their generated codes are now orphaned.`);

        const writeSuccess = await writeAdministrators(admins);
        return writeSuccess ? { success: true, message: 'Administrator deleted successfully.' } : { success: false, message: 'Failed to save administrator list after deletion.' };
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
        const cleanup = await cleanupExpiredCodesAction(codes, actingAdmin);
        if (!cleanup.success || cleanup.codesDeleted > 0 || cleanup.ipsDeleted > 0) {
             codes = await readAccessCodes();
             console.log(`Cleanup Result: ${cleanup.message}`);
        }

        if (actingAdmin.role === 'admin') { // Non-sudo admin
            codes = codes.filter(code => code.generatedByAdminId === actingAdmin.id);
        }
        // Sudo_env admin sees all codes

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

    let daysForQuota = 0;
    if (validityUnit === 'days') daysForQuota = validityValue;
    else if (validityUnit === 'months') daysForQuota = validityValue * 30; // Approximate for quota
    else if (validityUnit === 'years') daysForQuota = validityValue * 365; // Approximate for quota

    if (actingAdmin.role === 'admin') { // Non-sudo admin checks
        const adminToUpdateQuota = (await readAdministrators()).find(a => a.id === actingAdmin.id);
        if (!adminToUpdateQuota) return { success: false, message: 'Admin account not found for quota check.' };

        if (adminToUpdateQuota.maxCodeGenerationCount !== null && (adminToUpdateQuota.currentCodeGenerationCountUsed + 1) > adminToUpdateQuota.maxCodeGenerationCount) {
            return { success: false, message: `Code generation limit reached (${adminToUpdateQuota.currentCodeGenerationCountUsed}/${adminToUpdateQuota.maxCodeGenerationCount}).` };
        }
        if (adminToUpdateQuota.maxCodeGenerationDays !== null && (adminToUpdateQuota.currentCodeGenerationDaysUsed + daysForQuota) > adminToUpdateQuota.maxCodeGenerationDays && daysForQuota > 0) {
            return { success: false, message: `Code day quota exceeded. Requested: ${daysForQuota} days, Used: ${adminToUpdateQuota.currentCodeGenerationDaysUsed}, Limit: ${adminToUpdateQuota.maxCodeGenerationDays}.` };
        }
    }


   const newCodeValue = generateAccessCode();
   const expiresAt = calculateExpiryDate(validityValue, validityUnit);
   let createdAtISO: string;
    try { createdAtISO = formatISO(new Date()); } catch { createdAtISO = new Date(0).toISOString(); }

   const newCodeData: AccessCodeData = {
     id: newCodeValue,
     code: newCodeValue,
     createdAt: createdAtISO,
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
     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) return { success: false, message: 'Failed to save new access code.' };

     if (actingAdmin.role === 'admin') {
         let admins = await readAdministrators();
         const adminIndex = admins.findIndex(a => a.id === actingAdmin.id);
         if (adminIndex !== -1) {
             admins[adminIndex].currentCodeGenerationCountUsed += 1;
             if (daysForQuota > 0) admins[adminIndex].currentCodeGenerationDaysUsed += daysForQuota;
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
         return { success: false, message: 'Unauthorized to modify this code.'};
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
            return { success: false, message: 'Unauthorized to modify this code.'};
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

    let validatedExpiresAt: string | undefined = undefined;
    if (updates.expiresAt !== undefined) {
        if (updates.expiresAt === "") {
            validatedExpiresAt = "";
        } else {
            try {
                const date = parseISO(updates.expiresAt);
                if (!isValidDate(date) || isNaN(date.getTime())) {
                    return { success: false, message: 'Invalid expiry date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or leave empty for unlimited.' };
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
            return { success: false, message: 'Unauthorized to modify this code.'};
        }

        let changed = false;

        if (validatedExpiresAt !== undefined && codeToUpdate.expiresAt !== validatedExpiresAt) {
            // Quota adjustment for expiry changes by non-sudo admins is complex and deferred.
            // For now, sudo admins can change expiry freely. Non-sudo admins can only renew via renewAccessCodeAction.
            if (actingAdmin.role === 'admin' && codeToUpdate.expiresAt !== validatedExpiresAt) {
                 return { success: false, message: 'Non-sudo admins can only change expiry via the Renew action to correctly manage quotas.' };
            }
            codeToUpdate.expiresAt = validatedExpiresAt;
            changed = true;
        }
        if (updates.notes !== undefined && codeToUpdate.notes !== updates.notes) {
            codeToUpdate.notes = updates.notes;
            changed = true;
        }
        if (updates.ipLimit !== undefined && codeToUpdate.ipLimit !== updates.ipLimit) {
            const newIpLimit = updates.ipLimit;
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

        if (changed) {
            try { codeToUpdate.lastAuthorizedAt = formatISO(new Date()); } catch { codeToUpdate.lastAuthorizedAt = null; }
        }

        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess ? { success: true, message: 'Access code updated.' } : { success: false, message: 'Failed to save updated code.' };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function renewAccessCodeAction(
    actingAdmin: AdminSessionData,
    codeId: string,
    renewalValue: number,
    renewalUnit: 'days' | 'months' | 'years'
): Promise<{ success: boolean; message: string; newExpiryDate?: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    if (renewalValue <= 0) return { success: false, message: 'Renewal period must be positive.' };

    let daysForQuota = 0;
    if (renewalUnit === 'days') daysForQuota = renewalValue;
    else if (renewalUnit === 'months') daysForQuota = renewalValue * 30; // Approximate
    else if (renewalUnit === 'years') daysForQuota = renewalValue * 365; // Approximate

    if (actingAdmin.role === 'admin') {
        const adminToUpdateQuota = (await readAdministrators()).find(a => a.id === actingAdmin.id);
        if (!adminToUpdateQuota) return { success: false, message: 'Admin account not found for quota check.' };
        if (adminToUpdateQuota.maxCodeGenerationDays !== null && (adminToUpdateQuota.currentCodeGenerationDaysUsed + daysForQuota) > adminToUpdateQuota.maxCodeGenerationDays) {
             return { success: false, message: `Renewal exceeds day quota. Requested: ${daysForQuota} days, Used: ${adminToUpdateQuota.currentCodeGenerationDaysUsed}, Limit: ${adminToUpdateQuota.maxCodeGenerationDays}.` };
        }
    }

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        const codeToRenew = codes[codeIndex];

        if (actingAdmin.role === 'admin' && codeToRenew.generatedByAdminId !== actingAdmin.id) {
            return { success: false, message: 'Unauthorized to renew this code.'};
        }

        const now = new Date();
        let baseDateForRenewal = new Date(now);

        if (codeToRenew.expiresAt) {
            try {
                const currentExpiryDate = parseISO(codeToRenew.expiresAt);
                if (isValidDate(currentExpiryDate) && !isNaN(currentExpiryDate.getTime()) && isFuture(currentExpiryDate)) {
                    baseDateForRenewal = new Date(currentExpiryDate);
                }
            } catch {
                console.warn(`Could not parse existing expiry date "${codeToRenew.expiresAt}" for code ${codeId}. Renewing from current date.`);
            }
        }

        let newExpiryDateObj = new Date(baseDateForRenewal.getTime());
        if (renewalUnit === 'days') newExpiryDateObj = addDays(newExpiryDateObj, renewalValue);
        else if (renewalUnit === 'months') newExpiryDateObj = addMonths(newExpiryDateObj, renewalValue);
        else if (renewalUnit === 'years') newExpiryDateObj = addYears(newExpiryDateObj, renewalValue);


        let newExpiryDateISO: string;
        try {
            newExpiryDateISO = formatISO(newExpiryDateObj);
        } catch {
            return { success: false, message: 'Failed to calculate new expiry date.' };
        }

        codeToRenew.expiresAt = newExpiryDateISO;
        codeToRenew.isActive = true;
        try {
            codeToRenew.lastAuthorizedAt = formatISO(now);
        } catch {
            codeToRenew.lastAuthorizedAt = null;
        }

        const writeSuccess = await writeAccessCodes(codes);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save renewed code.' };
        }

        if (actingAdmin.role === 'admin') {
            let admins = await readAdministrators();
            const adminIndex = admins.findIndex(a => a.id === actingAdmin.id);
            if (adminIndex !== -1) {
                admins[adminIndex].currentCodeGenerationDaysUsed += daysForQuota;
                await writeAdministrators(admins);
            }
        }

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
            return { success: false, message: 'Unauthorized to clear IPs for this code.'};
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
        try { codeData.lastAuthorizedAt = formatISO(new Date()); } catch { codeData.lastAuthorizedAt = null; }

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
    if (!actingAdmin && codeId) { /* This case is for automated cleanup like expired codes */ }
    else if (!actingAdmin) return { success: false, message: "Authentication required for this action."};


    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: true, message: 'Code not found (already deleted).' };

        const codeToDelete = codes[codeIndex];
        if (actingAdmin && actingAdmin.role === 'admin' && codeToDelete.generatedByAdminId !== actingAdmin.id) {
             return { success: false, message: 'Unauthorized to delete this code.'};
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
        const writeSuccess = await writeAccessCodes(codes);

        if (!writeSuccess) {
            return { success: false, message: `Code IPs cleared from ControlD (if any), but failed to remove the code from local storage. Contact support.` };
        }

        // Adjust quota for non-sudo admin if the code was generated by one
        if (actingAdmin && actingAdmin.role === 'admin' && codeToDelete.generatedByAdminId === actingAdmin.id) {
            let admins = await readAdministrators();
            const adminIdx = admins.findIndex(a => a.id === actingAdmin.id);
            if (adminIdx !== -1) {
                admins[adminIdx].currentCodeGenerationCountUsed = Math.max(0, admins[adminIdx].currentCodeGenerationCountUsed - 1);
                
                let daysForQuota = 0;
                if (codeToDelete.expiresAt) {
                    const createdAt = parseISO(codeToDelete.createdAt);
                    const expiresAt = parseISO(codeToDelete.expiresAt);
                    if(isValidDate(createdAt) && isValidDate(expiresAt) && isFuture(expiresAt)){ // Only count if not expired.
                        const diffInMs = expiresAt.getTime() - createdAt.getTime();
                        daysForQuota = Math.ceil(diffInMs / (1000 * 60 * 60 * 24));
                    }
                } // If no expiry, daysForQuota remains 0 (unlimited code)
                
                admins[adminIdx].currentCodeGenerationDaysUsed = Math.max(0, admins[adminIdx].currentCodeGenerationDaysUsed - daysForQuota);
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
    let totalIpsFailed = 0;
    let anyFileWriteFailed = false;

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
            // For automated cleanup, we might not have an actingAdmin, or it's a system call.
            // If we pass null, deleteAccessCodeAction knows it's a system cleanup and won't try to update quotas of a specific admin.
            const deleteResult = await deleteAccessCodeAction(null, code.id);
            if (deleteResult.success) {
                codesDeletedCount++;
                // IPs are de-authorized within deleteAccessCodeAction
                const deletedCode = codesToProcess.find(c => c.id === code.id); // Find the original for IP count
                if(deletedCode) totalIpsDeauthAttempted += deletedCode.authorizedIps.length; 
            } else {
                console.warn(`Failed to delete expired code ${code.code}: ${deleteResult.message}. It will be kept for now.`);
                codesRemainingAfterCleanup.push(code); // Keep it if deletion failed
                // If deletion fails, assume IPs were not de-authorized by this call for this code.
            }
        } else {
            codesRemainingAfterCleanup.push(code);
        }
    }

    if (codesDeletedCount > 0) { // Only write if actual deletions happened
        const writeSuccess = await writeAccessCodes(codesRemainingAfterCleanup);
        if (!writeSuccess) {
            anyFileWriteFailed = true;
            console.error("Failed to write access codes file after cleaning up expired codes.");
        }
    }

    let finalMessage = `Cleanup processed. ${codesDeletedCount} expired codes processed for deletion.`;
    if (totalIpsDeauthAttempted > 0) {
        finalMessage += ` Attempted to de-authorize relevant IPs.`; // Message adjusted as deauth count is tricky here
    }
    if (anyFileWriteFailed) {
        finalMessage += " WARNING: Some file write operations during cleanup may not have completed successfully. Check logs.";
    }
    // totalIpsFailed cannot be accurately tracked here without deeper changes in deleteAccessCodeAction for system calls
    // So, this part of the message is removed for now.

    return {
        success: !anyFileWriteFailed,
        message: finalMessage,
        codesDeleted: codesDeletedCount,
        ipsDeleted: totalIpsDeauthAttempted, // This is now "attempted"
        ipsFailedToDelete: 0, // Cannot reliably determine here
    };
}
