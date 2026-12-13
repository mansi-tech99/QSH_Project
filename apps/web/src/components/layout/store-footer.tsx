import Link from 'next/link';

export function StoreFooter() {
  return (
    <footer className="border-t border-border/80 bg-card text-card-foreground">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              QSH
            </div>
            <span className="font-display text-base font-bold">QSH Store</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Operated by <strong>Quick Solution Hub LLP</strong>. Curated multi-category commerce
            built for reliability, transparent pricing, and fast pan-India delivery.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">quicksolutionhub.in</p>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold">Shop</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <Link href="/products" className="hover:text-foreground">
                All Products
              </Link>
            </li>
            <li>
              <Link href="/categories/electronics" className="hover:text-foreground">
                Electronics & Audio
              </Link>
            </li>
            <li>
              <Link href="/categories/workspace-gear" className="hover:text-foreground">
                Workspace Gear
              </Link>
            </li>
            <li>
              <Link href="/categories/lifestyle-carry" className="hover:text-foreground">
                Lifestyle & Carry
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold">Customer Care</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <Link href="/orders" className="hover:text-foreground">
                My Orders & Tracking
              </Link>
            </li>
            <li>
              <Link href="/returns" className="hover:text-foreground">
                Returns & Refunds
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:text-foreground">
                Frequently Asked Questions
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-foreground">
                Contact Support
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold">Company & Policies</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <Link href="/about" className="hover:text-foreground">
                About Quick Solution Hub LLP
              </Link>
            </li>
            <li>
              <Link href="/privacy-policy" className="hover:text-foreground">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-foreground">
                Terms & Conditions
              </Link>
            </li>
            <li>
              <Link href="/shipping-policy" className="hover:text-foreground">
                Shipping Policy
              </Link>
            </li>
            <li>
              <Link href="/return-policy" className="hover:text-foreground">
                Return & Refund Policy
              </Link>
            </li>
            <li>
              <Link href="/admin/login" className="text-xs text-sky-600 hover:underline dark:text-sky-400">
                Admin Portal
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/70 py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Quick Solution Hub LLP. All rights reserved.
      </div>
    </footer>
  );
}
