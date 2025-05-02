# ControlD Manager

This is a Next.js application built with Firebase Studio that allows users to authorize their IP address with the ControlD service.

## Features

- **IP Detection**: Attempts to automatically detect the user's IP address.
- **IP Authorization**: Users can input or confirm their IP and authorize it via the ControlD API through a secure server action.
- **Secure Backend Proxy**: All interactions with the ControlD API happen on the server-side, keeping your API key safe.
- **User-Friendly Interface**: Clean and responsive UI built with ShadCN UI and Tailwind CSS.

## Getting Started

1.  **Install Dependencies**:
    ```bash
    npm install
    # or
    yarn install
    # or
    pnpm install
    ```

2.  **Configure Environment Variables**:
    - Rename the `.env.local.example` file (if it exists) or create a new file named `.env.local` in the root of the project.
    - Add your ControlD Device ID and API Key to this file:
      ```env
      CONTROLD_DEVICE_ID="YOUR_CONTROLD_DEVICE_ID"
      CONTROLD_API_KEY="YOUR_CONTROLD_API_KEY"
      ```
    - **Important**: Replace the placeholder values with your actual credentials. Do not commit this file with real credentials to public version control.

3.  **Run the Development Server**:
    ```bash
    npm run dev
    # or
    yarn dev
    # or
    pnpm dev
    ```

4.  Open [http://localhost:9002](http://localhost:9002) (or your configured port) with your browser to see the result.

## How it Works

- The frontend (React/Next.js) renders the UI and collects the IP address.
- When the user clicks "Authorize IP", a Server Action (`src/app/actions.ts`) is invoked.
- The Server Action, running securely on the server, takes the IP address and uses the stored environment variables (Device ID and API Key) to make a POST request to the ControlD API (`https://api.controld.com/access`).
- The Server Action processes the response from the ControlD API and returns a success/failure status and message to the frontend.
- The frontend displays the result to the user, including the fixed DNS servers on success or an error message on failure.
