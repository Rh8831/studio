
'use server';

import { v4 as uuidv4 } from 'uuid';
import { addDays, isBefore, parseISO, isValid as isValidDate, differenceInMilliseconds, formatISO, isFuture } from 'date-fns';
import fs from 'fs/promises';
import path from 'path';

// --- Constants ---
const ACCESS_CODES_DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'accessCodes.json');
const DEVICES_DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'devices.json'); // New data file for devices
const CONTROLD_API_URL = "https://api.controld.com/access";

// --- Interfaces ---
export interface AuthorizationResult {
  success: boolean;
  message: string;
  dnsServers?: string[];
}

// New: Interface for Device Configuration
export interface DeviceConfig {
    id: string; // Internal UUID for this entry
    deviceId: string; // Actual ControlD Device ID
    name: string; // User-friendly name (e.g., "AT&T Optimized", "My Home Network")
    createdAt: string; // ISO 8601 string
}

// Updated structure for storing access codes in the JSON file
export interface AccessCodeData {
    id: string;
    code: string;
    createdAt: string;
    expiresAt: string; // Can be empty string "" if no expiry
    isActive: boolean;
    authorizedIp: string | null; // Single authorized IP
    authorizedOnDeviceId: string | null; // Which ControlD device_id this IP is authorized on
    lastAuthorizedAt: string | null; // ISO 8601 string (Timestamp of the last authorization)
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

/**
 * Reads device configurations from the JSON file.
 * Returns an empty array if the file doesn't exist or is invalid.
 */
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

/**
 * Writes device configurations to the JSON file.
 */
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
            else if (code.expiresAt !== "") expiresAtISO = new Date(0).toISOString(); // If it existed but was invalid, mark as epoch
        } catch {}
      }

       let lastAuthorizedAtISO: string | null = null;
       if (code.lastAuthorizedAt) {
           try {
               const parsedLastAuth = parseISO(code.lastAuthorizedAt);
               if (isValidDate(parsedLastAuth) && !isNaN(parsedLastAuth.getTime())) lastAuthorizedAtISO = parsedLastAuth.toISOString();
           } catch {}
       }

       // Migration for authorizedIps (array) to authorizedIp (string)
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
          authorizedIp: singleAuthorizedIp, // Use migrated single IP
          authorizedOnDeviceId: typeof code.authorizedOnDeviceId === 'string' ? code.authorizedOnDeviceId : null, // Added field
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
    if (days <= 0) return "";
    try {
        return formatISO(addDays(new Date(), days));
    } catch (error) {
        console.error("Error calculating expiry date:", error);
        return new Date(0).toISOString();
    }
}

