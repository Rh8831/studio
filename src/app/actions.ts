'use server';

import { ControlDResponse } from '@/services/control-d'; // Keep existing interface

/**
 * Server action to authorize an IP address via the ControlD API.
 * This function runs ONLY on the server.
 *
 * @param ipAddress The IP address to authorize.
 * @returns A promise that resolves to a ControlDResponse object indicating the success of the authorization.
 */
export async function authorizeIpAction(ipAddress: string): Promise<ControlDResponse> {
  console.log(`Attempting to authorize IP: ${ipAddress} on the server.`);

  const url = "https://api.controld.com/access";
  const deviceId = process.env.CONTROLD_DEVICE_ID; // Use environment variable
  const apiKey = process.env.CONTROLD_API_KEY; // Use environment variable

  if (!deviceId || !apiKey) {
    console.error('Error: ControlD Device ID or API Key not configured in environment variables.');
    return {
      success: false,
      message: 'Server configuration error. Please contact support.',
    };
  }

  // Use URLSearchParams for proper form encoding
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
      body: payload.toString(), // Send payload as string
      cache: 'no-store', // Ensure fresh request every time
    });

    const responseData = await response.json();
    console.log("ControlD API Response:", responseData);


    if (!response.ok) {
       // Try to parse more specific error messages if available
      let errorMessage = `API request failed with status ${response.status}.`;
      if (responseData && responseData.error && responseData.error.message) {
          errorMessage = responseData.error.message;
      } else if (responseData && responseData.message) {
          // Sometimes the error might be in a top-level message field
          errorMessage = responseData.message;
      }
      console.error("ControlD API Error:", errorMessage);
      return {
        success: false,
        message: `Error from ControlD: ${errorMessage}`,
      };
    }

    // Check the success field in the response data
    if (responseData.success === true) {
      return {
        success: true,
        message: responseData.message || 'IP address authorized successfully.',
      };
    } else {
        // Handle cases where response is ok (2xx) but operation wasn't successful according to payload
        const failureMessage = responseData.message || 'ControlD reported an unsuccessful operation.';
        console.warn("ControlD Operation Unsuccessful:", failureMessage);
        return {
            success: false,
            message: failureMessage,
        };
    }

  } catch (error) {
    console.error('Error authorizing IP via ControlD API:', error);
    // Provide a generic error message to the client for security
    return {
      success: false,
      message: 'An unexpected error occurred while contacting the authorization service.',
    };
  }
}
