
'use server';

import { v4 as uuidv4 } from 'uuid';
import { addDays, isBefore, parseISO, isValid as isValidDate, formatISO, isFuture } from 'date-fns';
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

export interface AccessCodeData {
    id: string;
    code: string;
    createdAt: string;
    expiresAt: string;
    isActive: boolean;
    authorizedIp: string | null;
    authorizedOnDeviceId: string | null;
    lastAuthorizedAt: string | null;
    notes?: string;
}

interface CleanupResult {
    success: boolean;
    message: string;
    codesDeleted: number;
    ipsDeleted: number;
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
        primaryDns: device.primaryDns || '', // Default to empty string if not present
        secondaryDns: device.secondaryDns || '', // Default to empty string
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

       let singleAuthorizedIp: string | null = null;
       if (Array.isArray(code.authorizedIps) && code.authorizedIps.length > 0) {
           singleAuthorizedIp = code.authorizedIps[0];
       } else if (typeof code.authorizedIp === 'string') {
           singleAuthorizedIp = code.authorizedIp;
       }

       return {
          id: code.id || `CD-${uuidv4().substring(0, 8).toUpperCase()}`,
          code: code.code || code.id || `CD-${uuidv4().substring(0, 8).toUpperCase()}`,
          createdAt: createdAtISO,
          expiresAt: expiresAtISO,
          isActive: typeof code.isActive === 'boolean' ? code.isActive : false,
          authorizedIp: singleAuthorizedIp,
          authorizedOnDeviceId: typeof code.authorizedOnDeviceId === 'string' ? code.authorizedOnDeviceId : null,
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
    try {
        return formatISO(addDays(new Date(), days));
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
                 await deleteAccessCodeAction(codeData.id); // This will also de-authorize IP
                 return { success: false, message: 'Access code has expired and has been deleted.' };
             }
         } catch { /* ignore parsing error, proceed */ }
     }

     // If IP is already authorized with this code but on a DIFFERENT device, delete it from the old device.
     if (codeData.authorizedIp && codeData.authorizedOnDeviceId && codeData.authorizedOnDeviceId !== targetDeviceId) {
         console.log(`Code ${accessCode} has IP ${codeData.authorizedIp} on device ${codeData.authorizedOnDeviceId}. Deleting it before authorizing on ${targetDeviceId}.`);
         const deleteOldIpResult = await deleteIpAction(codeData.authorizedIp, codeData.authorizedOnDeviceId);
         if (!deleteOldIpResult.success) {
             console.warn(`Failed to delete old IP ${codeData.authorizedIp} from device ${codeData.authorizedOnDeviceId}: ${deleteOldIpResult.message}. Proceeding with new authorization.`);
         }
     } else if (codeData.authorizedIp === newIpAddress && codeData.authorizedOnDeviceId === targetDeviceId) {
         console.log(`IP ${newIpAddress} already authorized on device ${targetDeviceId} for code ${accessCode}. Re-authorizing.`);
     }

     console.log(`Authorizing IP ${newIpAddress} on device ${targetDeviceId} for code ${accessCode}.`);
     const authorizeResult = await authorizeIpAction(newIpAddress, targetDeviceId);

     if (!authorizeResult.success) {
       return { success: false, message: `ControlD authorization failed: ${authorizeResult.message}` };
     }

     codeData.authorizedIp = newIpAddress;
     codeData.authorizedOnDeviceId = targetDeviceId;
     try { codeData.lastAuthorizedAt = formatISO(new Date()); } catch { codeData.lastAuthorizedAt = null; }

     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) {
        // Critical error if local state cannot be updated, but IP is authorized.
        return {
            success: true, // IP is authorized with ControlD
            message: 'IP authorized with ControlD, but failed to update local record. Please contact support.',
            dnsServers: [targetDevice.primaryDns, targetDevice.secondaryDns].filter(Boolean),
         };
     }

     console.log(`Successfully authorized IP ${newIpAddress} on device ${targetDeviceId} for code ${accessCode}.`);
     return {
       success: true,
       message: authorizeResult.message || `IP ${newIpAddress} successfully authorized on device ${targetDevice.name}.`,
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
    primaryDns: string, // Now mandatory
    secondaryDns: string // Now mandatory
): Promise<{ success: boolean; message: string; device?: DeviceConfig }> {
    if (!name || !deviceId || !primaryDns || !secondaryDns) { // Basic check
        return { success: false, message: 'Name, Device ID, Primary DNS, and Secondary DNS are required.' };
    }
    if (!/^[a-zA-Z0-9]{10,}$/.test(deviceId)) { 
        return { success: false, message: 'Invalid ControlD Device ID format.' };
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
    updates: { name?: string; primaryDns?: string; secondaryDns?: string } // DNS now mandatory if provided for update
): Promise<{ success: boolean; message: string }> {
    if (!id) return { success: false, message: 'Device internal ID is required.' };
    if (Object.keys(updates).length === 0) return { success: true, message: 'No changes provided.' };

    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
    if (updates.primaryDns && !ipRegex.test(updates.primaryDns)) return { success: false, message: 'Invalid Primary DNS IP format.'};
    if (updates.secondaryDns && !ipRegex.test(updates.secondaryDns)) return { success: false, message: 'Invalid Secondary DNS IP format.'};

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
        if (updates.primaryDns && updates.primaryDns !== deviceToUpdate.primaryDns) { // Check if primaryDns is in updates
            deviceToUpdate.primaryDns = updates.primaryDns;
            changed = true;
        }
        if (updates.secondaryDns && updates.secondaryDns !== deviceToUpdate.secondaryDns) { // Check if secondaryDns is in updates
            deviceToUpdate.secondaryDns = updates.secondaryDns;
            changed = true;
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
        const isInUse = accessCodes.some(code => code.authorizedOnDeviceId === deviceConfigToDelete.deviceId);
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
        const cleanup = await cleanupExpiredCodesAction(codes); // Pass current codes to cleanup
        if (!cleanup.success || cleanup.codesDeleted > 0 || cleanup.ipsDeleted > 0) { // Reread if any changes occurred
             codes = await readAccessCodes(); // Re-fetch after cleanup
             console.log(`Cleanup Result: ${cleanup.message}`);
        }
        codes.sort((a, b) => {
             try {
                const dateA = parseISO(a.createdAt);
                const dateB = parseISO(b.createdAt);
                if (!isValidDate(dateA) || isNaN(dateA.getTime())) return 1;
                if (!isValidDate(dateB) || isNaN(dateB.getTime())) return -1;
                return dateB.getTime() - dateA.getTime(); // Sort newest first
             } catch { return 0; }
        });
        return { success: true, codes: codes };
    } catch (error) {
        console.error("Error getting access codes:", error);
        return { success: false, codes: [], message: `Server error: ${error instanceof Error ? error.message : 'Unknown'}` };
    }
}

export async function generateAccessCodeAction(validityDays: number, notes?: string): Promise<{ success: boolean; message: string; accessCode?: string }> {
   if (validityDays < 0) return { success: false, message: 'Validity period cannot be negative.' };

   const newCode = generateAccessCode();
   const expiresAt = calculateExpiryDate(validityDays);
   let createdAtISO: string;
    try { createdAtISO = formatISO(new Date()); } catch { createdAtISO = new Date(0).toISOString(); }

   const newCodeData: AccessCodeData = {
     id: newCode,
     code: newCode,
     createdAt: createdAtISO,
     expiresAt: expiresAt, // Can be empty for unlimited
     isActive: true,
     authorizedIp: null,
     authorizedOnDeviceId: null,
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
     // Note: Deactivating does not automatically clear the IP. That's a separate admin action.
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

        // Check if trying to reactivate an expired code (without renewing)
        if (codes[codeIndex].expiresAt) {
            try {
                 const expiresAtDate = parseISO(codes[codeIndex].expiresAt);
                 if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, new Date())) {
                    // It's expired. Reactivation alone shouldn't bypass expiry.
                    // Admin should renew it if they want it active past its expiry.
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
    updates: { expiresAt?: string; notes?: string }
): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID is required.' };

    let validatedExpiresAt: string | undefined = undefined;
    if (updates.expiresAt !== undefined) { // Check if expiresAt is part of the updates
        if (updates.expiresAt === "") { // Allow setting to unlimited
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

        if (!changed) return { success: true, message: 'No changes detected.' };
        try { codeToUpdate.lastAuthorizedAt = formatISO(new Date()); } catch { codeToUpdate.lastAuthorizedAt = null; } // Update modification time

        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess ? { success: true, message: 'Access code updated.' } : { success: false, message: 'Failed to save updated code.' };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function renewAccessCodeAction(codeId: string, renewalDays: number): Promise<{ success: boolean; message: string; newExpiryDate?: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    if (renewalDays <= 0) return { success: false, message: 'Renewal period must be positive.' };

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        const codeToRenew = codes[codeIndex];
        const now = new Date();
        let baseDate = now; // Default to renew from now

        // If code has an expiry date and it's in the future, renew from that expiry date.
        // If it's past or not set, renew from today.
        if (codeToRenew.expiresAt) {
            try {
                const currentExpiry = parseISO(codeToRenew.expiresAt);
                if (isValidDate(currentExpiry) && !isNaN(currentExpiry.getTime()) && isFuture(currentExpiry)) {
                    baseDate = currentExpiry;
                }
            } catch { /* use 'now' as base if parsing fails */ }
        }
        
        let newExpiryDateISO: string;
        try { newExpiryDateISO = formatISO(addDays(baseDate, renewalDays)); } catch { return { success: false, message: 'Failed to calculate new expiry date.' }; }


        codeToRenew.expiresAt = newExpiryDateISO;
        codeToRenew.isActive = true; // Renewing also activates the code
        try { codeToRenew.lastAuthorizedAt = formatISO(now); } catch { codeToRenew.lastAuthorizedAt = null; } // Update modification time

        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess
            ? { success: true, message: `Code renewed for ${renewalDays} days.`, newExpiryDate: newExpiryDateISO }
            : { success: false, message: 'Failed to save renewed code.' };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function clearAuthorizedIpForCodeAction(codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: false, message: 'Access code not found.' };
        const codeData = codes[codeIndex];

        if (!codeData.authorizedIp || !codeData.authorizedOnDeviceId) {
            return { success: true, message: 'No IP currently authorized for this code.' };
        }
        const { authorizedIp, authorizedOnDeviceId } = codeData;

        console.log(`Clearing IP ${authorizedIp} from device ${authorizedOnDeviceId} for code ${codeData.code}.`);
        const deleteResult = await deleteIpAction(authorizedIp, authorizedOnDeviceId); // De-authorize from ControlD
        if (!deleteResult.success) {
            // Log warning but proceed to clear locally, as ControlD might have already cleared it or there's an API issue.
            console.warn(`Failed to delete IP ${authorizedIp} from ControlD device ${authorizedOnDeviceId}: ${deleteResult.message}. Clearing locally anyway.`);
        }

        codeData.authorizedIp = null;
        codeData.authorizedOnDeviceId = null;
        try { codeData.lastAuthorizedAt = formatISO(new Date()); } catch { codeData.lastAuthorizedAt = null; } // Update modification time

        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess ? { success: true, message: 'Authorized IP cleared successfully.' } : { success: false, message: 'Failed to update code after clearing IP.'};
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function deleteAccessCodeAction(codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: true, message: 'Code not found (already deleted).' }; // Idempotent
        
        const codeToDelete = codes[codeIndex];

        // If an IP is authorized with this code, attempt to de-authorize it from ControlD
        if (codeToDelete.authorizedIp && codeToDelete.authorizedOnDeviceId) {
            console.log(`Deleting code ${codeToDelete.code}. Attempting to remove IP ${codeToDelete.authorizedIp} from device ${codeToDelete.authorizedOnDeviceId}.`);
            const deleteIpRes = await deleteIpAction(codeToDelete.authorizedIp, codeToDelete.authorizedOnDeviceId);
            if (!deleteIpRes.success) {
                // Log a warning but proceed with deleting the code locally.
                // The IP might be stuck on ControlD's side or already removed.
                console.warn(`Failed to delete IP for code ${codeToDelete.code} from ControlD: ${deleteIpRes.message}. Continuing to delete code locally.`);
            }
        }

        codes.splice(codeIndex, 1); // Remove the code from the array
        const writeSuccess = await writeAccessCodes(codes);
        
        if (!writeSuccess) {
            // This is a critical state: IP might be cleared from ControlD, but code still exists locally.
            return { success: false, message: `Code IP cleared from ControlD (if any), but failed to remove the code from local storage. Contact support.` };
        }
        return { success: true, message: `Access code ${codeToDelete.code} and its authorized IP (if any) deleted successfully.` };
    } catch (e) { 
        console.error(`Server error during deleteAccessCodeAction for ${codeId}:`, e);
        return { success: false, message: `Server error while deleting code.`}; 
    }
}

// This function is called periodically or when getting codes to clean up.
export async function cleanupExpiredCodesAction(currentCodes?: AccessCodeData[]): Promise<CleanupResult> {
    const codesToProcess = currentCodes || await readAccessCodes();
    const now = new Date();
    let codesDeletedCount = 0;
    let totalIpsDeleted = 0; // From ControlD
    let totalIpsFailed = 0; // Failed to delete from ControlD
    let anyFileWriteFailed = false;

    const codesActuallyDeletedFromStorage: string[] = [];

    for (const code of codesToProcess) {
        if (code.expiresAt) { // Only consider codes with an expiry date
            try {
                const expiresAtDate = parseISO(code.expiresAt);
                if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, now)) {
                    // Code is expired
                    console.log(`Expired code found: ${code.code}. Attempting to delete.`);
                    const deleteResult = await deleteAccessCodeAction(code.id); // This handles IP de-authorization too
                    
                    if (deleteResult.success) {
                        codesDeletedCount++;
                        codesActuallyDeletedFromStorage.push(code.id);
                        // deleteAccessCodeAction handles the IP deletion counts internally for ControlD,
                        // but we track successful code deletions from storage here.
                        // If deleteAccessCodeAction reports success, we can assume IP was handled or was not there.
                        if (code.authorizedIp) totalIpsDeleted++; // Assume IP was handled by deleteAccessCodeAction if it existed
                    } else {
                        console.error(`Failed to fully delete expired code ${code.id}: ${deleteResult.message}`);
                        // If deleteAccessCodeAction failed, it might mean the IP de-auth or file write failed.
                        anyFileWriteFailed = true; // Mark that some part of the operation failed
                        if (code.authorizedIp) totalIpsFailed++; // Mark IP as potentially not deleted from ControlD
                    }
                }
            } catch (error) {
                console.error(`Error processing expiry for code ${code.code}:`, error);
                // If parsing expiry fails, treat it as non-expiring for cleanup purposes.
            }
        }
    }
    
    // If no codes were deleted locally, no need to rewrite file (unless initial read failed, handled elsewhere)
    // `deleteAccessCodeAction` handles its own file writes.
    // This cleanup function is more about orchestrating.

    let finalMessage = `Cleanup processed. ${codesDeletedCount} expired codes removed from local storage. Associated IPs attempted to be de-authorized.`;
    if (anyFileWriteFailed) {
        finalMessage += " WARNING: Some operations during cleanup may not have completed successfully. Check logs.";
    }
    if (totalIpsFailed > 0) {
        finalMessage += ` ${totalIpsFailed} IPs may have failed de-authorization from ControlD.`;
    }


    return {
        success: !anyFileWriteFailed,
        message: finalMessage,
        codesDeleted: codesDeletedCount,
        ipsDeleted: totalIpsDeleted, // This count might be an approximation if ControlD deletion fails but local is removed
        ipsFailedToDelete: totalIpsFailed,
    };
}