// --- Internal ControlD API Helper ---
/**
 * Internal helper to call ControlD API.
 * @param method 'POST' or 'DELETE'
 * @param ipAddress The IP address
 * @param deviceId The ControlD Device ID to target
 * @returns Promise<AuthorizationResult>
 */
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
        dnsServers: method === 'POST' ? ['76.76.2.113', '76.76.10.113'] : undefined,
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
        return { success: false, message: 'کد دسترسی، آدرس IP و دستگاه مورد نظر الزامی است.' };
   }
   const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
   if (!ipRegex.test(newIpAddress)) {
       return { success: false, message: 'فرمت آدرس IP ارائه شده نامعتبر است.' };
   }

   // Validate targetDeviceId
   const deviceConfigs = await readDeviceConfigs();
   const targetDevice = deviceConfigs.find(d => d.deviceId === targetDeviceId);
   if (!targetDevice) {
       return { success: false, message: 'دستگاه انتخاب شده نامعتبر است.' };
   }

   console.log(`Auth IP ${newIpAddress} with code ${accessCode} on device ${targetDeviceId} (${targetDevice.name})`);

   try {
     let codes = await readAccessCodes();
     const codeIndex = codes.findIndex(c => c.code === accessCode);

     if (codeIndex === -1) return { success: false, message: 'کد دسترسی نامعتبر.' };
     const codeData = codes[codeIndex];

     if (!codeData.isActive) return { success: false, message: 'کد دسترسی فعال نیست.' };

     if (codeData.expiresAt) {
         try {
             const expiresAtDate = parseISO(codeData.expiresAt);
             if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, new Date())) {
                 console.log(`Code ${accessCode} expired. Deleting code.`);
                 await deleteAccessCodeAction(codeData.id);
                 return { success: false, message: 'کد دسترسی منقضی شده و حذف شده است.' };
             }
         } catch { /* ignore parsing error, proceed */ }
     }

     // If an IP is already authorized on a *different* device, delete it first.
     if (codeData.authorizedIp && codeData.authorizedOnDeviceId && codeData.authorizedOnDeviceId !== targetDeviceId) {
         console.log(`Code ${accessCode} has IP ${codeData.authorizedIp} on device ${codeData.authorizedOnDeviceId}. Deleting it before authorizing on ${targetDeviceId}.`);
         const deleteOldIpResult = await deleteIpAction(codeData.authorizedIp, codeData.authorizedOnDeviceId);
         if (!deleteOldIpResult.success) {
             console.warn(`Failed to delete old IP ${codeData.authorizedIp} from device ${codeData.authorizedOnDeviceId}: ${deleteOldIpResult.message}. Proceeding with new authorization.`);
             // Potentially return error here if strict de-authorization is required
         }
     } else if (codeData.authorizedIp === newIpAddress && codeData.authorizedOnDeviceId === targetDeviceId) {
         console.log(`IP ${newIpAddress} already authorized on device ${targetDeviceId} for code ${accessCode}. Re-authorizing.`);
     }

     // Authorize the new IP on the target device
     console.log(`Authorizing IP ${newIpAddress} on device ${targetDeviceId} for code ${accessCode}.`);
     const authorizeResult = await authorizeIpAction(newIpAddress, targetDeviceId);

     if (!authorizeResult.success) {
       return { success: false, message: `تأیید ControlD ناموفق بود: ${authorizeResult.message}` };
     }

     // Update code data
     codeData.authorizedIp = newIpAddress;
     codeData.authorizedOnDeviceId = targetDeviceId;
     try { codeData.lastAuthorizedAt = formatISO(new Date()); } catch { codeData.lastAuthorizedAt = null; }

     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) {
        return {
            success: true, // ControlD call was successful
            message: 'IP مجاز شد، اما به‌روزرسانی رکورد محلی ناموفق بود. با پشتیبانی تماس بگیرید.',
            dnsServers: authorizeResult.dnsServers,
         };
     }

     console.log(`Successfully authorized IP ${newIpAddress} on device ${targetDeviceId} for code ${accessCode}.`);
     return {
       success: true,
       message: authorizeResult.message || `IP ${newIpAddress} با موفقیت روی دستگاه ${targetDevice.name} مجاز شد.`,
       dnsServers: authorizeResult.dnsServers,
     };

   } catch (error) {
     console.error(`Error in authorizeIpWithCodeAction for ${accessCode}, IP ${newIpAddress}, Device ${targetDeviceId}:`, error);
     return { success: false, message: 'خطای سرور غیرمنتظره.' };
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

export async function addDeviceConfigAction(name: string, deviceId: string): Promise<{ success: boolean; message: string; device?: DeviceConfig }> {
    if (!name || !deviceId) {
        return { success: false, message: 'Name and Device ID are required.' };
    }
    // Basic validation for ControlD device ID format (optional, adjust as needed)
    if (!/^[a-zA-Z0-9]{10,}$/.test(deviceId)) {
        return { success: false, message: 'Invalid ControlD Device ID format.' };
    }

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

export async function updateDeviceConfigAction(id: string, newName: string): Promise<{ success: boolean; message: string }> {
    if (!id || !newName) {
        return { success: false, message: 'Device internal ID and new name are required.' };
    }
    try {
        let devices = await readDeviceConfigs();
        const deviceIndex = devices.findIndex(d => d.id === id);
        if (deviceIndex === -1) {
            return { success: false, message: 'Device configuration not found.' };
        }
        // Check if new name conflicts with another existing device
        if (devices.some(d => d.id !== id && d.name.toLowerCase() === newName.toLowerCase())) {
            return { success: false, message: `Another device with the name "${newName}" already exists.` };
        }

        devices[deviceIndex].name = newName;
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

        // Check if this deviceId is in use by any access code
        const accessCodes = await readAccessCodes();
        const isInUse = accessCodes.some(code => code.authorizedOnDeviceId === deviceConfigToDelete.deviceId);
        if (isInUse) {
            return { success: false, message: `Cannot delete device "${deviceConfigToDelete.name}". It is currently in use by one or more access codes. Please clear its usage first.` };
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


// --- Admin Actions for Access Codes (Existing, but modified) ---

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
        if (!cleanup.success || cleanup.codesDeleted > 0) {
             codes = await readAccessCodes(); // Re-read if cleanup modified data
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
     expiresAt: expiresAt,
     isActive: true,
     authorizedIp: null, // Initialize
     authorizedOnDeviceId: null, // Initialize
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
                 if (isBefore(parseISO(codes[codeIndex].expiresAt), new Date())) {
                    console.warn(`Reactivating expired code ${codes[codeIndex].code}. Expiry: ${codes[codeIndex].expiresAt}`);
                 }
            } catch { /* ignore */ }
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
    if (updates.expiresAt !== undefined) {
        if (updates.expiresAt === "") validatedExpiresAt = "";
        else {
            try {
                const date = parseISO(updates.expiresAt);
                if (!isValidDate(date) || isNaN(date.getTime())) return { success: false, message: 'Invalid expiry date format. Use YYYY-MM-DDTHH:mm:ss.sssZ or empty.' };
                validatedExpiresAt = date.toISOString();
            } catch { return { success: false, message: 'Invalid expiry date format.' }; }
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
        try { codeToUpdate.lastAuthorizedAt = formatISO(new Date()); } catch { codeToUpdate.lastAuthorizedAt = null; }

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
        let baseDate = now;

        if (codeToRenew.expiresAt) {
            try {
                const currentExpiry = parseISO(codeToRenew.expiresAt);
                if (isValidDate(currentExpiry) && !isNaN(currentExpiry.getTime()) && isFuture(currentExpiry)) {
                    baseDate = currentExpiry;
                }
            } catch { /* use 'now' as base */ }
        }
        let newExpiryDateISO: string;
        try { newExpiryDateISO = formatISO(addDays(baseDate, renewalDays)); } catch { return { success: false, message: 'Failed to calculate new expiry date.' }; }

        codeToRenew.expiresAt = newExpiryDateISO;
        codeToRenew.isActive = true;
        try { codeToRenew.lastAuthorizedAt = formatISO(now); } catch { codeToRenew.lastAuthorizedAt = null; }

        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess
            ? { success: true, message: `Code renewed for ${renewalDays} days.`, newExpiryDate: newExpiryDateISO }
            : { success: false, message: 'Failed to save renewed code.' };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

// Renamed from removeAuthorizedIpAction to clearAuthorizedIpForCodeAction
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
        const deleteResult = await deleteIpAction(authorizedIp, authorizedOnDeviceId);
        if (!deleteResult.success) {
            console.warn(`Failed to delete IP ${authorizedIp} from ControlD device ${authorizedOnDeviceId}: ${deleteResult.message}. Clearing locally.`);
        }

        codeData.authorizedIp = null;
        codeData.authorizedOnDeviceId = null;
        try { codeData.lastAuthorizedAt = formatISO(new Date()); } catch { codeData.lastAuthorizedAt = null; }

        const writeSuccess = await writeAccessCodes(codes);
        return writeSuccess ? { success: true, message: 'Authorized IP cleared successfully.' } : { success: false, message: 'Failed to update code after clearing IP.'};
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function deleteAccessCodeAction(codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) return { success: false, message: 'Access code ID required.' };
    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);
        if (codeIndex === -1) return { success: true, message: 'Code not found (already deleted).' };
        const codeToDelete = codes[codeIndex];

        if (codeToDelete.authorizedIp && codeToDelete.authorizedOnDeviceId) {
            console.log(`Deleting code ${codeToDelete.code}. Removing IP ${codeToDelete.authorizedIp} from device ${codeToDelete.authorizedOnDeviceId}.`);
            const deleteIpRes = await deleteIpAction(codeToDelete.authorizedIp, codeToDelete.authorizedOnDeviceId);
            if (!deleteIpRes.success) console.warn(`Failed to delete IP for code ${codeToDelete.code}: ${deleteIpRes.message}`);
        }

        codes.splice(codeIndex, 1);
        const writeSuccess = await writeAccessCodes(codes);
        if (!writeSuccess) return { success: false, message: `Code IP cleared (if any), but failed to update local file.` };
        return { success: true, message: `Access code ${codeToDelete.code} deleted.` };
    } catch (e) { return { success: false, message: `Server error.`}; }
}

export async function cleanupExpiredCodesAction(currentCodes: AccessCodeData[]): Promise<CleanupResult> {
    const now = new Date();
    let codesDeletedCount = 0;
    let totalIpsDeleted = 0; // This counts successful de-authorizations
    let totalIpsFailed = 0; // This counts failed de-authorizations
    let anyWriteFailed = false;

    const codesToDeleteIds: string[] = [];

    for (const code of currentCodes) {
        if (code.expiresAt) {
            try {
                const expiresAtDate = parseISO(code.expiresAt);
                if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, now)) {
                    codesToDeleteIds.push(code.id);
                }
            } catch { /* ignore parse error */ }
        }
    }

    if (codesToDeleteIds.length > 0) {
        for (const codeId of codesToDeleteIds) {
            const codeData = currentCodes.find(c => c.id === codeId); // Find from original list for IP info
            if (codeData && codeData.authorizedIp && codeData.authorizedOnDeviceId) {
                const delIpRes = await deleteIpAction(codeData.authorizedIp, codeData.authorizedOnDeviceId);
                if (delIpRes.success) totalIpsDeleted++; else totalIpsFailed++;
            }
            // Now delete the code entry itself. deleteAccessCodeAction doesn't need to re-delete IP as we did it.
            // But to be safe and simpler, let's call the full deleteAccessCodeAction.
            // It handles not found IP gracefully.
            const deleteCodeResult = await deleteAccessCodeAction(codeId); // This will re-read codes
            if (deleteCodeResult.success) {
                 codesDeletedCount++;
                 // We can't reliably count IPs from its message anymore as structure changed.
                 // Rely on our direct IP deletion counts above.
            } else {
                 anyWriteFailed = true; // If deleting code fails, it means write error.
                 console.error(`Failed to delete expired code ${codeId} fully: ${deleteCodeResult.message}`);
            }
        }
    }

    let finalMessage = `Cleaned up ${codesDeletedCount} expired codes. De-authorized ${totalIpsDeleted} IPs, ${totalIpsFailed} failed attempts.`;
    if (anyWriteFailed) finalMessage += " WARNING: File write operations failed during cleanup.";

    return {
        success: !anyWriteFailed,
        message: finalMessage,
        codesDeleted: codesDeletedCount,
        ipsDeleted: totalIpsDeleted, // Sum of successful IP de-authorizations
        ipsFailedToDelete: totalIpsFailed, // Sum of failed IP de-authorizations
    };
}

    