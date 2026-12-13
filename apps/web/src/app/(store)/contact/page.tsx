'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Headphones, Mail, Phone, Send } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export default function ContactSupportPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    guestName: '',
    guestEmail: '',
    guestMobile: '',
    category: 'GENERAL_ENQUIRY',
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const { data: myTickets } = useQuery({
    queryKey: ['my-support-tickets'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          ticketNumber: string;
          subject: string;
          category: string;
          status: string;
          messages: Array<{ id: string; senderType: string; message: string; createdAt: string }>;
        }>
      >('/support/tickets/me'),
    enabled: Boolean(user),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ticketNumber: string }>('/support/tickets', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      toast.success(`Support ticket ${res.ticketNumber} created!`);
      setForm({
        guestName: '',
        guestEmail: '',
        guestMobile: '',
        category: 'GENERAL_ENQUIRY',
        subject: '',
        message: '',
      });
      if (user) {
        queryClient.invalidateQueries({ queryKey: ['my-support-tickets'] });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to submit enquiry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Contact Us & Customer Support</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Reach Quick Solution Hub LLP for order complaints, return enquiries, or product help.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-6 text-sm">
              <div className="flex items-start gap-3">
                <Headphones className="h-5 w-5 text-sky-600" />
                <div>
                  <p className="font-semibold">Quick Solution Hub LLP</p>
                  <p className="text-muted-foreground">Mon–Sat, 9:30 AM – 7:00 PM IST</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-5 w-5 text-sky-600" />
                <span>support@quicksolutionhub.in</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-5 w-5 text-sky-600" />
                <span>+91 80 4123 9900</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Submit an Enquiry or Support Ticket</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {!user && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    placeholder="Your Name"
                    value={form.guestName}
                    onChange={(e) => setForm({ ...form, guestName: e.target.value })}
                    required
                  />
                  <Input
                    type="email"
                    placeholder="Email Address"
                    value={form.guestEmail}
                    onChange={(e) => setForm({ ...form, guestEmail: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="Mobile Number"
                    value={form.guestMobile}
                    onChange={(e) => setForm({ ...form, guestMobile: e.target.value })}
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="h-10 rounded-lg border border-input bg-card px-3 text-sm"
                >
                  <option value="GENERAL_ENQUIRY">General Enquiry</option>
                  <option value="ORDER_COMPLAINT">Order-Related Complaint</option>
                  <option value="RETURN_REFUND">Return & Refund Enquiry</option>
                  <option value="PAYMENT_ISSUE">Payment Issue</option>
                  <option value="PRODUCT_QUERY">Product Query</option>
                </select>
                <Input
                  placeholder="Subject"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  required
                />
              </div>

              <textarea
                rows={4}
                placeholder="Describe how we can assist you (include Order ID if applicable)..."
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                required
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm"
              />

              <Button type="submit" variant="accent" isLoading={submitting}>
                <Send className="h-4 w-4" />
                Submit Ticket
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {user && myTickets && myTickets.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold">My Support Tickets</h2>
          {myTickets.map((t) => (
            <Card key={t.id}>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-muted-foreground">{t.ticketNumber}</span>
                    <h3 className="font-semibold">{t.subject}</h3>
                  </div>
                  <Badge>{t.status}</Badge>
                </div>
                <div className="mt-3 space-y-2 border-t border-border/70 pt-3 text-sm">
                  {t.messages.map((m) => (
                    <div key={m.id} className="rounded-lg bg-secondary/40 p-2.5">
                      <span className="text-xs font-bold text-sky-600">{m.senderType}: </span>
                      <span>{m.message}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
