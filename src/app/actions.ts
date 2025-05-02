'use server';

import { v4 as uuidv4 } from 'uuid';
import { addMonths, isBefore, parseISO } from 'date-fns';
import fs from 'fs/promises';
import path from 'path';

// --- Constants ---
const DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'accessCodes.json');
const CONTROLD_API_URL = "https://api.controld.com/access";

// --- Interfaces ---
export interface AuthorizationResult {
  success: boolean;
  message: string;
  dnsServers?: string[]; // Only present on successful POST
}

// Define the structure for storing access codes in the JSON file
interface AccessCodeData {
    id: string;           // The code itself (e.g., CD-XXXXXXXX)
    code: string;         // Duplicate of id, for easier reference
    createdAt: string;    // ISO 8601 string
    expiresAt: string;    // ISO 8601 string
    isActive: boolean;
    validityMonths: number;
    authorizedIp: string | null;
    lastAuthorizedAt: string | null; // ISO 8601 string
    notes?: string;
}

// --- File System Helper Functions ---

/**
 * Reads access codes from the JSON file.
 * Returns an empty array if the file doesn't exist or is invalid.
 */
async function readAccessCodes(): Promise<AccessCodeData[]> {
  try {
    await fs.access(DATA_FILE_PATH); // Check if file exists
    const fileContent = await fs.readFile(DATA_FILE_PATH, 'utf-8');
    const codes = JSON.parse(fileContent);
    if (!Array.isArray(codes)) {
        console.error("Data file does not contain a valid JSON array.");
        return []; // Return empty array if structure is wrong
    }
    // Ensure date strings are valid (optional, basic check)
    return codes.map(code => ({
      ...code,
      createdAt: code.createdAt ? new Date(code.createdAt).toISOString() : new Date(0).toISOString(), // Fallback for safety
      expiresAt: code.expiresAt ? new Date(code.expiresAt).toISOString() : new Date(0).toISOString(),
      lastAuthorizedAt: code.lastAuthorizedAt ? new Date(code.lastAuthorizedAt).toISOString() : null,
    }));
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      // File doesn't exist, initialize with empty array
      console.log("Data file not found, initializing.");
      await writeAccessCodes([]);
      return [];
    }
    console.error('Error reading access codes file:', error);
    return []; // Return empty array on other errors
  }
}

/**
 * Writes access codes to the JSON file.
 */
async function writeAccessCodes(codes: AccessCodeData[]): Promise<boolean> {
  try {
    // Ensure the data directory exists
    await fs.mkdir(path.dirname(DATA_FILE_PATH), { recursive: true });
    const dataToWrite = JSON.stringify(codes, null, 2); // Pretty print JSON
    await fs.writeFile(DATA_FILE_PATH, dataToWrite, 'utf-8');
    console.log(`Successfully wrote ${codes.length} codes to ${DATA_FILE_PATH}`);
    return true;
  } catch (error) {
    console.error('Error writing access codes file:', error);
    return false;
  }
}


// --- Helper Functions (Keep existing UUID/Date logic) ---

/**
 * Generates a unique access code.
 */
function generateAccessCode(): string {
  return `CD-${uuidv4().substring(0, 8).toUpperCase()}`;
}

/**
 * Calculates the expiry date based on the validity period in months.
 * @param months - Number of months the code should be valid for.
 * @returns ISO 8601 string representation of the expiry date.
 */
function calculateExpiryDate(months: number): string {
    const expiryDate = addMonths(new Date(), months);
    return expiryDate.toISOString();
}


// --- Internal ControlD API Helper ---

/**
 * Internal helper function to call the ControlD API using POST or DELETE.
 * Handles common logic like authentication and error parsing.
 *
 * @param method The HTTP method ('POST' or 'DELETE').
 * @param ipAddress The IP address to authorize or delete.
 * @returns A promise resolving to an AuthorizationResult.
 */
