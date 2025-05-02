
'use server';

import { v4 as uuidv4 } from 'uuid';
import { addDays, isBefore, parseISO, isValid as isValidDate, differenceInMilliseconds, formatISO, isFuture } from 'date-fns'; // Added addDays, isFuture
import fs from 'fs/promises';
import path from 'path';

// --- Constants ---
const DATA_FILE_PATH = path.resolve(process.cwd(), 'data', 'accessCodes.json');
const CONTROLD_API_URL = "https://api.controld.com/access";
const DEFAULT_MAX_IPS = 1;

// --- Interfaces ---
export interface AuthorizationResult {
  success: boolean;
  message: string;
  dnsServers?: string[]; // Only present on successful POST
}

// Updated structure for storing access codes in the JSON file
export interface AccessCodeData { // Exporting for use in admin component
    id: string;           // The code itself (e.g., CD-XXXXXXXX)
    code: string;         // Duplicate of id, for easier reference
    createdAt: string;    // ISO 8601 string
    expiresAt: string;    // ISO 8601 string (Can be empty string "" if no expiry)
    isActive: boolean;
    // validityMonths removed - duration is implied by createdAt and expiresAt
    maxAuthorizedIps: number; // New: Maximum number of IPs allowed
    authorizedIps: string[]; // New: Array of authorized IPs
    lastAuthorizedAt: string | null; // ISO 8601 string (Timestamp of the last modification to authorizedIps)
    notes?: string;
}

// Updated structure for cleanup result
interface CleanupResult {
    success: boolean;
    message: string;
    codesDeleted: number; // Renamed from codesCleaned
    ipsDeleted: number;
    ipsFailedToDelete: number;
}


// --- File System Helper Functions ---

/**
 * Reads access codes from the JSON file.
 * Returns an empty array if the file doesn't exist or is invalid.
 * Ensures date fields are valid ISO strings or null/empty.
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
    // Ensure structure and defaults for backward compatibility
    return codes.map(code => {
      let createdAtISO: string;
      try {
          const parsedCreatedAt = parseISO(code.createdAt);
          createdAtISO = (isValidDate(parsedCreatedAt) && !isNaN(parsedCreatedAt.getTime())) ? parsedCreatedAt.toISOString() : new Date(0).toISOString(); // Default to epoch if invalid
      } catch {
          createdAtISO = new Date(0).toISOString(); // Default on parsing error
      }

      let expiresAtISO: string;
      if (code.expiresAt === "" || code.expiresAt === null || code.expiresAt === undefined) {
           expiresAtISO = ""; // Explicitly allow empty string for no expiry
      } else {
          try {
              const parsedExpiresAt = parseISO(code.expiresAt);
              // Ensure it's a valid date and not NaN before converting back to ISO string
              expiresAtISO = (isValidDate(parsedExpiresAt) && !isNaN(parsedExpiresAt.getTime())) ? parsedExpiresAt.toISOString() : new Date(0).toISOString(); // Default to epoch if invalid
          } catch {
              expiresAtISO = new Date(0).toISOString(); // Default on parsing error
          }
      }


       let lastAuthorizedAtISO: string | null;
       if (code.lastAuthorizedAt === null || code.lastAuthorizedAt === undefined || code.lastAuthorizedAt === "") {
            lastAuthorizedAtISO = null;
       } else {
           try {
               const parsedLastAuth = parseISO(code.lastAuthorizedAt);
                // Ensure it's a valid date and not NaN before converting back to ISO string
               lastAuthorizedAtISO = (isValidDate(parsedLastAuth) && !isNaN(parsedLastAuth.getTime())) ? parsedLastAuth.toISOString() : null; // Default to null if invalid
           } catch {
                lastAuthorizedAtISO = null; // Default on parsing error
           }
       }


       return {
          id: code.id || `CD-${uuidv4().substring(0, 8).toUpperCase()}`, // Ensure ID exists and is unique
          code: code.code || code.id || `CD-${uuidv4().substring(0, 8).toUpperCase()}`, // Ensure code exists
          createdAt: createdAtISO,
          expiresAt: expiresAtISO,
          isActive: typeof code.isActive === 'boolean' ? code.isActive : false,
          // validityMonths removed
          maxAuthorizedIps: typeof code.maxAuthorizedIps === 'number' && code.maxAuthorizedIps > 0 ? code.maxAuthorizedIps : DEFAULT_MAX_IPS, // Default if missing/invalid
          authorizedIps: Array.isArray(code.authorizedIps) ? code.authorizedIps : (code.authorizedIp ? [code.authorizedIp] : []), // Convert old field or default to empty array
          lastAuthorizedAt: lastAuthorizedAtISO,
          notes: code.notes || '',
       };
    });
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


// --- Helper Functions ---

/**
 * Generates a unique access code.
 */
function generateAccessCode(): string {
  return `CD-${uuidv4().substring(0, 8).toUpperCase()}`;
}

