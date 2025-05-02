'use client';

import { useState, useTransition, useEffect } from 'react';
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
import { useToast } from '@/hooks/use-toast';
import { authorizeIpAction } from '@/app/actions'; // Import the server action
import { Loader2, Wifi, CheckCircle, XCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

// Define the form schema using Zod
const formSchema = z.object({
  ipAddress: z.string().ip({ message: 'Invalid IP address format.' }),
});

type IpAuthorizationFormProps = {
  detectedIp: string | null;
};

export function IpAuthorizationForm({ detectedIp }: IpAuthorizationFormProps) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [dnsServers, setDnsServers] = useState<string[] | null>(null);
  const [authorizationError, setAuthorizationError] = useState<string | null>(null);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      ipAddress: detectedIp || '', // Pre-fill with detected IP or empty string
    },
  });

  // Update form value if detectedIp changes after initial mount
  useEffect(() => {
    if (detectedIp && form.getValues('ipAddress') !== detectedIp) {
      form.setValue('ipAddress', detectedIp);
    }
  }, [detectedIp, form]);


  async function onSubmit(values: z.infer<typeof formSchema>) {
    setDnsServers(null); // Clear previous results
    setAuthorizationError(null); // Clear previous errors

    startTransition(async () => {
      const result = await authorizeIpAction(values.ipAddress);

      if (result.success) {
        setDnsServers(['76.76.2.113', '76.76.10.113']);
        toast({
          title: 'Success!',
          description: result.message || 'IP address authorized successfully.',
          variant: 'default',
        });
      } else {
        setAuthorizationError(result.message || 'Failed to authorize IP address.');
        toast({
          title: 'Error',
          description: result.message || 'Failed to authorize IP address.',
          variant: 'destructive',
        });
      }
    });
  }

  return (
    <>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <FormField
            control={form.control}
            name="ipAddress"
            render={({ field }) => (
              <FormItem>
                <FormLabel>IP Address</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Enter your IP address"
                    {...field}
                    className="text-foreground placeholder:text-muted-foreground"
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
                Authorizing...
              </>
            ) : (
              <>
                <Wifi className="mr-2 h-4 w-4" />
                Authorize IP
              </>
            )}
          </Button>
        </form>
      </Form>

      {authorizationError && (
         <Alert variant="destructive" className="mt-6">
           <XCircle className="h-4 w-4" />
           <AlertTitle>Authorization Failed</AlertTitle>
           <AlertDescription>
             {authorizationError}
           </AlertDescription>
         </Alert>
      )}

      {dnsServers && (
        <Alert variant="default" className="mt-6 border-accent text-foreground">
          <CheckCircle className="h-4 w-4 text-accent" />
          <AlertTitle className="text-accent font-semibold">Authorization Successful!</AlertTitle>
          <AlertDescription className="mt-2 space-y-1">
            <p>Your IP has been authorized. Use the following DNS servers:</p>
            <ul className="list-disc list-inside pl-2 font-mono text-sm">
              {dnsServers.map((server) => (
                <li key={server}>{server}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
