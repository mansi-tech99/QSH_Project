export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-bold">Privacy Policy</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Quick Solution Hub LLP respects your privacy and complies with applicable Indian data
        protection standards (DPDP Act). Personal details collected during account registration,
        delivery address management, and order fulfillment are used strictly to process your orders,
        verify identity via OTP, and deliver customer support.
      </p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        QSH Store never stores raw payment card numbers, CVVs, or UPI PINs. Online payments are
        processed securely through PCI-DSS compliant payment partners (Razorpay).
      </p>
    </div>
  );
}
