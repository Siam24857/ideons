"use client";

import React from "react";
import UserDashboardSidebar from "./Component/Dashpordpage";
import { Menu, X } from "lucide-react";
import { FiLogOut } from "react-icons/fi";
import { useState } from "react";

const layout = ({ children }) => {
    const [drawerOpen, setDrawerOpen] = useState(false);

    return (
        <div className="flex flex-col bg-white md:flex-row min-h-0">
            {/* Mobile top bar + hamburger */}
            <div className="border-b border-gray-200 bg-white p-3 md:hidden">
                <div className="flex items-center justify-between">
                    <span className="text-lg font-extrabold tracking-tight text-navy-950">IDeons Dashboard</span>
                    <button
                        type="button"
                        onClick={() => setDrawerOpen((v) => !v)}
                        className="rounded-lg p-2 text-navy-700 hover:bg-navy-50 touch-target"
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
                <div className="fixed inset-y-0 left-0 z-50 w-full max-w-md bg-white border-r border-gray-200 shadow-2xl md:hidden transform transition-transform duration-300 flex flex-col">
                    <div className="flex items-center justify-between px-4 py-4 border-b border-gray-200">
                        <span className="text-lg font-extrabold tracking-tight text-navy-950">IDeons Dashboard</span>
                        <button
                            type="button"
                            onClick={() => setDrawerOpen(false)}
                            className="rounded-lg p-2 text-navy-700 hover:bg-navy-50 touch-target"
                            aria-label="Close menu"
                        >
                            <X className="h-5 w-5" />
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                        <nav className="space-y-1">
                            {[
                                { name: "Profile", href: "/dashboard/profile" },
                                { name: "Cart", href: "/Dashboard/Cartproduct" },
                                { name: "Orders", href: "/Dashboard/Orders" },
                                { name: "Buying History", href: "/dashboard/buying-history" },
                                { name: "Wishlist", href: "/dashboard/wishlist" },
                                { name: "My Reviews", href: "/dashboard/reviews" },
                                { name: "Settings", href: "/dashboard/settings" },
                            ].map((link) => (
                                <a
                                    key={link.href}
                                    href={link.href}
                                    onClick={() => setDrawerOpen(false)}
                                    className="block flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition text-navy-700 hover:bg-navy-50 hover:text-blue-600"
                                >
                                    {link.name}
                                </a>
                            ))}
                        </nav>
                        <div className="mt-6 border-t border-gray-200 pt-4">
                            <button type="button" className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-gray-700 transition hover:bg-red-50 hover:text-red-600">
                                <FiLogOut size={17} />
                                Logout
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="hidden md:block">
                <UserDashboardSidebar />
            </div>
            <main className="flex-1 bg-navy-50 pb-12 min-w-0">{children}</main>
        </div>
    );
};

export default layout;
