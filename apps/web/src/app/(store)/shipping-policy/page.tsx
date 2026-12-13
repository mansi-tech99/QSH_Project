export default function ShippingPolicyPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-bold">Shipping Policy</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Orders placed on QSH Store are processed and packed within 1 business day. Free standard
        express shipping is automatically applied on orders above ₹999; orders below ₹999 carry a
        flat ₹79 shipping charge.
      </p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Shipments are fulfilled via trusted logistics partners (Shiprocket / Delhivery) with
        real-time tracking numbers visible in My Orders.
      </p>
    </div>
  );
}
