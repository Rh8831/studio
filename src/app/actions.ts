'use server';

import { v4 as uuidv4 } from 'uuid';
import { addMonths, isBefore, parseISO } from 'date-fns';
import fs from 'fs/promises';
import path from 'path';

// --- Constants ---
const DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'accessCodes.json');

// --- Interfaces ---
export interface AuthorizationResult {
  success: boolean;
  message: string;
  dnsServers?: string[]; // Only present on success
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


// --- Existing Action (Authorize IP - No DB needed) ---

/**
 * Server action to authorize an IP address via the ControlD API.
 * This function runs ONLY on the server.
 *
 * @param ipAddress The IP address to authorize.
 * @returns A promise resolving to an AuthorizationResult.
 */
export async function authorizeIpAction(ipAddress: string): Promise<AuthorizationResult> {
  console.log(`Attempting to authorize IP: ${ipAddress} on the server.`);

  const url = "https://api.controld.com/access";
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
    const response = await fetch(url, {
      method: 'POST',
      headers: headers,
      body: payload.toString(),
      cache: 'no-store', // Ensure fresh request every time
    });

    const responseData = await response.json();
    console.log("ControlD API Response:", responseData);

    if (!response.ok) {
      let errorMessage = `API request failed with status ${response.status}.`;
      if (responseData?.error?.message) {
          errorMessage = responseData.error.message;
      } else if (responseData?.message) {
          errorMessage = responseData.message;
      }
      console.error("ControlD API Error:", errorMessage);
      return {
        success: false,
        message: `Error from ControlD: ${errorMessage}`,
      };
    }

    if (responseData.success === true) {
      return {
        success: true,
        message: responseData.message || 'IP address authorized successfully.',
        dnsServers: ['76.76.2.113', '76.76.10.113'],
      };
    } else {
        const failureMessage = responseData.message || 'ControlD reported an unsuccessful operation.';
        console.warn("ControlD Operation Unsuccessful:", failureMessage);
        return {
            success: false,
            message: failureMessage,
        };
    }

  } catch (error) {
    console.error('Error authorizing IP via ControlD API:', error);
    let message = 'An unexpected error occurred while contacting the authorization service.';
    if (error instanceof Error) {
        message = error.message;
    }
    return {
      success: false,
      message: message,
    };
  }
}


// --- New Action for Code-Based Authorization (Uses File System) ---

/**
 * Server action to authorize an IP address using a provided access code.
 * Checks code validity and expiry from the JSON file, then calls the ControlD API.
 * Updates the authorized IP in the JSON file.
 *
 * @param accessCode The access code provided by the user.
 * @param ipAddress The IP address to authorize.
 * @returns A promise resolving to an AuthorizationResult.
 */
export async function authorizeIpWithCodeAction(accessCode: string, ipAddress: string): Promise<AuthorizationResult> {
   if (!accessCode || !ipAddress) {
        return { success: false, message: 'Access code and IP address are required.' };
   }

   console.log(`Attempting to authorize IP: ${ipAddress} using code: ${accessCode}`);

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
        // Optionally deactivate the code here
        codes[codeIndex].isActive = false;
        await writeAccessCodes(codes); // Write changes
        return { success: false, message: 'Access code has expired.' };
     }

     // --- Call ControlD API ---
     const controlDResult = await authorizeIpAction(ipAddress); // Reuse the existing API call logic

     if (!controlDResult.success) {
        // Don't update file if ControlD fails
       return { success: false, message: `ControlD authorization failed: ${controlDResult.message}` };
     }

     // --- Update code data and write back to file ---
     codes[codeIndex].authorizedIp = ipAddress;
     codes[codeIndex].lastAuthorizedAt = new Date().toISOString(); // Store as ISO string
     // Optionally increment an authorization count?

     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) {
        // Handle potential write error, maybe rollback or log issue
        console.error(`Failed to write updated code data for ${accessCode}`);
        // Decide if this should be a user-facing error or just logged
        return { success: false, message: 'Authorization successful, but failed to record update. Please contact support if issues persist.' };
     }

     console.log(`Successfully authorized IP ${ipAddress} for code ${accessCode}`);

     // Return success with DNS servers from the ControlD result
     return {
       success: true,
       message: controlDResult.message || 'IP authorized successfully using access code.',
       dnsServers: controlDResult.dnsServers,
     };

   } catch (error) {
     console.error('Error authorizing IP with code:', error);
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


// --- Admin Actions (Uses File System) ---

/**
 * Server action for Admins to get all access codes.
 * Reads codes from the JSON file.
 * IMPORTANT: Add proper admin authorization check before calling this.
 * @returns A promise resolving to { success: boolean, codes: AccessCodeData[], message?: string }.
 */
export async function getAccessCodesAction(): Promise<{ success: boolean; codes: AccessCodeData[]; message?: string }> {
    // --- TODO: Implement Admin Check ---
    // const isAdmin = await checkAdminStatus(); // Replace with your actual admin check logic
    // if (!isAdmin) {
    //   console.warn("Unauthorized attempt to get access codes.");
    //   return { success: false, codes: [], message: 'Unauthorized: Admin privileges required.' };
    // }
    // --- End Admin Check ---
    try {
        const codes = await readAccessCodes();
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
 * IMPORTANT: Add proper admin authorization check before calling this.
 *
 * @param validityMonths - How many months the code should be valid for.
 * @param notes - Optional admin notes about the code/user.
 * @returns A promise resolving to { success: boolean, message: string, accessCode?: string }.
 */
export async function generateAccessCodeAction(validityMonths: number, notes?: string): Promise<{ success: boolean; message: string; accessCode?: string }> {
    // --- TODO: Implement Admin Check ---
    // const isAdmin = await checkAdminStatus();
    // if (!isAdmin) {
    //   console.warn("Unauthorized attempt to generate access code.");
    //   return { success: false, message: 'Unauthorized: Admin privileges required.' };
    // }
    // --- End Admin Check ---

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
 * IMPORTANT: Add proper admin authorization check before calling this.
 *
 * @param accessCode The code to deactivate.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function deactivateAccessCodeAction(accessCode: string): Promise<{ success: boolean; message: string }> {
    // --- TODO: Implement Admin Check ---
    // const isAdmin = await checkAdminStatus();
    // if (!isAdmin) {
    //   console.warn(`Unauthorized attempt to deactivate code: ${accessCode}`);
    //   return { success: false, message: 'Unauthorized: Admin privileges required.' };
    // }
    // --- End Admin Check ---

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

// --- Potentially Add: Reactivate Code Action ---
// Similar logic to deactivate, but sets isActive to true.
// Could add checks (e.g., don't reactivate expired codes unless intended).
export async function reactivateAccessCodeAction(accessCode: string): Promise<{ success: boolean; message: string }> {
    // --- TODO: Implement Admin Check ---
    // const isAdmin = await checkAdminStatus();
    // if (!isAdmin) {
    //   console.warn(`Unauthorized attempt to reactivate code: ${accessCode}`);
    //   return { success: false, message: 'Unauthorized: Admin privileges required.' };
    // }
    // --- End Admin Check ---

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
        // const now = new Date();
        // const expiresAtDate = parseISO(codes[codeIndex].expiresAt);
        // if (isBefore(expiresAtDate, now)) {
        //     return { success: false, message: 'Cannot reactivate an expired code.' };
        // }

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
