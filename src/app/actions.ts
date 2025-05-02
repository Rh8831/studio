'use server';

import { db } from '@/lib/firebase';
import { doc, getDoc, updateDoc, setDoc, collection, addDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { addMonths, isBefore } from 'date-fns';

// Updated interface to include DNS servers or error details
export interface AuthorizationResult {
  success: boolean;
  message: string;
  dnsServers?: string[]; // Only present on success
}

// --- Helper Functions ---

/**
 * Generates a unique access code.
 */
function generateAccessCode(): string {
  // Generate a UUID and take the first 8 characters for a shorter code
  // Add a prefix for easier identification if needed
  return `CD-${uuidv4().substring(0, 8).toUpperCase()}`;
}

/**
 * Calculates the expiry date based on the validity period in months.
 * @param months - Number of months the code should be valid for.
 */
function calculateExpiryDate(months: number): Timestamp {
    const expiryDate = addMonths(new Date(), months);
    return Timestamp.fromDate(expiryDate);
}


// --- Existing Action (Modified Return Type) ---

/**
 * Server action to authorize an IP address via the ControlD API.
 * This function runs ONLY on the server.
 * It assumes authorizing a new IP implicitly replaces the old one for the device.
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

    // Check specifically for ControlD's success indicator
    if (responseData.success === true) {
      return {
        success: true,
        message: responseData.message || 'IP address authorized successfully.',
        dnsServers: ['76.76.2.113', '76.76.10.113'], // Assuming these are the fixed DNS servers for the service
      };
    } else {
        // Even if response.ok is true, ControlD might report failure in its payload
        const failureMessage = responseData.message || 'ControlD reported an unsuccessful operation.';
        console.warn("ControlD Operation Unsuccessful:", failureMessage);
        return {
            success: false,
            message: failureMessage,
        };
    }

  } catch (error) {
    console.error('Error authorizing IP via ControlD API:', error);
    // Handle potential network errors or JSON parsing errors
    let message = 'An unexpected error occurred while contacting the authorization service.';
    if (error instanceof Error) {
        message = error.message; // Provide more specific error if possible
    }
    return {
      success: false,
      message: message,
    };
  }
}


// --- New Action for Code-Based Authorization ---

/**
 * Server action to authorize an IP address using a provided access code.
 * Checks code validity and expiry, then calls the ControlD API.
 * Updates the authorized IP in the Firestore document associated with the code.
 *
 * @param accessCode The access code provided by the user.
 * @param ipAddress The IP address to authorize.
 * @returns A promise resolving to an AuthorizationResult.
 */
export async function authorizeIpWithCodeAction(accessCode: string, ipAddress: string): Promise<AuthorizationResult> {
   // Check if Firestore is available
   if (!db) {
     console.error("authorizeIpWithCodeAction: Firestore database is not initialized.");
     return { success: false, message: 'Database service is unavailable. Please try again later or contact support.' };
   }
   if (!accessCode || !ipAddress) {
        return { success: false, message: 'Access code and IP address are required.' };
   }

   console.log(`Attempting to authorize IP: ${ipAddress} using code: ${accessCode}`);

   try {
     const codeDocRef = doc(db, 'accessCodes', accessCode);
     const codeDocSnap = await getDoc(codeDocRef);

     if (!codeDocSnap.exists()) {
       return { success: false, message: 'Invalid access code.' };
     }

     const codeData = codeDocSnap.data();

     // Check if code is active
     if (!codeData.isActive) {
       return { success: false, message: 'Access code is not active.' };
     }

     // Check expiry date
     const now = Timestamp.now();
     if (codeData.expiresAt && isBefore(codeData.expiresAt.toDate(), now.toDate())) {
        // Optionally deactivate the code here
        // await updateDoc(codeDocRef, { isActive: false });
        return { success: false, message: 'Access code has expired.' };
     }

     // --- Call ControlD API ---
     const controlDResult = await authorizeIpAction(ipAddress); // Reuse the existing API call logic

     if (!controlDResult.success) {
        // Don't update Firestore if ControlD fails
       return { success: false, message: `ControlD authorization failed: ${controlDResult.message}` };
     }

     // --- Update Firestore with the newly authorized IP ---
     await updateDoc(codeDocRef, {
       authorizedIp: ipAddress,
       lastAuthorizedAt: serverTimestamp(),
       // Optionally increment an authorization count?
     });

     console.log(`Successfully authorized IP ${ipAddress} for code ${accessCode}`);

     // Return success with DNS servers from the ControlD result
     return {
       success: true,
       message: controlDResult.message || 'IP authorized successfully using access code.',
       dnsServers: controlDResult.dnsServers,
     };

   } catch (error) {
     console.error('Error authorizing IP with code:', error);
     // Handle potential Firestore errors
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
 * Server action for Admins to generate a new access code.
 * Stores the code, validity period, and initial state in Firestore.
 * IMPORTANT: Add proper admin authorization check before calling this.
 *
 * @param validityMonths - How many months the code should be valid for.
 * @param notes - Optional admin notes about the code/user.
 * @returns A promise resolving to { success: boolean, message: string, accessCode?: string }.
 */
export async function generateAccessCodeAction(validityMonths: number, notes?: string): Promise<{ success: boolean; message: string; accessCode?: string }> {
   // Check if Firestore is available
   if (!db) {
     console.error("generateAccessCodeAction: Firestore database is not initialized.");
     return { success: false, message: 'Database service is unavailable.' };
   }
    // --- TODO: Implement Admin Check ---
    // This check should happen *before* any database operations.
    // const isAdmin = await checkAdminStatus(); // Replace with your actual admin check logic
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

   try {
     const codeDocRef = doc(db, 'accessCodes', newCode);

     // Check if the generated code already exists (highly unlikely, but good practice)
     const existingDoc = await getDoc(codeDocRef);
     if (existingDoc.exists()) {
        // Handle collision - maybe retry generation or return an error
        console.error(`Access code collision detected: ${newCode}`);
        return { success: false, message: 'Code generation collision. Please try again.' };
     }

     await setDoc(codeDocRef, {
       code: newCode, // Store the code itself in the document too
       createdAt: serverTimestamp(),
       expiresAt: expiresAt,
       isActive: false, // Start as inactive, admin activates after payment confirmation
       validityMonths: validityMonths,
       authorizedIp: null, // No IP authorized initially
       lastAuthorizedAt: null,
       paymentSubmissionId: null, // Link to payment submission later
       notes: notes || '',
     });

     console.log(`Generated new access code: ${newCode}, valid for ${validityMonths} months.`);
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
 * Server action for Admins to activate an access code.
 * Typically called after verifying a payment submission.
 * Optionally links the code to the payment submission ID.
 * IMPORTANT: Add proper admin authorization check before calling this.
 *
 * @param accessCode The code to activate.
 * @param paymentSubmissionId Optional ID of the payment submission to link.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function activateAccessCodeAction(accessCode: string, paymentSubmissionId?: string): Promise<{ success: boolean; message: string }> {
     // Check if Firestore is available
     if (!db) {
         console.error("activateAccessCodeAction: Firestore database is not initialized.");
         return { success: false, message: 'Database service is unavailable.' };
     }
    // --- TODO: Implement Admin Check ---
    // const isAdmin = await checkAdminStatus();
    // if (!isAdmin) {
    //   console.warn(`Unauthorized attempt to activate code: ${accessCode}`);
    //   return { success: false, message: 'Unauthorized: Admin privileges required.' };
    // }
    // --- End Admin Check ---

   if (!accessCode) {
       return { success: false, message: 'Access code is required.' };
   }

   try {
     const codeDocRef = doc(db, 'accessCodes', accessCode);
     const codeDocSnap = await getDoc(codeDocRef);

     if (!codeDocSnap.exists()) {
       return { success: false, message: 'Access code not found.' };
     }

     const updateData: { isActive: boolean; paymentSubmissionId?: string } = { isActive: true };
     if (paymentSubmissionId) {
         updateData.paymentSubmissionId = paymentSubmissionId;
     }

     await updateDoc(codeDocRef, updateData);

     console.log(`Activated access code: ${accessCode}${paymentSubmissionId ? ` and linked to payment ${paymentSubmissionId}` : ''}`);
     return { success: true, message: `Access code ${accessCode} activated successfully.` };

   } catch (error) {
     console.error(`Error activating access code ${accessCode}:`, error);
     let message = 'Failed to activate access code due to a server error.';
     if (error instanceof Error) {
         message = `Server error: ${error.message}`;
     }
     return { success: false, message: message };
   }
}

/**
 * Server action for Admins to associate a payment submission with an access code.
 * IMPORTANT: Add proper admin authorization check before calling this.
 *
 * @param accessCode The access code.
 * @param paymentSubmissionId The ID of the payment submission.
 * @returns A promise resolving to { success: boolean, message: string }.
 */
export async function linkPaymentToCodeAction(accessCode: string, paymentSubmissionId: string): Promise<{ success: boolean; message: string }> {
    // Check if Firestore is available
    if (!db) {
        console.error("linkPaymentToCodeAction: Firestore database is not initialized.");
        return { success: false, message: 'Database service is unavailable.' };
    }
    // --- TODO: Implement Admin Check ---
    // const isAdmin = await checkAdminStatus();
    // if (!isAdmin) {
    //   console.warn(`Unauthorized attempt to link payment ${paymentSubmissionId} to code ${accessCode}`);
    //   return { success: false, message: 'Unauthorized: Admin privileges required.' };
    // }
    // --- End Admin Check ---

   if (!accessCode || !paymentSubmissionId) {
       return { success: false, message: 'Access code and payment submission ID are required.' };
   }

   try {
     const codeDocRef = doc(db, 'accessCodes', accessCode);
     const codeDocSnap = await getDoc(codeDocRef);

     if (!codeDocSnap.exists()) {
       return { success: false, message: 'Access code not found.' };
     }

     // Potentially check if payment submission exists too before linking

     await updateDoc(codeDocRef, {
       paymentSubmissionId: paymentSubmissionId,
     });

     console.log(`Linked payment ${paymentSubmissionId} to code ${accessCode}`);
     return { success: true, message: `Payment linked to access code ${accessCode} successfully.` };

   } catch (error) {
     console.error(`Error linking payment ${paymentSubmissionId} to code ${accessCode}:`, error);
     let message = 'Failed to link payment due to a server error.';
      if (error instanceof Error) {
          message = `Server error: ${error.message}`;
      }
     return { success: false, message: message };
   }
}


// --- Payment Submission Action (Modified to not require auth) ---
/**
 * Server action to handle payment proof submission.
 * Saves the submission details (including receipt URL) to Firestore.
 * Does NOT require user authentication.
 *
 * @param formData Includes receiptUrl, transactionId (optional), notes (optional).
 * @returns A promise resolving to { success: boolean, message: string, submissionId?: string }.
 */
export async function submitPaymentProofAction(formData: {
  receiptUrl: string;
  transactionId?: string;
  notes?: string;
}): Promise<{ success: boolean; message: string; submissionId?: string }> {
  // Check if Firestore is available
  if (!db) {
     console.error("submitPaymentProofAction: Firestore database is not initialized.");
    return { success: false, message: 'Database service is unavailable. Please try again later or contact support.' };
  }
  if (!formData.receiptUrl) {
    return { success: false, message: 'Receipt URL is required.' };
  }

  console.log("Submitting payment proof:", formData);

  try {
    const docRef = await addDoc(collection(db, 'paymentSubmissions'), {
      receiptUrl: formData.receiptUrl,
      transactionId: formData.transactionId || null,
      notes: formData.notes || '',
      submittedAt: serverTimestamp(),
      status: 'pending', // Initial status
      // No userId or userEmail needed anymore
    });

    console.log(`Payment submission successful with ID: ${docRef.id}`);
    return {
      success: true,
      message: 'Payment proof submitted successfully for review.',
      submissionId: docRef.id,
    };
  } catch (error) {
    console.error('Error submitting payment proof:', error);
    let message = 'Failed to submit payment proof due to a server error.';
    if (error instanceof Error) {
        message = `Server error: ${error.message}`;
    }
    return {
      success: false,
      message: message,
    };
  }
}
