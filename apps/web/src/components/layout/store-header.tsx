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
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
      {/* Promotional Announcement Bar */}
      <div className="bg-primary px-4 py-1.5 text-center text-xs font-medium text-primary-foreground">
        {announcement ||
          'Free Express Delivery across India on orders above ₹999 • Use code QSH10 for 10% off'}
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-bold tracking-tight text-primary-foreground shadow-sm">
            QSH
          </div>
          <div className="hidden sm:block">
            <span className="font-display text-lg font-bold tracking-tight">QSH Store</span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Quick Solution Hub
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          <Link href="/products" className="text-muted-foreground transition hover:text-foreground">
            All Products
          </Link>
          <Link
            href="/categories/electronics"
            className="text-muted-foreground transition hover:text-foreground"
          >
            Electronics
          </Link>
          <Link
            href="/categories/workspace-gear"
            className="text-muted-foreground transition hover:text-foreground"
          >
            Workspace
          </Link>
          <Link
            href="/categories/lifestyle-carry"
            className="text-muted-foreground transition hover:text-foreground"
          >
            Lifestyle
          </Link>
        </nav>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="hidden max-w-md flex-1 lg:flex">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, brands, SKU..."
              className="pl-9 pr-4"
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
                  Sign in
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="accent" size="sm">
                  Register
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
                placeholder="Search QSH Store..."
                className="pl-9"
              />
            </div>
          </form>
          <div className="flex flex-col space-y-2 text-sm font-medium">
            <Link href="/products" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              All Products
            </Link>
            <Link
              href="/categories/electronics"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5"
            >
              Electronics & Audio
            </Link>
            <Link
              href="/categories/workspace-gear"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5"
            >
              Workspace Gear
            </Link>
            <Link href="/orders" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              My Orders
            </Link>
            <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              Support & Contact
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
                    Sign in
                  </Button>
                </Link>
                <Link href="/register" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="accent" className="w-full">
                    Register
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
