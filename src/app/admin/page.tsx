'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ShieldAlert, CheckCircle, ExternalLink, Download } from 'lucide-react';
// TODO: Import Firestore functions when implementing backend
// import { collection, query, where, getDocs, doc, updateDoc, orderBy } from 'firebase/firestore';
// import { db } from '@/lib/firebase';
import { formatDistanceToNow } from 'date-fns'; // For relative time

// Mock data structure - replace with actual Firestore data
interface PaymentSubmission {
  id: string;
  userId: string;
  userEmail: string;
  receiptUrl: string;
  transactionId?: string;
  notes?: string;
  submittedAt: Date; // Use Date objects for easier formatting
  status: 'pending' | 'approved' | 'rejected';
}

// Mock data - replace with fetched data
const mockSubmissions: PaymentSubmission[] = [
    { id: 'sub1', userId: 'userA', userEmail: 'userA@example.com', receiptUrl: '#', submittedAt: new Date(Date.now() - 1000 * 60 * 60 * 2), status: 'pending', transactionId: 'PAYPAL-123' },
    { id: 'sub2', userId: 'userB', userEmail: 'userB@example.com', receiptUrl: '#', submittedAt: new Date(Date.now() - 1000 * 60 * 60 * 24), status: 'approved', notes: 'Annual plan' },
    { id: 'sub3', userId: 'userC', userEmail: 'userC@example.com', receiptUrl: '#', submittedAt: new Date(Date.now() - 1000 * 60 * 30), status: 'pending' },
    { id: 'sub4', userId: 'userD', userEmail: 'userD@example.com', receiptUrl: '#', submittedAt: new Date(Date.now() - 1000 * 60 * 60 * 48), status: 'rejected', notes: 'Invalid receipt' },
];


