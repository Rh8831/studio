/**
 * Represents the response structure expected from the IP authorization process.
 * This interface is used by both the server action and the client component.
 */
export interface AuthorizationResult {
  /**
   * Indicates whether the IP authorization was successful.
   */
  success: boolean;
  /**
   * A message providing additional information about the response,
   * such as success confirmation or error details.
   */
  message: string;
   /**
    * Optional array of DNS server addresses, typically provided on success.
    */
   dnsServers?: string[];
}

// The actual API call logic is handled within server actions (`src/app/actions.ts`)
// to ensure API keys and device IDs are not exposed to the client-side.
// This file now only contains the shared type definition.
