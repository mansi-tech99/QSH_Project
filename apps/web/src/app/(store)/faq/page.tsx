'use client';

import { useQuery } from '@tanstack/react-query';
import { HelpCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

export default function FaqPage() {
  const { data } = useQuery({
    queryKey: ['storefront-config'],
    queryFn: () =>
      apiRequest<{ faqs: Array<{ id: string; category: string; question: string; answer: string }> }>(
        '/settings/storefront',
      ),
  });

  const faqs = data?.faqs ?? [
    {
      id: '1',
      category: 'Orders & Delivery',
      question: 'How long does shipping take across India?',
      answer: 'Orders are dispatched within 24 hours and typically delivered in 2–5 business days.',
    },
    {
      id: '2',
      category: 'Payments',
      question: 'Is Cash on Delivery (COD) available?',
      answer: 'Yes, COD along with UPI, Credit/Debit Cards, Net Banking, and Wallets via Razorpay are supported.',
    },
    {
      id: '3',
      category: 'Returns & Refunds',
      question: 'How do I initiate a return?',
      answer: 'Visit My Orders or Returns & Refunds within 7 days of delivery to submit a return request.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6">
      <div className="flex items-center gap-3">
        <HelpCircle className="h-8 w-8 text-sky-600" />
        <div>
          <h1 className="font-display text-3xl font-bold">Frequently Asked Questions</h1>
          <p className="text-sm text-muted-foreground">
            Answers about ordering, payments, shipping, and returns on QSH Store.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {faqs.map((faq) => (
          <Card key={faq.id}>
            <CardContent className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {faq.category}
              </p>
              <h2 className="mt-1 font-display text-base font-semibold">{faq.question}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
