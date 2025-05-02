'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Loader2, UploadCloud, CreditCard } from 'lucide-react';
// TODO: Import Firebase storage and Firestore functions when implementing backend
// import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
// import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
// import { storage, db } from '@/lib/firebase';

// Define the form schema using Zod
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"];

const formSchema = z.object({
  receipt: z
    .custom<FileList>((val) => val instanceof FileList && val.length > 0, 'Please select a file.') // Check if FileList and not empty
    .refine((files) => files?.[0]?.size <= MAX_FILE_SIZE, `Max file size is 5MB.`)
    .refine(
      (files) => ACCEPTED_IMAGE_TYPES.includes(files?.[0]?.type),
      "Only .jpg, .jpeg, .png, .webp and .pdf files are accepted."
    ),
  transactionId: z.string().optional(),
  notes: z.string().optional(),
});

export default function PaymentPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
    const [fileName, setFileName] = useState<string | null>(null); // State to hold the selected file name
  const { toast } = useToast();

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login?redirect=/payment'); // Redirect to login if not authenticated
    }
  }, [user, authLoading, router]);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      // receipt: undefined, // default for file input
      transactionId: '',
      notes: '',
    },
  });

   // Watch the receipt field to update the file name display
   const receiptFile = form.watch('receipt');
   useEffect(() => {
     if (receiptFile && receiptFile.length > 0) {
       setFileName(receiptFile[0].name);
     } else {
       setFileName(null);
     }
   }, [receiptFile]);

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user) {
      toast({ title: 'Error', description: 'You must be logged in.', variant: 'destructive' });
      return;
    }

    setIsPending(true);
    const file = values.receipt[0];

    // --- BACKEND LOGIC (Placeholder) ---
    // In a real implementation:
    // 1. Upload file to Firebase Storage
    // 2. Get the download URL
    // 3. Create a document in Firestore 'paymentSubmissions' collection with:
    //    - userId: user.uid
    //    - userEmail: user.email
    //    - receiptUrl: downloadURL
    //    - transactionId: values.transactionId
    //    - notes: values.notes
    //    - submittedAt: serverTimestamp()
    //    - status: 'pending' // Initial status
    // 4. Handle potential errors during upload/Firestore write
    // 5. Show success/error toast

    console.log("Form submitted (UI only):", {
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        transactionId: values.transactionId,
        notes: values.notes,
        userId: user.uid,
        userEmail: user.email
    });

    // Simulate backend processing time
    await new Promise(resolve => setTimeout(resolve, 1500));

    toast({
      title: 'Submission Received (Simulated)',
      description: 'Your payment proof has been submitted for review.',
      variant: 'default',
    });
    form.reset(); // Reset form after successful submission
    setFileName(null); // Clear file name display
    setIsPending(false);
    // Optionally redirect or update UI
  }

  // Show loading or null if auth state is loading or user is not logged in yet
  if (authLoading || !user) {
    return null; // Or a loading indicator
  }

  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary">
      <Card className="w-full max-w-lg shadow-lg rounded-xl border border-border">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <CreditCard className="h-12 w-12 text-accent" />
          </div>
          <CardTitle className="text-2xl font-bold text-foreground">Submit Payment Proof</CardTitle>
          <CardDescription className="text-muted-foreground">Upload your payment receipt for manual verification.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="receipt"
                render={({ field: { onChange, value, ...rest } }) => (
                  <FormItem>
                    <FormLabel>Payment Receipt (PDF, JPG, PNG, WEBP)</FormLabel>
                    <FormControl>
                      <div className="relative">
                         <Input
                           type="file"
                           {...rest}
                           onChange={(event) => {
                             onChange(event.target.files);
                           }}
                           className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" // Hide default input, make label clickable
                           disabled={isPending}
                           accept={ACCEPTED_IMAGE_TYPES.join(',')}
                         />
                         <label
                           htmlFor={rest.name}
                           className={`flex items-center justify-center w-full h-32 px-4 transition bg-background border-2 border-dashed rounded-md appearance-none cursor-pointer border-input hover:border-accent focus:outline-none ${isPending ? 'cursor-not-allowed opacity-50' : ''}`}
                         >
                           {fileName ? (
                             <span className="font-medium text-foreground truncate">{fileName}</span>
                           ) : (
                             <span className="flex items-center space-x-2">
                               <UploadCloud className="w-6 h-6 text-muted-foreground" />
                               <span className="font-medium text-muted-foreground">
                                 Click or drag file to upload
                               </span>
                             </span>
                           )}
                         </label>
                       </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="transactionId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Transaction ID (Optional)</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g., PAYPAL-123XYZ"
                        {...field}
                        className="text-foreground placeholder:text-muted-foreground"
                        disabled={isPending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notes (Optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Any additional details..."
                        {...field}
                        className="text-foreground placeholder:text-muted-foreground resize-none"
                        rows={3}
                        disabled={isPending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <UploadCloud className="mr-2 h-4 w-4" />
                    Submit Proof
                  </>
                )}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </main>
  );
}