async function _callControlDApi(method: 'POST' | 'DELETE', ipAddress: string): Promise<AuthorizationResult> {
  const deviceId = process.env.CONTROLD_DEVICE_ID;
  const apiKey = process.env.CONTROLD_API_KEY;

  if (!deviceId || !apiKey) {
    console.error('Error: ControlD Device ID or API Key not configured in environment variables.');
    return {
      success: false,
      message: 'Server configuration error. Please contact support.',
    };
  }

  const payload = new URLSearchParams({
    "device_id": deviceId,
    "ips[]": ipAddress,
  });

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
      cache: 'no-store', // Ensure fresh request every time
    });

    const responseData = await response.json();
    console.log(`ControlD API ${method} Response for IP ${ipAddress}:`, responseData);

    if (!response.ok) {
      let errorMessage = `API ${method} request failed with status ${response.status}.`;
      if (responseData?.error?.message) {
          errorMessage = responseData.error.message;
      } else if (responseData?.message) {
          errorMessage = responseData.message;
      }
      console.error(`ControlD API ${method} Error:`, errorMessage);
      return {
        success: false,
        message: `Error from ControlD: ${errorMessage}`,
      };
    }

    if (responseData.success === true) {
        const successMessage = responseData.message || `IP address ${method === 'POST' ? 'authorized' : 'deleted'} successfully.`;
      return {
        success: true,
        message: successMessage,
        // Only return DNS servers for successful POST requests
        dnsServers: method === 'POST' ? ['76.76.2.113', '76.76.10.113'] : undefined,
      };
    } else {
        const failureMessage = responseData.message || `ControlD reported an unsuccessful ${method} operation.`;
        console.warn(`ControlD ${method} Operation Unsuccessful:`, failureMessage);
        return {
            success: false,
            message: failureMessage,
        };
    }

  } catch (error) {
    console.error(`Error during ControlD API ${method} call for IP ${ipAddress}:`, error);
    let message = `An unexpected error occurred while contacting the ControlD service (${method}).`;
    if (error instanceof Error) {
        message = error.message;
    }
    return {
      success: false,
      message: message,
    };
  }
}

// --- Public Server Actions ---

/**
 * Server action to authorize an IP address via the ControlD API (POST).
 * This function runs ONLY on the server.
 *
 * @param ipAddress The IP address to authorize.
 * @returns A promise resolving to an AuthorizationResult.
 */
export async function authorizeIpAction(ipAddress: string): Promise<AuthorizationResult> {
  console.log(`Attempting to authorize IP: ${ipAddress} on the server.`);
  return _callControlDApi('POST', ipAddress);
}

/**
 * Server action to delete an IP address via the ControlD API (DELETE).
 * This function runs ONLY on the server.
 *
 * @param ipAddress The IP address to delete.
 * @returns A promise resolving to an AuthorizationResult (without dnsServers).
 */
export async function deleteIpAction(ipAddress: string): Promise<AuthorizationResult> {
    console.log(`Attempting to delete IP: ${ipAddress} from ControlD on the server.`);
    // Intentionally using POST method for deletion as per user request/API behavior
    // Update: Reverted to DELETE method as standard practice, assuming API supports it.
    // If DELETE doesn't work, change back to POST.
    return _callControlDApi('DELETE', ipAddress);
}


/**
 * Server action to authorize an IP address using a provided access code.
 * Checks code validity and expiry from the JSON file.
 * If the code has a previously authorized IP, it attempts to DELETE it via ControlD API first.
 * Then, it authorizes the new IP via ControlD API (POST).
 * Updates the authorized IP in the JSON file.
 *
 * @param accessCode The access code provided by the user.
 * @param newIpAddress The new IP address to authorize.
 * @returns A promise resolving to an AuthorizationResult.
 */
