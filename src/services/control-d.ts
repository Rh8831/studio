/**
 * Represents the response structure expected from the IP authorization process.
 * This interface is used by both the server action and the client component.
 */
export interface ControlDResponse {
  /**
   * Indicates whether the IP authorization was successful.
   */
  success: boolean;
  /**
   * An optional message providing additional information about the response,
   * such as success confirmation or error details.
   */
  message?: string;
}

// The actual API call logic has been moved to the server action (`src/app/actions.ts`)
// to ensure the API key and device ID are not exposed to the client-side.
// This file now only contains the shared type definition.