/**
 * Calculates the expiry date based on the validity period in days.
 * @param days - Number of days the code should be valid for. If 0 or less, no expiry date is set.
 * @returns ISO 8601 string representation of the expiry date, or empty string for no expiry.
 */
function calculateExpiryDate(days: number): string {
    if (days <= 0) return ""; // No expiry
    try {
        const expiryDate = addDays(new Date(), days);
        return formatISO(expiryDate); // Use formatISO for guaranteed ISO string
    } catch (error) {
        console.error("Error calculating expiry date:", error);
        return new Date(0).toISOString(); // Fallback to epoch on error
    }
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

  // Basic IP validation (consider more robust validation if needed)
  const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
  if (!ipRegex.test(ipAddress)) {
      console.error(`Invalid IP address format provided to ControlD API: ${ipAddress}`);
      return { success: false, message: 'Invalid IP address format.' };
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

    let responseData: any;
    try {
        responseData = await response.json();
        console.log(`ControlD API ${method} Response for IP ${ipAddress}:`, responseData);
    } catch (jsonError) {
        // Handle cases where the response is not valid JSON (e.g., 5xx errors with plain text)
        const textResponse = await response.text();
        console.error(`ControlD API ${method} returned non-JSON response (Status ${response.status}):`, textResponse);
        return {
            success: false,
            message: `ControlD API error (Status ${response.status}): ${textResponse.substring(0, 100)}...`, // Show snippet
        };
    }


    if (!response.ok) {
      let errorMessage = `API ${method} request failed with status ${response.status}.`;
      if (responseData?.error?.message) {
          errorMessage = responseData.error.message;
      } else if (responseData?.message) {
          // ControlD sometimes returns errors in the 'message' field even on non-2xx status
          errorMessage = responseData.message;
      } else if (typeof responseData?.error === 'string') {
          errorMessage = responseData.error;
      }
      console.error(`ControlD API ${method} Error:`, errorMessage);
      // Handle specific known error messages
      if (errorMessage.includes("IP doesn't exists")) {
           if (method === 'DELETE') {
              console.log(`ControlD reported IP ${ipAddress} doesn't exist during DELETE. Treating as success.`);
              return { success: true, message: `IP ${ipAddress} was not found in ControlD (already removed).` };
           } else {
               // If POST fails with "doesn't exists", that's unexpected
               return { success: false, message: `ControlD Error (POST): ${errorMessage}` };
           }
      }

      return {
        success: false,
        message: `Error from ControlD: ${errorMessage}`,
      };
    }

    // Check responseData.success specifically for boolean true
    if (responseData.success === true) {
        const successMessage = responseData.message || `IP address ${method === 'POST' ? 'authorized' : 'deleted'} successfully.`;
      return {
        success: true,
        message: successMessage,
        // Only return DNS servers for successful POST requests
        dnsServers: method === 'POST' ? ['76.76.2.113', '76.76.10.113'] : undefined,
      };
    } else {
        // Handle cases where response.ok is true but responseData.success is false or missing
        const failureMessage = responseData.message || `ControlD reported an unsuccessful ${method} operation (but status was ${response.status}).`;
        console.warn(`ControlD ${method} Operation Reported Unsuccessful:`, failureMessage, responseData);
        return {
            success: false,
            message: failureMessage,
        };
    }

  } catch (error) {
    console.error(`Error during ControlD API ${method} call for IP ${ipAddress}:`, error);
    let message = `An unexpected error occurred while contacting the ControlD service (${method}).`;
    if (error instanceof Error) {
        message = `Network or fetch error: ${error.message}`;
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
 * Handles "IP doesn't exists" as a success case for deletion.
 *
 * @param ipAddress The IP address to delete.
 * @returns A promise resolving to an AuthorizationResult (without dnsServers).
 */
export async function deleteIpAction(ipAddress: string): Promise<AuthorizationResult> {
    console.log(`Attempting to delete IP: ${ipAddress} from ControlD on the server.`);
    const result = await _callControlDApi('DELETE', ipAddress);

    // If the API call itself was successful OR if the specific error was "IP doesn't exists"
    if (result.success || (result.message.includes("IP doesn't exists") && !result.success)) {
        console.log(`Deletion considered successful for IP ${ipAddress} (Result: ${result.message})`);
        return { success: true, message: result.message || `IP ${ipAddress} deleted or already removed.` };
    } else {
         console.error(`Deletion failed for IP ${ipAddress}: ${result.message}`);
        return { success: false, message: result.message }; // Return the original failure message
    }
}


/**
 * Server action to authorize an IP address using a provided access code.
 * Checks code validity and expiry.
 * Manages the list of authorized IPs based on `maxAuthorizedIps`.
 * If adding the new IP exceeds the limit, it attempts to DELETE the oldest IP via ControlD API.
 * Then, it authorizes the new IP via ControlD API (POST).
 * Updates the authorized IPs list in the JSON file.
 *
 * @param accessCode The access code provided by the user.
 * @param newIpAddress The new IP address to authorize.
 * @returns A promise resolving to an AuthorizationResult.
 */
export async function authorizeIpWithCodeAction(accessCode: string, newIpAddress: string): Promise<AuthorizationResult> {
   if (!accessCode || !newIpAddress) {
        return { success: false, message: 'کد دسترسی و آدرس IP الزامی است.' }; // Persian
   }
    // Basic IP validation
   const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
   if (!ipRegex.test(newIpAddress)) {
       return { success: false, message: 'فرمت آدرس IP ارائه شده نامعتبر است.' }; // Persian
   }


   console.log(`Attempting to authorize NEW IP: ${newIpAddress} using code: ${accessCode}`);

   try {
     let codes = await readAccessCodes();
     const codeIndex = codes.findIndex(c => c.code === accessCode);

     if (codeIndex === -1) {
       return { success: false, message: 'کد دسترسی نامعتبر.' }; // Persian
     }

     const codeData = codes[codeIndex];

     // Check if code is active
     if (!codeData.isActive) {
       return { success: false, message: 'کد دسترسی فعال نیست.' }; // Persian
     }

     // Check expiry date (only if expiresAt is set and valid)
     if (codeData.expiresAt) {
         const now = new Date();
         try {
             const expiresAtDate = parseISO(codeData.expiresAt);
             if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, now)) {
                 // Code is expired, delete it instead of just deactivating
                 console.log(`Code ${accessCode} expired. Deleting code and associated IPs.`);
                 await deleteAccessCodeAction(codeData.id); // Use the existing delete action
                 return { success: false, message: 'کد دسترسی منقضی شده و حذف شده است.' }; // Persian
             }
         } catch (parseError) {
              console.error(`Error parsing expiresAt date '${codeData.expiresAt}' for code ${accessCode} during authorization. Skipping expiry check.`);
              // Proceed as if not expired if parsing fails, but log the error
         }
     }

     // --- IP Management Logic ---
     const currentIps = codeData.authorizedIps || [];
     const maxIps = codeData.maxAuthorizedIps;
     let ipToDelete: string | null = null;

     // Check if the IP is already authorized
     if (currentIps.includes(newIpAddress)) {
        console.log(`IP ${newIpAddress} is already authorized for code ${accessCode}. Re-authorizing.`);
        // Proceed to re-authorize (POST) without changing the list
     } else {
         // IP is new, check if adding it exceeds the limit
         if (currentIps.length >= maxIps) {
             // Limit reached or exceeded, need to remove the oldest IP
             ipToDelete = currentIps[0]; // Oldest IP is at the beginning
             console.log(`Code ${accessCode} reached IP limit (${maxIps}). Oldest IP ${ipToDelete} will be removed.`);

             // --- Delete Oldest IP from ControlD ---
             const deleteResult = await deleteIpAction(ipToDelete);
             if (!deleteResult.success) {
                 // Log the error but proceed with authorizing the new IP
                 // The user's primary goal is to authorize the NEW IP.
                 console.warn(`Failed to delete oldest IP ${ipToDelete} for code ${accessCode}: ${deleteResult.message}. Proceeding with authorization.`);
                 // Optionally, you could return an error here if deletion is critical,
                 // but it might block the user from using their code.
                 // return { success: false, message: `Failed to remove oldest IP: ${deleteResult.message}` };
             } else {
                 console.log(`Successfully deleted oldest IP ${ipToDelete} for code ${accessCode} from ControlD.`);
             }
             // Remove the oldest IP from our list locally
             codeData.authorizedIps.shift();
         }
         // Add the new IP to the end of the list
         codeData.authorizedIps.push(newIpAddress);
         console.log(`Adding new IP ${newIpAddress} to code ${accessCode}. Current IPs: ${codeData.authorizedIps.join(', ')}`);
     }

     // --- Authorize New IP via ControlD ---
     console.log(`Authorizing IP ${newIpAddress} for code ${accessCode} via ControlD POST.`);
     const authorizeResult = await authorizeIpAction(newIpAddress);

     if (!authorizeResult.success) {
        // If ControlD authorization fails, revert the local IP list changes (if any)
        if (!currentIps.includes(newIpAddress) && ipToDelete) {
            // We added the new IP and removed an old one
            codeData.authorizedIps.pop(); // Remove the newly added IP
            codeData.authorizedIps.unshift(ipToDelete); // Add the old IP back
            console.log(`ControlD authorization failed. Reverted local IP list for code ${accessCode}.`);
        } else if (!currentIps.includes(newIpAddress)) {
             // We just added the new IP (limit not reached)
             codeData.authorizedIps.pop(); // Remove the newly added IP
             console.log(`ControlD authorization failed. Reverted local IP list for code ${accessCode}.`);
        }
       return { success: false, message: `تأیید ControlD ناموفق بود: ${authorizeResult.message}` }; // Persian
     }

     // --- Update code data and write back to file ---
     try {
        codes[codeIndex].lastAuthorizedAt = formatISO(new Date()); // Use formatISO
     } catch (dateError) {
          console.error("Error formatting lastAuthorizedAt date:", dateError);
          codes[codeIndex].lastAuthorizedAt = null; // Fallback to null on error
     }


     const writeSuccess = await writeAccessCodes(codes);
     if (!writeSuccess) {
        // Handle potential write error. The IP *is* authorized in ControlD, but our record is stale.
        console.error(`CRITICAL: Failed to write updated code data for ${accessCode} after successful ControlD authorization.`);
        // Return success but with a warning message.
        return {
            success: true, // ControlD call was successful
            message: 'IP مجاز شد، اما به‌روزرسانی رکورد محلی ناموفق بود. در صورت ادامه مشکل، لطفاً با پشتیبانی تماس بگیرید.', // Persian
            dnsServers: authorizeResult.dnsServers,
         };
     }

     console.log(`Successfully authorized IP ${newIpAddress} for code ${accessCode}. Authorized IPs: ${codes[codeIndex].authorizedIps.join(', ')}`);

     // Return success with DNS servers from the ControlD POST result
     return {
       success: true,
       message: authorizeResult.message || `IP ${newIpAddress} با موفقیت با استفاده از کد دسترسی مجاز شد.`, // Persian
       dnsServers: authorizeResult.dnsServers,
     };

   } catch (error) {
     console.error(`Error authorizing IP ${newIpAddress} with code ${accessCode}:`, error);
     let message = 'خطای سرور غیرمنتظره در حین اعتبارسنجی کد یا تأیید رخ داد.'; // Persian
      if (error instanceof Error) {
        message = `خطای سرور: ${error.message}`; // Persian (Keep error message in English for debugging?)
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
 * Reads codes from the JSON file. Runs cleanup for expired codes.
 */
export async function getAccessCodesAction(): Promise<{ success: boolean; codes: AccessCodeData[]; message?: string }> {
    try {
        let codes = await readAccessCodes();

        // --- Automated Cleanup of Expired Codes ---
        // Run this check every time codes are fetched in admin panel
        const cleanup = await cleanupExpiredCodesAction(codes); // Pass current codes
        if (!cleanup.success) {
             console.warn(`Cleanup of expired codes failed or partially failed: ${cleanup.message}`);
             // Still proceed with returning potentially stale data, but log the issue.
             // Re-read codes if cleanup might have modified them
             codes = await readAccessCodes(); // Re-read after cleanup might have altered the list
        } else if (cleanup.codesDeleted > 0 || cleanup.ipsDeleted > 0) {
             console.log(`Cleanup Result: ${cleanup.message}`);
             // The `codes` array passed to cleanup might be stale if codes were deleted. Re-read.
             codes = await readAccessCodes();
        }
        // --- End Cleanup ---


        // Sort codes by creation date, newest first (after potential cleanup)
        codes.sort((a, b) => {
             try {
                // Handle potentially invalid dates during sort
                const dateA = parseISO(a.createdAt);
                const dateB = parseISO(b.createdAt);
                // Check for valid Date objects AND if they are not NaN
                if (!isValidDate(dateA) || isNaN(dateA.getTime())) return 1; // Push invalid dates down
                if (!isValidDate(dateB) || isNaN(dateB.getTime())) return -1;
                return dateB.getTime() - dateA.getTime();
             } catch {
                 console.error(`Error comparing dates during sort: ${a.createdAt} vs ${b.createdAt}`);
                 return 0; // Avoid crashing on unexpected format errors
             }
        });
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
 * Stores the code, validity period (in days), max IPs, and initial state in the JSON file.
 * Codes are generated as ACTIVE by default.
 *
 * @param validityDays - How many days the code should be valid for. If 0 or less, no expiry date is set.
 * @param maxAuthorizedIps - Maximum number of simultaneous IPs allowed.
 * @param notes - Optional admin notes about the code/user.
 * @returns A promise resolving to { success: boolean, message: string, accessCode?: string }.
 */
export async function generateAccessCodeAction(validityDays: number, maxAuthorizedIps: number, notes?: string): Promise<{ success: boolean; message: string; accessCode?: string }> {
   // Allow 0 for validityDays to mean no expiry
   if (validityDays < 0) {
        return { success: false, message: 'Validity period cannot be negative.' };
   }
   if (maxAuthorizedIps <= 0) {
        return { success: false, message: 'Maximum authorized IPs must be at least 1.' };
   }


   const newCode = generateAccessCode();
   const expiresAt = calculateExpiryDate(validityDays); // Handles 0 correctly
   let createdAtISO: string;
    try {
        createdAtISO = formatISO(new Date());
    } catch (error) {
        console.error("Error formatting createdAt date:", error);
        createdAtISO = new Date(0).toISOString(); // Fallback to epoch
    }

   const newCodeData: AccessCodeData = {
     id: newCode,
     code: newCode,
     createdAt: createdAtISO,
     expiresAt: expiresAt,
     isActive: true,
     // validityDays is not stored, implied by expiresAt
     maxAuthorizedIps: maxAuthorizedIps, // Store the limit
     authorizedIps: [], // Initialize as empty array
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

     console.log(`Generated new active access code: ${newCode}, valid for ${validityDays > 0 ? validityDays + ' days' : 'unlimited'}, max IPs: ${maxAuthorizedIps}.`);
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
 * DOES NOT automatically delete IPs from ControlD - use deleteAccessCodeAction for that.
 *
 * @param accessCode The code to deactivate.
 * @returns A promise resolving to { success: boolean; message: string }.
 */
export async function deactivateAccessCodeAction(accessCode: string): Promise<{ success: boolean; message: string }> {
   if (!accessCode) {
       return { success: false, message: 'Access code is required.' };
   }

   try {
     let codes = await readAccessCodes();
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
 *
 * @param accessCode The code to reactivate.
 * @returns A promise resolving to { success: boolean; message: string }.
 */
export async function reactivateAccessCodeAction(accessCode: string): Promise<{ success: boolean; message: string }> {
    if (!accessCode) {
        return { success: false, message: 'Access code is required.' };
    }

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.code === accessCode);

        if (codeIndex === -1) {
            return { success: false, message: 'Access code not found.' };
        }

        // Optional: Check if expired before reactivating (only if expiresAt is set)
        if (codes[codeIndex].expiresAt) {
            try {
                const now = new Date();
                const expiresAtDate = parseISO(codes[codeIndex].expiresAt);
                 if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, now)) {
                    console.warn(`Reactivating expired code ${accessCode}. Expiry date: ${codes[codeIndex].expiresAt}`);
                    // Admin might want to update expiry manually after reactivation
                 }
            } catch (parseError) {
                 console.error(`Error parsing expiresAt date '${codes[codeIndex].expiresAt}' for code ${accessCode} during reactivation check. Skipping expiry check.`);
            }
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


/**
 * Server action for Admins to update an existing access code.
 * Allows modifying expiry date (accepts ISO string or empty string), max IPs, and notes.
 * If reducing max IPs, attempts to remove excess IPs from ControlD and local list.
 *
 * @param codeId The ID of the code to update.
 * @param updates An object containing the fields to update (expiresAt, maxAuthorizedIps, notes).
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function updateAccessCodeAction(
    codeId: string,
    updates: { expiresAt?: string; maxAuthorizedIps?: number; notes?: string }
): Promise<{ success: boolean; message: string }> {
    if (!codeId) {
        return { success: false, message: 'Access code ID is required.' };
    }

    // Validate updates
    let validatedExpiresAt: string | undefined = undefined;
    if (updates.expiresAt !== undefined) {
        if (updates.expiresAt === "") {
            validatedExpiresAt = ""; // Allow empty string
        } else {
            try {
                const date = parseISO(updates.expiresAt);
                if (!isValidDate(date) || isNaN(date.getTime())) {
                    return { success: false, message: 'Invalid expiry date format provided. Use YYYY-MM-DDTHH:mm:ss.sssZ or leave empty for unlimited.' };
                }
                validatedExpiresAt = date.toISOString(); // Store canonical ISO format
            } catch {
                 return { success: false, message: 'Invalid expiry date format provided.' };
            }
        }
    }

    if (updates.maxAuthorizedIps !== undefined && updates.maxAuthorizedIps <= 0) {
        return { success: false, message: 'Maximum authorized IPs must be at least 1.' };
    }

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);

        if (codeIndex === -1) {
            return { success: false, message: 'Access code not found.' };
        }

        const codeToUpdate = codes[codeIndex];
        let changed = false;

        // Handle expiry update using validated value
        if (validatedExpiresAt !== undefined && codeToUpdate.expiresAt !== validatedExpiresAt) {
            codeToUpdate.expiresAt = validatedExpiresAt; // Directly assign validated ISO string or empty string
            // validityMonths calculation removed
            console.log(`Updated expiry for ${codeId} to ${validatedExpiresAt || 'unlimited'}.`);
            changed = true;
        }

        if (updates.maxAuthorizedIps !== undefined && codeToUpdate.maxAuthorizedIps !== updates.maxAuthorizedIps) {
            // If reducing max IPs, potentially remove excess IPs from ControlD and local list
            if (updates.maxAuthorizedIps < codeToUpdate.maxAuthorizedIps && codeToUpdate.authorizedIps.length > updates.maxAuthorizedIps) {
                const ipsToRemoveCount = codeToUpdate.authorizedIps.length - updates.maxAuthorizedIps;
                const ipsToRemove = codeToUpdate.authorizedIps.slice(0, ipsToRemoveCount); // Remove oldest IPs

                console.warn(`Reducing max IPs for ${codeId} to ${updates.maxAuthorizedIps}. Removing ${ipsToRemoveCount} oldest IPs: ${ipsToRemove.join(', ')}`);

                for (const ipToRemove of ipsToRemove) {
                    const deleteResult = await deleteIpAction(ipToRemove);
                    if (!deleteResult.success) {
                        console.error(`Failed to delete excess IP ${ipToRemove} for code ${codeId} from ControlD: ${deleteResult.message}`);
                        // Decide how to handle this: stop update, continue, log only?
                        // For now, log and continue the update.
                    }
                }
                // Update local list after attempting removal
                codeToUpdate.authorizedIps = codeToUpdate.authorizedIps.slice(ipsToRemoveCount);
            }
            codeToUpdate.maxAuthorizedIps = updates.maxAuthorizedIps;
            console.log(`Updated max IPs for ${codeId} to ${updates.maxAuthorizedIps}`);
            changed = true;
        }


        if (updates.notes !== undefined && codeToUpdate.notes !== updates.notes) {
            codeToUpdate.notes = updates.notes;
            console.log(`Updated notes for ${codeId}`);
            changed = true;
        }

        if (!changed) {
             return { success: true, message: 'No changes detected for the access code.' };
        }

        // Mark last modification time if significant fields changed
        // (Expiry or Max IPs are considered significant modifications)
        if (validatedExpiresAt !== undefined || updates.maxAuthorizedIps !== undefined) {
            try {
                codeToUpdate.lastAuthorizedAt = formatISO(new Date());
            } catch (dateError) {
                 console.error("Error formatting lastAuthorizedAt date during update:", dateError);
                 codeToUpdate.lastAuthorizedAt = null; // Fallback
            }

        }


        const writeSuccess = await writeAccessCodes(codes);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save the updated access code.' };
        }

        console.log(`Successfully updated access code: ${codeId}`);
        return { success: true, message: 'Access code updated successfully.' };

    } catch (error) {
        console.error(`Error updating access code ${codeId}:`, error);
        let message = 'Failed to update access code due to a server error.';
        if (error instanceof Error) {
            message = `Server error: ${error.message}`;
        }
        return { success: false, message: message };
    }
}


/**
 * Server action for Admins to renew an access code by extending its expiry date.
 * Adds the specified number of days to the current expiry date (or from now if expired/no expiry).
 * Reactivates the code if it was inactive.
 *
 * @param codeId The ID of the code to renew.
 * @param renewalDays The number of days to add to the validity period. Must be positive.
 * @returns A promise resolving to { success: boolean, message: string, newExpiryDate?: string }.
 */
export async function renewAccessCodeAction(codeId: string, renewalDays: number): Promise<{ success: boolean; message: string; newExpiryDate?: string }> {
    if (!codeId) {
        return { success: false, message: 'Access code ID is required.' };
    }
    if (renewalDays <= 0) {
        return { success: false, message: 'Renewal period must be a positive number of days.' };
    }

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);

        if (codeIndex === -1) {
            return { success: false, message: 'Access code not found.' };
        }

        const codeToRenew = codes[codeIndex];
        const now = new Date();
        let baseDate: Date;

        // Determine the base date for adding renewal days
        if (codeToRenew.expiresAt) {
            try {
                const currentExpiry = parseISO(codeToRenew.expiresAt);
                // If current expiry is valid and in the future, renew from there. Otherwise, renew from now.
                if (isValidDate(currentExpiry) && !isNaN(currentExpiry.getTime()) && isFuture(currentExpiry)) {
                    baseDate = currentExpiry;
                } else {
                    baseDate = now; // Expired or invalid expiry date
                }
            } catch {
                baseDate = now; // Error parsing expiry date
                console.error(`Error parsing current expiry date '${codeToRenew.expiresAt}' for code ${codeId} during renewal. Renewing from now.`);
            }
        } else {
            baseDate = now; // No current expiry date
        }

        // Calculate new expiry date
        let newExpiryDateISO: string;
        try {
            const newExpiryDate = addDays(baseDate, renewalDays);
            newExpiryDateISO = formatISO(newExpiryDate);
        } catch (dateError) {
            console.error(`Error calculating new expiry date for code ${codeId}:`, dateError);
            return { success: false, message: 'Failed to calculate the new expiry date.' };
        }

        // Update the code
        codeToRenew.expiresAt = newExpiryDateISO;
        codeToRenew.isActive = true; // Ensure the code is active after renewal
        try {
             codeToRenew.lastAuthorizedAt = formatISO(now); // Update timestamp
        } catch (dateError) {
             console.error("Error formatting lastAuthorizedAt date during renewal:", dateError);
             codeToRenew.lastAuthorizedAt = null; // Fallback
        }


        const writeSuccess = await writeAccessCodes(codes);
        if (!writeSuccess) {
            return { success: false, message: 'Failed to save the renewed access code.' };
        }

        console.log(`Successfully renewed access code ${codeId}. New expiry: ${newExpiryDateISO}`);
        return {
            success: true,
            message: `Access code renewed successfully for ${renewalDays} days.`,
            newExpiryDate: newExpiryDateISO
        };

    } catch (error) {
        console.error(`Error renewing access code ${codeId}:`, error);
        let message = 'Failed to renew access code due to a server error.';
        if (error instanceof Error) {
            message = `Server error: ${error.message}`;
        }
        return { success: false, message: message };
    }
}


/**
 * Server action for Admins to remove a specific authorized IP from a code.
 * Also attempts to delete the IP via the ControlD API.
 *
 * @param codeId The ID of the code.
 * @param ipToRemove The specific IP address to remove.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function removeAuthorizedIpAction(codeId: string, ipToRemove: string): Promise<{ success: boolean; message: string }> {
    if (!codeId || !ipToRemove) {
        return { success: false, message: 'Access code ID and IP address are required.' };
    }

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);

        if (codeIndex === -1) {
            return { success: false, message: 'Access code not found.' };
        }

        const codeData = codes[codeIndex];
        const ipIndex = codeData.authorizedIps.indexOf(ipToRemove);

        if (ipIndex === -1) {
            return { success: false, message: `IP address ${ipToRemove} not found for this code.` };
        }

        // --- Delete IP from ControlD ---
        console.log(`Attempting to delete IP ${ipToRemove} from ControlD for code ${codeId}.`);
        const deleteResult = await deleteIpAction(ipToRemove);

        if (!deleteResult.success) {
            // Log warning, but proceed to remove locally as ControlD might be inconsistent or the IP might already be gone.
            console.warn(`Failed to delete IP ${ipToRemove} from ControlD (or it was already gone): ${deleteResult.message}. Removing locally.`);
            // Optionally return error if strict consistency is needed:
            // return { success: false, message: `Failed to delete IP from ControlD: ${deleteResult.message}` };
        } else {
            console.log(`Successfully deleted IP ${ipToRemove} from ControlD (or confirmed removal).`);
        }

        // --- Remove IP from local data ---
        codeData.authorizedIps.splice(ipIndex, 1);
        try {
             codeData.lastAuthorizedAt = formatISO(new Date()); // Update timestamp
        } catch (dateError) {
             console.error("Error formatting lastAuthorizedAt date during IP removal:", dateError);
             codeData.lastAuthorizedAt = null; // Fallback
        }


        const writeSuccess = await writeAccessCodes(codes);
        if (!writeSuccess) {
            console.error(`CRITICAL: Failed to write updated code data for ${codeId} after removing IP ${ipToRemove}.`);
            // Return success but with a warning
            return { success: true, message: `IP removed locally, but failed to update file. Please verify.` };
        }

        console.log(`Successfully removed authorized IP ${ipToRemove} from code ${codeId}.`);
        return { success: true, message: `IP address ${ipToRemove} removed successfully.` };

    } catch (error) {
        console.error(`Error removing authorized IP ${ipToRemove} for code ${codeId}:`, error);
        let message = 'Failed to remove authorized IP due to a server error.';
        if (error instanceof Error) {
            message = `Server error: ${error.message}`;
        }
        return { success: false, message: message };
    }
}


/**
 * Server action for Admins to completely delete an access code.
 * Removes the code from the JSON file and attempts to delete all associated IPs from ControlD.
 *
 * @param codeId The ID of the code to delete.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function deleteAccessCodeAction(codeId: string): Promise<{ success: boolean; message: string }> {
    if (!codeId) {
        return { success: false, message: 'Access code ID is required.' };
    }

    try {
        let codes = await readAccessCodes();
        const codeIndex = codes.findIndex(c => c.id === codeId);

        if (codeIndex === -1) {
            // If the code is already gone (e.g., deleted by cleanup), treat as success.
            console.log(`Attempted to delete code ${codeId}, but it was not found. Assuming already deleted.`);
            return { success: true, message: 'Access code not found (already deleted).' };
        }

        const codeToDelete = codes[codeIndex];
        const ipsToDelete = [...codeToDelete.authorizedIps]; // Clone the array

        // --- Attempt to delete associated IPs from ControlD ---
        let ipsDeletedCount = 0;
        let ipsFailedCount = 0;
        console.log(`Deleting code ${codeId}. Attempting to remove ${ipsToDelete.length} associated IPs from ControlD.`);

        for (const ip of ipsToDelete) {
            const deleteResult = await deleteIpAction(ip);
            if (deleteResult.success) {
                ipsDeletedCount++;
                console.log(`Successfully deleted IP ${ip} for code ${codeId} from ControlD.`);
            } else {
                ipsFailedCount++;
                console.warn(`Failed to delete IP ${ip} for code ${codeId} from ControlD: ${deleteResult.message}`);
            }
        }

        // --- Remove the code from the local data ---
        codes.splice(codeIndex, 1); // Remove the code from the array

        const writeSuccess = await writeAccessCodes(codes);
        if (!writeSuccess) {
            console.error(`CRITICAL: Failed to write updated code data after deleting code ${codeId}.`);
            // Return failure as the local record is inconsistent
             return { success: false, message: `Code removed from ControlD (partially/fully), but failed to update local file. Please check data file.` };
        }

        let message = `Access code ${codeId} deleted successfully.`;
        if (ipsToDelete.length > 0) {
             message += ` Removed ${ipsDeletedCount}/${ipsToDelete.length} associated IPs from ControlD.`;
             if (ipsFailedCount > 0) {
                 message += ` (${ipsFailedCount} failed)`;
             }
        }

        console.log(message);
        return { success: true, message: message };

    } catch (error) {
        console.error(`Error deleting access code ${codeId}:`, error);
        let message = 'Failed to delete access code due to a server error.';
        if (error instanceof Error) {
            message = `Server error: ${error.message}`;
        }
        return { success: false, message: message };
    }
}


/**
 * Server action (intended for internal use or scheduled task) to clean up expired codes.
 * Finds expired codes, attempts to delete their authorized IPs from ControlD, and then deletes the code itself.
 *
 * @param currentCodes The current array of access codes read from the file.
 * @returns A promise resolving to a CleanupResult object. The original array is NOT modified. A new array reflecting deletions should be read afterwards if needed.
 */
export async function cleanupExpiredCodesAction(currentCodes: AccessCodeData[]): Promise<CleanupResult> {
    const now = new Date();
    let codesDeletedCount = 0;
    let totalIpsAttempted = 0;
    let totalIpsDeleted = 0;
    let totalIpsFailed = 0;
    let anyWriteFailed = false;

    const codesToDeleteIds: string[] = [];

    console.log("Running cleanup for expired access codes...");

    // Identify expired codes
    for (const code of currentCodes) {
        // Only check codes with an expiry date
        if (code.expiresAt) {
            try {
                const expiresAtDate = parseISO(code.expiresAt);
                if (isValidDate(expiresAtDate) && !isNaN(expiresAtDate.getTime()) && isBefore(expiresAtDate, now)) {
                    console.log(`Code ${code.code} has expired (${code.expiresAt}). Marking for deletion.`);
                    codesToDeleteIds.push(code.id);
                }
            } catch (parseError) {
                 console.error(`Error parsing expiry date for code ${code.code}: ${code.expiresAt}`, parseError);
                 // Optionally delete codes with invalid expiry dates?
                 // codesToDeleteIds.push(code.id);
            }
        }
    }

    // Delete the identified codes
    if (codesToDeleteIds.length > 0) {
        console.log(`Found ${codesToDeleteIds.length} expired codes to delete.`);
        for (const codeId of codesToDeleteIds) {
            const deleteResult = await deleteAccessCodeAction(codeId);
            if (deleteResult.success) {
                 codesDeletedCount++;
                 // Extract IP counts from the delete message (this is brittle, relies on message format)
                 const ipMatch = deleteResult.message.match(/Removed (\d+)\/(\d+) associated IPs.*?(?: \((\d+) failed\))?/);
                 if (ipMatch) {
                     const deleted = parseInt(ipMatch[1], 10);
                     const attempted = parseInt(ipMatch[2], 10);
                     const failed = parseInt(ipMatch[3] || '0', 10);
                     totalIpsAttempted += attempted;
                     totalIpsDeleted += deleted;
                     totalIpsFailed += failed;
                 }
                 console.log(`Successfully deleted expired code ${codeId}.`);
            } else {
                 console.error(`Failed to delete expired code ${codeId}: ${deleteResult.message}`);
                 // If deleting the code failed, it implies writing to the file failed.
                 anyWriteFailed = true;
                 // We might not know how many IPs failed in this case, so don't update counts based on message.
            }
        }
         console.log(`Expired code cleanup attempt complete. Deleted ${codesDeletedCount} codes. Attempted to delete ${totalIpsAttempted} IPs: ${totalIpsDeleted} succeeded, ${totalIpsFailed} failed.`);
    } else {
         console.log("No expired codes found needing cleanup.");
    }

    let finalMessage = `Cleaned up ${codesDeletedCount} expired codes. Deleted ${totalIpsDeleted} IPs, ${totalIpsFailed} failed.`;
    if (anyWriteFailed) {
        finalMessage += " WARNING: One or more file write operations failed during cleanup. Data file might be inconsistent.";
         console.error("CRITICAL: Failed to write updated code data during expired code cleanup.");
    }

    return {
        success: !anyWriteFailed, // Overall success depends on file writes
        message: finalMessage,
        codesDeleted: codesDeletedCount,
        ipsDeleted: totalIpsDeleted,
        ipsFailedToDelete: totalIpsFailed,
    };
}



    