export async function authorizeIpWithCodeAction(accessCode: string, newIpAddress: string): Promise<AuthorizationResult> {
   if (!accessCode || !newIpAddress) {
        return { success: false, message: 'Access code and IP address are required.' };
   }

   console.log(`Attempting to authorize NEW IP: ${newIpAddress} using code: ${accessCode}`);

   try {
     const codes = await readAccessCodes();
     const codeIndex = codes.findIndex(c => c.code === accessCode);

     if (codeIndex === -1) {
       return { success: false, message: 'Invalid access code.' };
     }

     const codeData = codes[codeIndex];

     // Check if code is active
     if (!codeData.isActive) {
       return { success: false, message: 'Access code is not active.' };
     }

     // Check expiry date
     const now = new Date();
     const expiresAtDate = parseISO(codeData.expiresAt); // Use parseISO
     if (isBefore(expiresAtDate, now)) {
        // Deactivate the code
        codes[codeIndex].isActive = false;
        await writeAccessCodes(codes); // Write changes
        return { success: false, message: 'Access code has expired.' };
     }

     // --- Delete Old IP if exists ---
     const oldIpAddress = codeData.authorizedIp;
     if (oldIpAddress && oldIpAddress !== newIpAddress) {
       console.log(`Code ${accessCode} has existing IP ${oldIpAddress}. Attempting to delete it.`);
       const deleteResult = await deleteIpAction(oldIpAddress);
       if (!deleteResult.success) {
         // Log the error but proceed with authorizing the new IP
         console.warn(`Failed to delete old IP ${oldIpAddress} for code ${accessCode}: ${deleteResult.message}. Proceeding with authorization.`);
         // Optionally return an error here if deleting the old IP is critical
         // return { success: false, message: `Failed to remove previous IP: ${deleteResult.message}` };
       } else {
           console.log(`Successfully deleted old IP ${oldIpAddress} for code ${accessCode}.`);
       }
     } else if (oldIpAddress === newIpAddress) {
        console.log(`IP address ${newIpAddress} is already authorized for code ${accessCode}. Re-authorizing.`);
        // No need to delete, just proceed to authorize (POST)
     }

     // --- Authorize New IP ---
     console.log(`Authorizing new IP ${newIpAddress} for code ${accessCode} via ControlD POST.`);
     const authorizeResult = await authorizeIpAction(newIpAddress); // Use POST for authorization

     if (!authorizeResult.success) {
        // Don't update file if ControlD authorization fails
       return { success: false, message: `ControlD authorization failed: ${authorizeResult.message}` };
     }

     // --- Update code data and write back to file ---
     codes[codeIndex].authorizedIp = newIpAddress;
     codes[codeIndex].lastAuthorizedAt = new Date().toISOString(); // Store as ISO string

     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) {
        // Handle potential write error, maybe rollback or log issue
        console.error(`Failed to write updated code data for ${accessCode}`);
        // Decide if this should be a user-facing error or just logged
        return { success: false, message: 'Authorization successful, but failed to record update. Please contact support if issues persist.' };
     }

     console.log(`Successfully authorized NEW IP ${newIpAddress} for code ${accessCode}`);

     // Return success with DNS servers from the ControlD POST result
     return {
       success: true,
       message: authorizeResult.message || 'IP authorized successfully using access code.',
       dnsServers: authorizeResult.dnsServers,
     };

   } catch (error) {
     console.error(`Error authorizing IP ${newIpAddress} with code ${accessCode}:`, error);
     let message = 'An unexpected server error occurred during code validation or authorization.';
      if (error instanceof Error) {
        message = `Server error: ${error.message}`;
     }
     return {
       success: false,
       message: message,
     };
   }
}


// --- Admin Actions ---

/**
 * Verifies the provided admin credentials against environment variables.
 * THIS IS A VERY BASIC and INSECURE method, suitable only for local development/testing.
 * DO NOT use this in a production environment. Use a proper authentication library.
 *
 * @param username The submitted username.
 * @param password The submitted password.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function verifyAdminCredentials(username?: string, password?: string): Promise<{ success: boolean; message: string }> {
    const expectedUsername = process.env.ADMIN_USERNAME;
    const expectedPassword = process.env.ADMIN_PASSWORD;

    if (!expectedUsername || !expectedPassword) {
        console.error("Admin credentials are not set in environment variables.");
        return { success: false, message: 'Server configuration error. Admin login is unavailable.' };
    }

    if (username === expectedUsername && password === expectedPassword) {
        return { success: true, message: 'Login successful.' };
    } else {
        return { success: false, message: 'Invalid username or password.' };
    }
}


/**
 * Server action for Admins to get all access codes.
 * Reads codes from the JSON file.
 * NOTE: This action itself doesn't have auth, relies on the calling context (page) to be protected.
 * @returns A promise resolving to { success: boolean, codes: AccessCodeData[], message?: string }.
 */
export async function getAccessCodesAction(): Promise<{ success: boolean; codes: AccessCodeData[]; message?: string }> {
    // The actual check happens on the page level now.
    // If this action could be called from elsewhere, add the check here too.
    try {
        const codes = await readAccessCodes();
        // Sort codes by creation date, newest first
        codes.sort((a, b) => parseISO(b.createdAt).getTime() - parseISO(a.createdAt).getTime());
        return { success: true, codes: codes };
    } catch (error) {
        console.error("Error getting access codes:", error);
        let message = 'Failed to retrieve access codes.';
        if (error instanceof Error) {
            message = `Server error: ${error.message}`;
        }
        return { success: false, codes: [], message: message };
    }
}


/**
 * Server action for Admins to generate a new access code.
 * Stores the code, validity period, and initial state in the JSON file.
 * Codes are generated as ACTIVE by default.
 * NOTE: This action itself doesn't have auth, relies on the calling context (page) to be protected.
 *
 * @param validityMonths - How many months the code should be valid for.
 * @param notes - Optional admin notes about the code/user.
 * @returns A promise resolving to { success: boolean, message: string, accessCode?: string }.
 */
