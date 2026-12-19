'use client';

import {
  Heart,
  LogOut,
  Menu,
  Search,
  ShoppingBag,
  User as UserIcon,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { STORE_CATEGORIES } from '@/lib/store-categories';
import { useAuthStore } from '@/stores/auth-store';

export function StoreHeader({ announcement }: { announcement?: string }) {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      router.push('/products');
    } else {
      router.push(`/search?q=${encodeURIComponent(q)}`);
    }
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 shadow-sm backdrop-blur-xl">
      {/* Promotional Announcement Bar */}
      <div className="bg-primary px-4 py-2 text-center text-[11px] font-semibold tracking-wide text-primary-foreground">
        {announcement ||
          'Free shipping across India on orders over ₹999 • Use code QSH10 for 10% off your first order'}
      </div>

      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <Image
            src="/qsh-store-logo.png"
            alt="QSH Store"
            width={48}
            height={48}
            priority
            className="h-11 w-11 rounded-xl bg-white p-0.5 object-contain shadow-sm ring-1 ring-border/50"
          />
          <div className="hidden sm:block">
            <span className="font-display text-lg font-bold tracking-tight">QSH Shop</span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Online E-Commerce Store
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 text-sm font-semibold md:flex">
          <Link href="/products" className="text-muted-foreground transition hover:text-sky-600 dark:hover:text-sky-400">
            Shop All
          </Link>
          <details className="group relative">
            <summary className="cursor-pointer list-none text-muted-foreground transition hover:text-sky-600 dark:hover:text-sky-400">
              Categories
            </summary>
            <div className="absolute left-0 top-full z-50 mt-3 grid w-[30rem] grid-cols-2 gap-1 rounded-xl border border-border bg-card p-3 text-sm shadow-xl">
              {STORE_CATEGORIES.map((category) => (
                <Link
                  key={category.slug}
                  href={`/categories/${category.slug}`}
                  className="rounded-lg px-3 py-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          </details>
        </nav>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="hidden max-w-md flex-1 lg:flex">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for products, brands, and more..."
              className="rounded-full pl-9 pr-4 shadow-sm"
              aria-label="Search products"
            />
          </div>
        </form>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />

          <Link href="/wishlist" aria-label="Wishlist">
            <Button variant="ghost" size="icon">
              <Heart className="h-5 w-5" />
            </Button>
          </Link>

          <Link href="/cart" aria-label="Shopping cart">
            <Button variant="ghost" size="icon">
              <ShoppingBag className="h-5 w-5" />
            </Button>
          </Link>

          {user ? (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Link href={user.userType === 'ADMIN' ? '/admin/dashboard' : '/account'}>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <UserIcon className="h-4 w-4" />
                  <span className="max-w-[110px] truncate">{user.fullName.split(' ')[0]}</span>
                </Button>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => logout()}
                aria-label="Log out"
                title="Log out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Login
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="accent" size="sm">
                  Sign up
                </Button>
              </Link>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-border bg-card px-4 py-4 md:hidden">
          <form onSubmit={handleSearch} className="mb-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search QSH Shop..."
                className="pl-9"
              />
            </div>
          </form>
          <div className="flex flex-col space-y-2 text-sm font-medium">
            <Link href="/products" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              Shop All
            </Link>
            <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Shop by category
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              {STORE_CATEGORIES.map((category) => (
                <Link
                  key={category.slug}
                  href={`/categories/${category.slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5"
                >
                  {category.name}
                </Link>
              ))}
            </div>
            <Link href="/orders" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              Track My Orders
            </Link>
            <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              Help & Customer Support
            </Link>
            {user ? (
              <>
                <Link href="/account" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                  My Account ({user.fullName})
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                >
                  Log out
                </Button>
              </>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link href="/login" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Login
                  </Button>
                </Link>
                <Link href="/register" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="accent" className="w-full">
                    Sign up
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}