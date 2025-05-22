import { notFound } from 'next/navigation';
import AdminDashboardWrapper from '@/components/admin-dashboard-wrapper';

// This is a Server Component
export default function DynamicAdminPage({ params }: { params: { adminPath: string } }) {
  const expectedAdminPath = process.env.ADMIN_ROUTE_SECRET;

  if (!expectedAdminPath || expectedAdminPath === "generatethispart" || expectedAdminPath.length < 10) {
    console.error("CRITICAL: ADMIN_ROUTE_SECRET is not configured or is too weak. Admin page is inaccessible.");
    notFound();
  }

  // Check if the accessed path matches the secret path from environment variables
  if (params.adminPath !== expectedAdminPath) {
    console.warn(`Admin path mismatch: Accessed /${params.adminPath}, expected /${expectedAdminPath}`);
    notFound(); // If it doesn't match, return a 404 page
  }

  // If the path matches, render the client-side wrapper which handles login and dashboard display
  return <AdminDashboardWrapper />;
}

// Optional: Add metadata if needed
export const metadata = {
  title: 'Admin Dashboard',
  robots: 'noindex, nofollow', // Prevent search engines from indexing the admin page
};
