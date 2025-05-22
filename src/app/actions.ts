
'use server';

import { v4 as uuidv4 } from 'uuid';
import { isBefore, parseISO, isValid as isValidDate, formatISO, isFuture } from 'date-fns'; // Removed addDays, using manual date manipulation
import fs from 'fs/promises';
import path from 'path';

// --- Constants ---
const ACCESS_CODES_DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'accessCodes.json');
const DEVICES_DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'devices.json');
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
    id: string;
    code: string;
    createdAt: string;
    expiresAt: string;
    isActive: boolean;
    ipLimit: number; // Max number of IPs that can be authorized simultaneously
    authorizedIps: AuthorizedIpInfo[]; // List of currently authorized IPs
    lastAuthorizedAt: string | null; // Timestamp of the last successful authorization event for this code
    notes?: string;
}

interface CleanupResult {
    success: boolean;
    message: string;
    codesDeleted: number;
    ipsDeleted: number; // Total ControlD de-authorizations attempted
    ipsFailedToDelete: number;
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
            else if (code.expiresAt !== "") expiresAtISO = new Date(0).toISOString(); // Invalid but not empty, mark as epoch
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
            migratedAuthorizedIps.push({
                ip: code.authorizedIp,
                deviceId: code.authorizedOnDeviceId,
                authorizedAt: lastAuthorizedAtISO || createdAtISO, // Best guess for migration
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

function calculateExpiryDate(days: number): string {
    if (days <= 0) return ""; // Empty string for unlimited
    const now = new Date();
    now.setDate(now.getDate() + days);
    try {
        return formatISO(now);
    } catch (error) {
        console.error("Error calculating expiry date with formatISO:", error);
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

  const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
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
   const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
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
                 await deleteAccessCodeAction(codeData.id); // This will also de-authorize IPs
                 return { success: false, message: 'Access code has expired and has been deleted.' };
             }
         } catch { /* ignore parsing error, proceed */ }
     }

     // Sort authorizedIps by authorizedAt to easily find the oldest for FIFO removal
     codeData.authorizedIps.sort((a, b) => new Date(a.authorizedAt).getTime() - new Date(b.authorizedAt).getTime());

     const existingAuthIndex = codeData.authorizedIps.findIndex(auth => auth.ip === newIpAddress);
     let messageForUser = `IP ${newIpAddress} authorized on device ${targetDevice.name}.`;
     const nowISO = formatISO(new Date());

     if (existingAuthIndex !== -1) {
         const existingAuth = codeData.authorizedIps[existingAuthIndex];
         if (existingAuth.deviceId === targetDeviceId) {
             // IP already authorized on the target device, refresh it (update timestamp)
             existingAuth.authorizedAt = nowISO;
             const refreshResult = await authorizeIpAction(newIpAddress, targetDeviceId); // Re-auth with ControlD
             if (!refreshResult.success) return { success: false, message: `ControlD re-authorization failed: ${refreshResult.message}` };
             messageForUser = `IP ${newIpAddress} re-authorized on device ${targetDevice.name}.`;
         } else {
             // IP exists on a different device, "move" it
             const deleteOldResult = await deleteIpAction(existingAuth.ip, existingAuth.deviceId);
             if (!deleteOldResult.success) console.warn(`Failed to delete IP ${existingAuth.ip} from old device ${existingAuth.deviceId} during move: ${deleteOldResult.message}`);
             
             codeData.authorizedIps.splice(existingAuthIndex, 1); // Remove old entry

             // Now authorize on new device (logic will flow to add new entry below)
             const authorizeNewResult = await authorizeIpAction(newIpAddress, targetDeviceId);
             if (!authorizeNewResult.success) return { success: false, message: `ControlD authorization failed for new device: ${authorizeNewResult.message}` };
             
             codeData.authorizedIps.push({ ip: newIpAddress, deviceId: targetDeviceId, authorizedAt: nowISO });
             messageForUser = `IP ${newIpAddress} moved to device ${targetDevice.name}.`;
         }
     } else {
         // New IP for this code, check limit
         if (codeData.authorizedIps.length >= codeData.ipLimit) {
             const oldestAuth = codeData.authorizedIps.shift(); // Remove oldest (FIFO)
             if (oldestAuth) {
                 const deleteOldestResult = await deleteIpAction(oldestAuth.ip, oldestAuth.deviceId);
                 if (!deleteOldestResult.success) console.warn(`Failed to delete oldest IP ${oldestAuth.ip} from device ${oldestAuth.deviceId}: ${deleteOldestResult.message}`);
                 messageForUser = `IP ${newIpAddress} authorized on ${targetDevice.name}. Oldest IP ${oldestAuth.ip} on ${oldestAuth.deviceId} removed due to limit.`;
             }
         }
         // Authorize the new IP with ControlD
         const authorizeResult = await authorizeIpAction(newIpAddress, targetDeviceId);
         if (!authorizeResult.success) return { success: false, message: `ControlD authorization failed: ${authorizeResult.message}` };
         codeData.authorizedIps.push({ ip: newIpAddress, deviceId: targetDeviceId, authorizedAt: nowISO });
     }
     
     // Ensure list is sorted by authorizedAt (oldest first) for consistent FIFO removal next time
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
        devices.sort((a, b) => a.name.localeCompare(b.name)); // Sort by name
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
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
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
    
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
    if (updates.primaryDns && !ipRegex.test(updates.primaryDns)) return { success: false, message: 'Invalid Primary DNS IP format.'};
    if (updates.secondaryDns && !ipRegex.test(updates.secondaryDns)) return { success: false, message: 'Invalid Secondary DNS IP format.'};
    
    // Ensure if one DNS is provided for update, the other is too.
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
        if (updates.primaryDns && updates.secondaryDns) { // Both must be present to update DNS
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

// --- Admin Actions for Access Codes ---
export async function verifyAdminCredentials(username?: string, password?: string): Promise<{ success: boolean; message: string }> {
    const expectedUsername = process.env.ADMIN_USERNAME;
    const expectedPassword = process.env.ADMIN_PASSWORD;
    if (!expectedUsername || !expectedPassword) {
        return { success: false, message: 'Server configuration error. Admin login is unavailable.' };
    }
    return (username === expectedUsername && password === expectedPassword)
        ? { success: true, message: 'Login successful.' }
        : { success: false, message: 'Invalid username or password.' };
}

export async function getAccessCodesAction(): Promise<{ success: boolean; codes: AccessCodeData[]; message?: string }> {
    try {
        let codes = await readAccessCodes();
        const cleanup = await cleanupExpiredCodesAction(codes); 
        if (!cleanup.success || cleanup.codesDeleted > 0 || cleanup.ipsDeleted > 0) { 
             codes = await readAccessCodes(); 
             console.log(`Cleanup Result: ${cleanup.message}`);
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

export async function generateAccessCodeAction(validityDays: number, ipLimit: number, notes?: string): Promise<{ success: boolean; message: string; accessCode?: string }> {
   if (validityDays < 0) return { success: false, message: 'Validity period cannot be negative.' };
   if (ipLimit <=0) return { success: false, message: 'IP limit must be at least 1.' };

   const newCode = generateAccessCode();
   const expiresAt = calculateExpiryDate(validityDays);
   let createdAtISO: string;
    try { createdAtISO = formatISO(new Date()); } catch { createdAtISO = new Date(0).toISOString(); }

   const newCodeData: AccessCodeData = {
     id: newCode,
     code: newCode,
     createdAt: createdAtISO,
     expiresAt: expiresAt,
     isActive: true,
     ipLimit: ipLimit,
     authorizedIps: [],
     lastAuthorizedAt: null,
     notes: notes || '',
   };

   try {
     const codes = await readAccessCodes();
     if (codes.some(c => c.code === newCode)) return { success: false, message: 'Code generation collision. Try again.' };
     codes.push(newCodeData);
     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) return { success: false, message: 'Failed to save new access code.' };
     return { success: true, message: 'Access code generated.', accessCode: newCode };
   } catch (error) {
     return { success: false, message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
   }
}

export async function deactivateAccessCodeAction(accessCodeId: string): Promise<{ success: boolean; message: string }> {
   if (!accessCodeId) return { success: false, message: 'Access code ID required.' };
   try {
     let codes = await readAccessCodes();
     const codeIndex = codes.findIndex(c => c.id === accessCodeId);
     if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
     if (!codes[codeIndex].isActive) return { success: true, message: `Code already inactive.` };
     codes[codeIndex].isActive = false;
     const writeSuccess = await writeAccessCodes(codes);
     return writeSuccess ? { success: true, message: `Code deactivated.` } : { success: false, message: 'Failed to save deactivated code.' };
   } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function reactivateAccessCodeAction(accessCodeId: string): Promise<{ success: boolean; message: string }> {
    if (!accessCodeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === accessCodeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };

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
        let changed = false;

        if (validatedExpiresAt !== undefined && codeToUpdate.expiresAt !== validatedExpiresAt) {
            codeToUpdate.expiresAt = validatedExpiresAt;
            changed = true;
        }
        if (updates.notes !== undefined && codeToUpdate.notes !== updates.notes) {
            codeToUpdate.notes = updates.notes;
            changed = true;
        }
        if (updates.ipLimit !== undefined && codeToUpdate.ipLimit !== updates.ipLimit) {
            const newIpLimit = updates.ipLimit;
            // If reducing limit, de-authorize excess IPs (oldest first)
            if (codeToUpdate.authorizedIps.length > newIpLimit) {
                codeToUpdate.authorizedIps.sort((a,b) => new Date(a.authorizedAt).getTime() - new Date(b.authorizedAt).getTime()); // sort oldest first
                const ipsToDeauthorize = codeToUpdate.authorizedIps.splice(0, codeToUpdate.authorizedIps.length - newIpLimit);
                for (const authIp of ipsToDeauthorize) {
                    console.log(`IP Limit reduced for code ${codeToUpdate.code} to ${newIpLimit}. De-authorizing surplus IP ${authIp.ip} from device ${authIp.deviceId}.`);
                    await deleteIpAction(authIp.ip, authIp.deviceId); // De-authorize from ControlD
                }
            }
            codeToUpdate.ipLimit = newIpLimit;
            changed = true;
        }

        if (!changed) return { success: true, message: 'No changes detected.' };
        
        // Update lastAuthorizedAt only if there were actual changes
        if (changed) {
            try { codeToUpdate.lastAuthorizedAt = formatISO(new Date()); } catch { codeToUpdate.lastAuthorizedAt = null; } 
        }


        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess ? { success: true, message: 'Access code updated.' } : { success: false, message: 'Failed to save updated code.' };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function renewAccessCodeAction(codeId: string, renewalDaysInput: number): Promise<{ success: boolean; message: string; newExpiryDate?: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    
    const renewalDays = typeof renewalDaysInput === 'string' ? parseInt(renewalDaysInput, 10) : renewalDaysInput;
    if (isNaN(renewalDays) || renewalDays <= 0) {
        return { success: false, message: 'Renewal period must be a positive number of days.' };
    }

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        
        const codeToRenew = codes[codeIndex];
        const now = new Date();
        let baseDateForRenewal = new Date(now); // Default to now

        if (codeToRenew.expiresAt) {
            try {
                const currentExpiryDate = parseISO(codeToRenew.expiresAt);
                if (isValidDate(currentExpiryDate) && !isNaN(currentExpiryDate.getTime()) && isFuture(currentExpiryDate)) {
                    baseDateForRenewal = new Date(currentExpiryDate); // Use current future expiry as base
                }
            } catch { 
                console.warn(`Could not parse existing expiry date "${codeToRenew.expiresAt}" for code ${codeId}. Renewing from current date.`);
            }
        }
        
        // Create a new date object for manipulation
        const newExpiryDateObj = new Date(baseDateForRenewal.getTime());
        newExpiryDateObj.setDate(newExpiryDateObj.getDate() + renewalDays);
        
        let newExpiryDateISO: string;
        try { 
            newExpiryDateISO = formatISO(newExpiryDateObj); 
        } catch { 
            return { success: false, message: 'Failed to calculate new expiry date.' }; 
        }

        codeToRenew.expiresAt = newExpiryDateISO;
        codeToRenew.isActive = true; // Ensure code is active upon renewal
        try { 
            codeToRenew.lastAuthorizedAt = formatISO(now); 
        } catch { 
            codeToRenew.lastAuthorizedAt = null; 
        } 

        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess
            ? { success: true, message: `Code renewed for ${renewalDays} days.`, newExpiryDate: newExpiryDateISO }
            : { success: false, message: 'Failed to save renewed code.' };
    } catch (e) { 
        console.error(`Error in renewAccessCodeAction for ${codeId} with ${renewalDays} days:`, e);
        return { success: false, message: `Server error: ${e instanceof Error ? e.message : "Unknown error during renewal."}`}; 
    }
}


export async function clearAuthorizedIpForCodeAction(codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        const codeData = codes[codeIndex];

        if (codeData.authorizedIps.length === 0) {
            return { success: true, message: 'No IPs currently authorized for this code.' };
        }
        
        let deauthSuccessCount = 0;
        const totalIpsToClear = codeData.authorizedIps.length; // Store length before modification

        for (const authIp of [...codeData.authorizedIps]) { // Iterate over a copy
            console.log(`Clearing IP ${authIp.ip} from device ${authIp.deviceId} for code ${codeData.code}.`);
            const deleteResult = await deleteIpAction(authIp.ip, authIp.deviceId); 
            if (deleteResult.success) {
                deauthSuccessCount++;
            } else {
                console.warn(`Failed to delete IP ${authIp.ip} from ControlD device ${authIp.deviceId}: ${deleteResult.message}.`);
            }
        }

        codeData.authorizedIps = []; // Clear the local list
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

export async function deleteAccessCodeAction(codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: true, message: 'Code not found (already deleted).' }; 
        
        const codeToDelete = codes[codeIndex];
        const authorizedIpsCopy = [...codeToDelete.authorizedIps]; // Copy before modifying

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
        return { success: true, message: `Access code ${codeToDelete.code} and its authorized IP(s) (if any) deleted successfully.` };
    } catch (e) { 
        console.error(`Server error during deleteAccessCodeAction for ${codeId}:`, e);
        return { success: false, message: `Server error while deleting code.`}; 
    }
}

export async function cleanupExpiredCodesAction(currentCodes?: AccessCodeData[]): Promise<CleanupResult> {
    const codesToProcess = currentCodes || await readAccessCodes();
    const now = new Date();
    let codesDeletedCount = 0;
    let totalIpsDeauthAttempted = 0; 
    let totalIpsFailed = 0; 
    let anyFileWriteFailed = false;

    const codesRemainingAfterCleanup: AccessCodeData[] = [];

    for (const code of codesToProcess) {
        let isExpired = false;
        if (code.expiresAt && code.expiresAt !== "") {  // Ensure expiresAt is not empty
            try {
                const expiresAtDate = parseISO(code.expiresAt);
                if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, now)) {
                    isExpired = true;
                }
            } catch (error) {
                console.error(`Error parsing expiry for code ${code.code} ("${code.expiresAt}"):`, error);
                // Treat unparsable non-empty expiry as potentially problematic, but don't delete unless clearly past
            }
        }


        if (isExpired) {
            console.log(`Expired code found: ${code.code}. Attempting to delete and de-authorize IPs.`);
            
            if (code.authorizedIps.length > 0) {
                for (const authIp of code.authorizedIps) {
                    totalIpsDeauthAttempted++;
                    const deleteIpRes = await deleteIpAction(authIp.ip, authIp.deviceId);
                    if (!deleteIpRes.success) {
                        totalIpsFailed++;
                        console.warn(`Failed to delete IP ${authIp.ip} for expired code ${code.code} from ControlD: ${deleteIpRes.message}.`);
                    }
                }
            }
            codesDeletedCount++;
            // The code itself is not added to codesRemainingAfterCleanup
        } else {
            codesRemainingAfterCleanup.push(code);
        }
    }
    
    // Only write if there were actual deletions
    if (codesDeletedCount > 0) {
        const writeSuccess = await writeAccessCodes(codesRemainingAfterCleanup);
        if (!writeSuccess) {
            anyFileWriteFailed = true;
            console.error("Failed to write access codes file after cleaning up expired codes.");
        }
    }


    let finalMessage = `Cleanup processed. ${codesDeletedCount} expired codes removed from local storage.`;
    if (totalIpsDeauthAttempted > 0) {
        finalMessage += ` Attempted to de-authorize ${totalIpsDeauthAttempted} IPs.`;
    }
    if (anyFileWriteFailed) {
        finalMessage += " WARNING: Some file write operations during cleanup may not have completed successfully. Check logs.";
    }
    if (totalIpsFailed > 0) {
        finalMessage += ` ${totalIpsFailed} IPs may have failed de-authorization from ControlD.`;
    }

    return {
        success: !anyFileWriteFailed && totalIpsFailed === 0, // Success if no write fails and no IP deauth fails
        message: finalMessage,
        codesDeleted: codesDeletedCount,
        ipsDeleted: totalIpsDeauthAttempted - totalIpsFailed, // Successfully de-authorized
        ipsFailedToDelete: totalIpsFailed,
    };
}

