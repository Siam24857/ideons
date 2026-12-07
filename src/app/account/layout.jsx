"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FiHome,
  FiUser,
  FiPackage,
  FiMapPin,
  FiBell,
  FiSettings,
  FiLogOut,
  FiCreditCard,
  FiShoppingCart,
} from "react-icons/fi";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useStore } from "@/components/providers/StoreProvider";
import toast from "react-hot-toast";
import { Menu, X } from "lucide-react";

const links = [
  { name: "Overview", href: "/account", icon: FiHome },
  { name: "Profile", href: "/account/profile", icon: FiUser },
  { name: "Saved Addresses", href: "/account/addresses", icon: FiMapPin },
  { name: "Shopping Cart", href: "/cart", icon: FiShoppingCart },
  { name: "Order History", href: "/account/orders", icon: FiPackage },
  { name: "Notifications", href: "/account/notifications", icon: FiBell },
  { name: "Account Settings", href: "/account/settings", icon: FiSettings },
];

export default function AccountLayout({ children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const { user } = useStore();
  const router = useRouter();

  const signOut = async () => {
    const { error } = await authClient.signOut();
    if (error) {
      toast.error(error.message || "Could not sign out");
      return;
    }
    toast.success("Signed out");
    setDrawerOpen(false);
    router.push("/");
  };

  return (
    <div className="flex flex-col bg-white md:flex-row min-h-0">
      {/* Mobile top bar + hamburger */}
      <div className="border-b border-navy-100 bg-white p-3 md:hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500 text-lg font-black text-navy-950">
              I
            </span>
            <span className="text-lg font-extrabold tracking-tight text-navy-950">IDeons</span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="rounded-lg p-2 text-[#123B69] hover:bg-navy-50 touch-target"
            aria-label="Toggle navigation menu"
            aria-expanded={drawerOpen}
          >
            {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      )}

      {/* Mobile drawer panel */}
      {drawerOpen && (
        <div className="fixed inset-y-0 left-0 z-50 w-full max-w-md bg-white border-r border-navy-100 shadow-2xl md:hidden transform transition-transform duration-300 flex flex-col">
          <div className="flex items-center justify-between px-4 py-4 border-b border-navy-100">
            <Link href="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500 text-lg font-black text-navy-950">
                I
              </span>
              <span className="text-lg font-extrabold tracking-tight text-navy-950">IDeons</span>
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-lg p-2 text-[#123B69] hover:bg-navy-50 touch-target"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            <nav className="space-y-1">
              {links.map((link) => {
                const Icon = link.icon;
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${active ? "bg-blue-50 text-blue-600" : "text-navy-700 hover:bg-navy-50 hover:text-blue-600"} block`}
                  >
                    <Icon size={17} />
                    {link.name}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-6 border-t border-navy-100 pt-4">
              <button
                type="button"
                onClick={signOut}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-navy-700 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <FiLogOut size={17} />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-navy-100 bg-white md:block">
        <div className="p-6">
          <Link href="/" className="flex items-center gap-2 mb-8">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500 text-lg font-black text-navy-950">
              I
            </span>
            <span className="text-lg font-extrabold tracking-tight text-navy-950">IDeons</span>
          </Link>
          <nav className="space-y-1">
            {links.map((link) => {
              const Icon = link.icon;
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${active ? "bg-blue-50 text-blue-600" : "text-navy-700 hover:bg-navy-50 hover:text-blue-600"} block`}
                >
                  <Icon size={17} />
                  {link.name}
                </Link>
              );
            })}
          </nav>
          <div className="mt-8 border-t border-navy-100 pt-6">
            <button
              type="button"
              onClick={signOut}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-navy-700 transition hover:bg-rose-50 hover:text-rose-600"
            >
              <FiLogOut size={17} />
              Sign out
            </button>
          </div>
        </div>
      </aside>
      <main className="flex-1 bg-navy-50 pb-12 min-w-0">{children}</main>
    </div>
  );
}
