import Link from 'next/link';
import { STORE_CATEGORIES } from '@/lib/store-categories';

export function StoreFooter() {
  return (
    <footer className="border-t border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-xs font-bold text-slate-950">
              QSH
            </div>
            <span className="font-display text-base font-bold">QSH Store</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Operated by <strong>Quick Solution Hub LLP</strong>. Curated multi-category commerce
            built for reliability, transparent pricing, and fast pan-India delivery.
          </p>
          <p className="mt-2 text-xs text-slate-500">quicksolutionhub.in</p>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold">Shop</h4>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-400">
            <li className="col-span-2">
              <Link href="/products" className="transition-colors hover:text-white">
                All Products
              </Link>
            </li>
            {STORE_CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link href={`/categories/${category.slug}`} className="transition-colors hover:text-white">
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold">Customer Care</h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li>
              <Link href="/orders" className="transition-colors hover:text-white">
                My Orders & Tracking
              </Link>
            </li>
            <li>
              <Link href="/returns" className="transition-colors hover:text-white">
                Returns & Refunds
              </Link>
            </li>
            <li>
              <Link href="/faq" className="transition-colors hover:text-white">
                Frequently Asked Questions
              </Link>
            </li>
            <li>
              <Link href="/contact" className="transition-colors hover:text-white">
                Contact Support
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold">Company & Policies</h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li>
              <Link href="/about" className="transition-colors hover:text-white">
                About Quick Solution Hub LLP
              </Link>
            </li>
            <li>
              <Link href="/privacy-policy" className="transition-colors hover:text-white">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="transition-colors hover:text-white">
                Terms & Conditions
              </Link>
            </li>
            <li>
              <Link href="/shipping-policy" className="transition-colors hover:text-white">
                Shipping Policy
              </Link>
            </li>
            <li>
              <Link href="/return-policy" className="transition-colors hover:text-white">
                Return & Refund Policy
              </Link>
            </li>
            <li>
              <Link href="/admin/login" className="text-xs text-sky-300 transition-colors hover:text-sky-200 hover:underline">
                Admin Portal
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Quick Solution Hub LLP. All rights reserved.
      </div>
    </footer>
  );
}
