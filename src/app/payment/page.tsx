'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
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
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage, db } from '@/lib/firebase'; // Import Firebase storage and Firestore
import { submitPaymentProofAction } from '@/app/actions'; // Import the server action
import { Progress } from "@/components/ui/progress"; // Import Progress component

// Define the form schema using Zod
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_FILE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"];

const formSchema = z.object({
  receipt: z
    .custom<FileList>((val) => val instanceof FileList && val.length > 0, 'Please select a file.')
    .refine((files) => files?.[0]?.size <= MAX_FILE_SIZE, `Max file size is 5MB.`)
    .refine(
      (files) => ACCEPTED_FILE_TYPES.includes(files?.[0]?.type),
      "Only .jpg, .jpeg, .png, .webp and .pdf files are accepted."
    ),
  transactionId: z.string().optional(),
  notes: z.string().optional(),
});

export default function PaymentPage() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const { toast } = useToast();
  const [firebaseAvailable, setFirebaseAvailable] = useState(false);

   useEffect(() => {
     // Check if Firebase services are available on mount
     if (storage && db) {
       setFirebaseAvailable(true);
     } else {
        toast({
            title: 'Service Unavailable',
            description: 'Firebase services are not configured. Payment submission is disabled.',
            variant: 'destructive',
            duration: 10000,
        });
     }
   }, [toast]);


  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      transactionId: '',
      notes: '',
    },
  });

   const receiptFile = form.watch('receipt');
   useEffect(() => {
     if (receiptFile && receiptFile.length > 0) {
       setFileName(receiptFile[0].name);
     } else {
       setFileName(null);
     }
   }, [receiptFile]);

  async function onSubmit(values: z.infer<typeof formSchema>) {
     if (!firebaseAvailable) {
        toast({ title: 'Error', description: 'Firebase services not available. Cannot submit.', variant: 'destructive' });
        return;
     }
     // Redundant check, but safe
     if (!storage || !db) {
        toast({ title: 'Error', description: 'Storage or database service not available.', variant: 'destructive' });
        return;
     }

    setIsPending(true);
    setUploadProgress(0); // Start progress tracking
    const file = values.receipt[0];

    // --- Upload file to Firebase Storage ---
    // Use a unique path including a timestamp or user ID if available
    const storageRef = ref(storage, `payment_receipts/${Date.now()}_${file.name}`);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on('state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(progress);
        console.log('Upload is ' + progress + '% done');
      },
      (error) => {
        console.error("Upload failed:", error);
        toast({
          title: 'Upload Failed',
          description: `Could not upload receipt: ${error.message}`,
          variant: 'destructive',
        });
        setIsPending(false);
        setUploadProgress(null);
      },
      async () => {
        // Upload completed successfully, now get the download URL
        try {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          console.log('File available at', downloadURL);

          // --- Call server action to save submission ---
           const submissionData = {
             receiptUrl: downloadURL,
             transactionId: values.transactionId,
             notes: values.notes,
           };
           const result = await submitPaymentProofAction(submissionData);

           if (result.success) {
             toast({
               title: 'Submission Received',
               description: 'Your payment proof has been submitted for review. You will receive your code once approved.',
               variant: 'default',
               duration: 10000, // Longer duration
             });
             form.reset();
             setFileName(null);
              // Optionally redirect or show further instructions
             // router.push('/'); // Example: redirect home
           } else {
             toast({
               title: 'Submission Failed',
               description: result.message || 'Could not save submission details.',
               variant: 'destructive',
             });
           }

        } catch (error: any) {
           console.error("Error getting download URL or submitting proof:", error);
           toast({
             title: 'Error',
             description: 'An error occurred after upload. Please contact support.',
             variant: 'destructive',
           });
        } finally {
           setIsPending(false);
           setUploadProgress(null);
        }
      }
    );
  }


  return (
    <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center p-4 sm:p-8 lg:p-12 bg-gradient-to-br from-background to-secondary/50">
      <Card className="w-full max-w-lg shadow-lg rounded-xl border border-border">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <CreditCard className="h-12 w-12 text-accent" />
          </div>
          <CardTitle className="text-2xl font-bold text-foreground">Submit Payment Proof</CardTitle>
          <CardDescription className="text-muted-foreground">
            Upload your payment receipt (PDF or Image) for manual verification.
            You will receive an access code once approved.
          </CardDescription>
           {!firebaseAvailable && (
                <p className="text-sm text-destructive font-medium mt-2">Firebase not configured. Upload is disabled.</p>
            )}
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="receipt"
                render={({ field: { onChange, value, ...rest } }) => (
                  <FormItem>
                    <FormLabel>Payment Receipt</FormLabel>
                    <FormControl>
                      <div className="relative">
                         <Input
                           type="file"
                           {...rest}
                           id="receipt-upload" // Ensure id for label association
                           onChange={(event) => {
                             onChange(event.target.files);
                           }}
                           className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                           disabled={isPending || !firebaseAvailable}
                           accept={ACCEPTED_FILE_TYPES.join(',')}
                         />
                         <label
                           htmlFor="receipt-upload" // Match the input id
                           className={`flex items-center justify-center w-full h-32 px-4 transition bg-background border-2 border-dashed rounded-md appearance-none border-input hover:border-accent focus:outline-none ${isPending || !firebaseAvailable ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                         >
                           {fileName ? (
                             <span className="font-medium text-foreground truncate">{fileName}</span>
                           ) : (
                             <span className="flex items-center space-x-2">
                               <UploadCloud className="w-6 h-6 text-muted-foreground" />
                               <span className="font-medium text-muted-foreground">
                                 Click or drag file (PDF, JPG, PNG, WEBP)
                               </span>
                             </span>
                           )}
                         </label>
                       </div>
                    </FormControl>
                     {uploadProgress !== null && (
                       <Progress value={uploadProgress} className="w-full mt-2 h-2" />
                     )}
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
                        placeholder="e.g., PAYPAL-123XYZ, Order #, etc."
                        {...field}
                        className="text-foreground placeholder:text-muted-foreground"
                        disabled={isPending || !firebaseAvailable}
                      />
                    </FormControl>
                     <FormDescription>Helps us match your payment faster.</FormDescription>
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
                        placeholder="e.g., Your email address for code delivery, specific plan purchased..."
                        {...field}
                        className="text-foreground placeholder:text-muted-foreground resize-none"
                        rows={3}
                        disabled={isPending || !firebaseAvailable}
                      />
                    </FormControl>
                    <FormDescription>Include your email if you want the code sent there.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isPending || uploadProgress !== null || !firebaseAvailable}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {uploadProgress !== null ? `Uploading... ${Math.round(uploadProgress)}%` : 'Processing...'}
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