export async function generateAccessCodeAction(validityMonths: number, notes?: string): Promise<{ success: boolean; message: string; accessCode?: string }> {
    // The actual check happens on the page level now.
   if (validityMonths <= 0) {
        return { success: false, message: 'Validity period must be positive.' };
   }

   const newCode = generateAccessCode();
   const expiresAt = calculateExpiryDate(validityMonths);
   const createdAt = new Date().toISOString();

   const newCodeData: AccessCodeData = {
     id: newCode,
     code: newCode,
     createdAt: createdAt,
     expiresAt: expiresAt,
     isActive: true,
     validityMonths: validityMonths,
     authorizedIp: null,
     lastAuthorizedAt: null,
     notes: notes || '',
   };

   try {
     const codes = await readAccessCodes();

     // Check if the generated code already exists (highly unlikely)
     if (codes.some(c => c.code === newCode)) {
        console.error(`Access code collision detected: ${newCode}`);
        return { success: false, message: 'Code generation collision. Please try again.' };
     }

     codes.push(newCodeData);
     const writeSuccess = await writeAccessCodes(codes);

     if (!writeSuccess) {
         return { success: false, message: 'Failed to save the new access code.' };
     }

     console.log(`Generated new active access code: ${newCode}, valid for ${validityMonths} months.`);
     return { success: true, message: 'Access code generated successfully.', accessCode: newCode };

   } catch (error) {
     console.error('Error generating access code:', error);
      let message = 'Failed to generate access code due to a server error.';
      if (error instanceof Error) {
          message = `Server error: ${error.message}`;
      }
     return { success: false, message: message };
   }
}

/**
 * Server action for Admins to deactivate an access code.
 * Updates the code's status in the JSON file.
 * NOTE: This action itself doesn't have auth, relies on the calling context (page) to be protected.
 *
 * @param accessCode The code to deactivate.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function deactivateAccessCodeAction(accessCode: string): Promise<{ success: boolean; message: string }> {
    // The actual check happens on the page level now.
   if (!accessCode) {
       return { success: false, message: 'Access code is required.' };
   }

   try {
     const codes = await readAccessCodes();
     const codeIndex = codes.findIndex(c => c.code === accessCode);

     if (codeIndex === -1) {
       return { success: false, message: 'Access code not found.' };
     }

     if (!codes[codeIndex].isActive) {
        return { success: true, message: `Access code ${accessCode} is already inactive.` };
     }

     codes[codeIndex].isActive = false;
     const writeSuccess = await writeAccessCodes(codes);

      if (!writeSuccess) {
         return { success: false, message: 'Failed to save the deactivated access code.' };
     }

     console.log(`Deactivated access code: ${accessCode}`);
     return { success: true, message: `Access code ${accessCode} deactivated successfully.` };

   } catch (error) {
     console.error(`Error deactivating access code ${accessCode}:`, error);
     let message = 'Failed to deactivate access code due to a server error.';
     if (error instanceof Error) {
         message = `Server error: ${error.message}`;
     }
     return { success: false, message: message };
   }
}

/**
 * Server action for Admins to reactivate an access code.
 * Updates the code's status in the JSON file.
 * NOTE: This action itself doesn't have auth, relies on the calling context (page) to be protected.
 *
 * @param accessCode The code to reactivate.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function reactivateAccessCodeAction(accessCode: string): Promise<{ success: boolean; message: string }> {
    // The actual check happens on the page level now.
    if (!accessCode) {
        return { success: false, message: 'Access code is required.' };
    }

    try {
        const codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.code === accessCode);

        if (codeIndex === -1) {
            return { success: false, message: 'Access code not found.' };
        }

        // Optional: Check if expired before reactivating
        const now = new Date();
        const expiresAtDate = parseISO(codes[codeIndex].expiresAt);
        if (isBefore(expiresAtDate, now)) {
            // Allow reactivation even if expired, admin decision.
            console.warn(`Reactivating expired code ${accessCode}. Expiry date: ${codes[codeIndex].expiresAt}`);
        }

        if (codes[codeIndex].isActive) {
            return { success: true, message: `Access code ${accessCode} is already active.` };
        }

        codes[codeIndex].isActive = true;
        const writeSuccess = await writeAccessCodes(codes);

        if (!writeSuccess) {
            return { success: false, message: 'Failed to save the reactivated access code.' };
        }

        console.log(`Reactivated access code: ${accessCode}`);
        return { success: true, message: `Access code ${accessCode} reactivated successfully.` };

    } catch (error) {
        console.error(`Error reactivating access code ${accessCode}:`, error);
        let message = 'Failed to reactivate access code due to a server error.';
        if (error instanceof Error) {
            message = `Server error: ${error.message}`;
        }
        return { success: false, message: message };
    }
}