export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false); // State to track admin status
  const [loadingAdminCheck, setLoadingAdminCheck] = useState(true);
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>(mockSubmissions); // Use mock data initially
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login?redirect=/admin'); // Redirect if not logged in
      return;
    }

    if (user) {
      // --- BACKEND LOGIC (Placeholder) ---
      // In a real implementation:
      // 1. Query Firestore 'users' collection for the current user's document (doc(db, 'users', user.uid))
      // 2. Check the 'isAdmin' field.
      // 3. If isAdmin is false or document doesn't exist, redirect to dashboard or show unauthorized message.
      // 4. If isAdmin is true, set isAdmin state to true and fetch payment submissions.

      // Simulate checking admin status and fetching data
      const checkAdminStatus = async () => {
         // const userDoc = await getDoc(doc(db, 'users', user.uid));
         // const isAdminUser = userDoc.exists() && userDoc.data()?.isAdmin === true;
         const isAdminUser = true; // Assume admin for UI demo
         setIsAdmin(isAdminUser);

        if (isAdminUser) {
            // Fetch actual submissions
            // const q = query(collection(db, 'paymentSubmissions'), orderBy('submittedAt', 'desc'));
            // const querySnapshot = await getDocs(q);
            // const fetchedSubmissions = querySnapshot.docs.map(doc => ({
            //     id: doc.id,
            //     ...doc.data(),
            //     // Convert Firestore Timestamp to JS Date
            //     submittedAt: doc.data().submittedAt.toDate(),
            // })) as PaymentSubmission[];
            // setSubmissions(fetchedSubmissions);
            setSubmissions(mockSubmissions); // Keep using mock data for now
        } else {
            // Redirect non-admins
             router.push('/dashboard');
        }

        setLoadingAdminCheck(false);
      };

      checkAdminStatus();
    }
  }, [user, authLoading, router]);

    const handleApprove = async (submissionId: string, userId: string) => {
        setProcessingId(submissionId);
        console.log(`Approving submission ${submissionId} for user ${userId} (Simulated)`);
        // --- BACKEND LOGIC (Placeholder) ---
        // 1. Update Firestore 'paymentSubmissions' doc status to 'approved'.
        // 2. Update Firestore 'users' doc for userId, set 'isActivated' to true (or extend subscription).
        // 3. Handle errors.
        await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate async operation
        setSubmissions(subs => subs.map(s => s.id === submissionId ? { ...s, status: 'approved' } : s));
        setProcessingId(null);
    };

    const handleReject = async (submissionId: string) => {
        setProcessingId(submissionId);
        console.log(`Rejecting submission ${submissionId} (Simulated)`);
        // --- BACKEND LOGIC (Placeholder) ---
        // 1. Update Firestore 'paymentSubmissions' doc status to 'rejected'.
        // 2. Optionally add a rejection reason.
        // 3. Handle errors.
        await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate async operation
        setSubmissions(subs => subs.map(s => s.id === submissionId ? { ...s, status: 'rejected' } : s));
        setProcessingId(null);
    };


  // Show loading or null while checking auth/admin status
  if (authLoading || loadingAdminCheck) {
    return null; // Or a loading indicator specifically for admin check
  }

  if (!isAdmin) {
    // This case should ideally be handled by the redirect, but as a fallback:
    return (
        <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4">
             <Card className="w-full max-w-md text-center">
                 <CardHeader>
                     <ShieldAlert className="h-12 w-12 mx-auto text-destructive" />
                     <CardTitle>Access Denied</CardTitle>
                 </CardHeader>
                 <CardContent>
                     <p>You do not have permission to view this page.</p>
                     <Button asChild className="mt-4">
                         <a href="/dashboard">Go to Dashboard</a>
                     </Button>
                 </CardContent>
             </Card>
         </main>
    );
  }

  // Render Admin dashboard content
  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-start p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary">
       <h1 className="text-3xl font-bold text-foreground mb-6">Admin Dashboard</h1>

       <Card className="w-full shadow-lg rounded-xl border border-border">
         <CardHeader>
           <CardTitle>Payment Submissions</CardTitle>
           <CardDescription>Review and manage user payment receipts.</CardDescription>
         </CardHeader>
         <CardContent>
            {submissions.length === 0 ? (
                 <p className="text-center text-muted-foreground py-8">No pending submissions.</p>
            ) : (
             <Table>
               <TableHeader>
                 <TableRow>
                   <TableHead>User</TableHead>
                   <TableHead>Submitted</TableHead>
                   <TableHead>Transaction ID</TableHead>
                   <TableHead>Notes</TableHead>
                   <TableHead>Receipt</TableHead>
                   <TableHead>Status</TableHead>
                   <TableHead className="text-right">Actions</TableHead>
                 </TableRow>
               </TableHeader>
               <TableBody>
                 {submissions.map((sub) => (
                   <TableRow key={sub.id} className={processingId === sub.id ? 'opacity-50' : ''}>
                     <TableCell className="font-medium">{sub.userEmail}</TableCell>
                     <TableCell title={sub.submittedAt.toLocaleString()}>
                         {formatDistanceToNow(sub.submittedAt, { addSuffix: true })}
                     </TableCell>
                     <TableCell>{sub.transactionId || '-'}</TableCell>
                      <TableCell className="max-w-[150px] truncate" title={sub.notes}>{sub.notes || '-'}</TableCell>
                     <TableCell>
                       <Button variant="outline" size="sm" asChild>
                         {/* In real app, link to actual receiptUrl */}
                         <a href={sub.receiptUrl} target="_blank" rel="noopener noreferrer" title="View Receipt">
                             <Download className="h-4 w-4" />
                            {/* <ExternalLink className="h-4 w-4" /> */}
                         </a>
                       </Button>
                     </TableCell>
                     <TableCell>
                       <Badge variant={sub.status === 'approved' ? 'default' : sub.status === 'rejected' ? 'destructive' : 'secondary'}>
                         {sub.status}
                       </Badge>
                     </TableCell>
                     <TableCell className="text-right space-x-2">
                       {sub.status === 'pending' && (
                         <>
                           <Button
                             variant="ghost"
                             size="sm"
                             onClick={() => handleApprove(sub.id, sub.userId)}
                             disabled={processingId === sub.id}
                             className="text-green-600 hover:text-green-700 hover:bg-green-100"
                             >
                             Approve
                           </Button>
                           <Button
                             variant="ghost"
                             size="sm"
                             onClick={() => handleReject(sub.id)}
                             disabled={processingId === sub.id}
                             className="text-red-600 hover:text-red-700 hover:bg-red-100"
                           >
                             Reject
                           </Button>
                         </>
                       )}
                        {sub.status !== 'pending' && (
                            <span className="text-xs text-muted-foreground italic">Processed</span>
                        )}
                     </TableCell>
                   </TableRow>
                 ))}
               </TableBody>
             </Table>
             )}
         </CardContent>
       </Card>
     </main>
  );
}
