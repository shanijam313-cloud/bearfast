import React, { useEffect, useState } from 'react';
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext
} from 'react-router-dom';
import { signOut } from 'firebase/auth';
import {
  BellRing,
  ClipboardPlus,
  Eraser,
  LayoutGrid,
  LogOut,
  Menu,
  MapPin,
  Package,
  UserCircle2,
  Users,
  Truck,
  ClipboardList,
  Wallet,
  X
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import type { AdminPortalAccess } from '../../utils/adminAuth';
import { cityToSlug } from '../../utils/serviceCities';

export function ManagerLayout() {
  const access = useOutletContext<AdminPortalAccess>();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } finally {
      navigate('/manager/login', { replace: true });
    }
  };

  const handleClearPage = () => {
    window.location.reload();
  };

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileSidebarOpen]);

  const cityLine = access.city?.trim()
    ? `Office: ${access.city}`
    : 'City not assigned — ask admin';

  const closeMobileSidebar = () => setIsMobileSidebarOpen(false);

  return (
    <div
      className="admin-ui min-h-screen overflow-x-hidden bg-white text-slate-950 antialiased"
      style={{ fontFamily: "'Poppins', 'Inter', system-ui, sans-serif" }}>
      {isMobileSidebarOpen && (
        <button
          type="button"
          onClick={closeMobileSidebar}
          aria-label="Close sidebar"
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 flex flex-col bg-white text-slate-900 shadow-xl border-r border-slate-200 transition-transform duration-300 lg:translate-x-0 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}>
        <div className="relative px-6 py-4 flex items-center justify-center border-b border-slate-200 bg-white">
          <div className="h-12 w-24 rounded-2xl bg-white flex items-center justify-center overflow-hidden">
            <img
              src="/WhatsApp Image 2026-02-20 at 3.09.46 PM.jpeg"
              alt="Bear Fast Couriers"
              className="h-full w-full object-contain"
            />
          </div>
          <button
            type="button"
            onClick={closeMobileSidebar}
            aria-label="Close sidebar"
            className="absolute right-4 top-4 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="px-4 py-8 space-y-2 flex-1 overflow-y-auto">
          <NavLink
            to="/manager/dashboard"
            onClick={closeMobileSidebar}
            className={({ isActive }) =>
              `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                isActive
                  ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`
            }>
            <MapPin className="h-5 w-5" />
            City coverage
          </NavLink>
          {access.city?.trim() ? (
            <NavLink
              to={`/manager/office/${encodeURIComponent(cityToSlug(access.city))}`}
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <LayoutGrid className="h-5 w-5" />
              My office
            </NavLink>
          ) : null}
          {access.city?.trim() ? (
            <NavLink
              to="/manager/riders"
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <Users className="h-5 w-5" />
              City riders
            </NavLink>
          ) : null}
          {access.city?.trim() ? (
            <NavLink
              to={`/manager/bookings`}
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <Package className="h-5 w-5" />
              Manage bookings
            </NavLink>
          ) : null}
          {access.city?.trim() ? (
            <NavLink
              to={`/manager/non-cod`}
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <Wallet className="h-5 w-5" />
              Non-COD bookings
            </NavLink>
          ) : null}
          {access.city?.trim() ? (
            <NavLink
              to={`/manager/local-delivery`}
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <Truck className="h-5 w-5" />
              Local Delivery
            </NavLink>
          ) : null}
          {access.city?.trim() ? (
            <NavLink
              to={`/manager/book-non-cod`}
              state={{
                defaultSenderCity: access.city?.trim(),
                postCreateRedirect: '/manager/non-cod'
              }}
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <ClipboardPlus className="h-5 w-5" />
              Create booking
            </NavLink>
          ) : null}
          {access.city?.trim() ? (
            <NavLink
              to="/manager/create-local-booking"
              state={{
                defaultSenderCity: access.city?.trim(),
                portalCity: access.city?.trim()
              }}
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <ClipboardList className="h-5 w-5" />
              Create Local Booking
            </NavLink>
          ) : null}
          {access.city?.trim() ? (
            <NavLink
              to="/manager/records"
              onClick={closeMobileSidebar}
              className={({ isActive }) =>
                `w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold transition-all border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`
              }>
              <BellRing className="h-5 w-5" />
              Delivery records
            </NavLink>
          ) : null}
        </nav>

        <div className="p-6 border-t border-slate-200 bg-white">
          <div className="flex items-center gap-3 px-2 mb-6">
            <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center border border-slate-300">
              <UserCircle2 className="h-6 w-6 text-slate-700" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">
                {auth.currentUser?.email?.split('@')[0] || 'Manager'}
              </p>
              <p className="text-[10px] text-slate-500 truncate font-medium uppercase tracking-widest">
                {cityLine}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-4 rounded-2xl px-6 py-4 text-sm font-semibold text-slate-950 bg-white border border-slate-300 hover:bg-slate-100 transition-all">
            <LogOut className="h-5 w-5" />
            <span className="tracking-tight">Sign out</span>
          </button>
        </div>
      </aside>

      <div className="lg:pl-72 flex flex-col min-h-screen">
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-3 sm:py-4 shadow-sm">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-start gap-2 sm:gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                aria-label="Open sidebar"
                className="lg:hidden inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white p-2.5 text-slate-700 hover:bg-slate-50 flex-shrink-0 shadow-sm">
                <Menu className="h-5 w-5" />
              </button>

              <div className="min-w-0 flex-1">
                <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.25em] text-slate-700">
                  Operations
                </p>
                <p className="text-xs sm:text-sm text-slate-600 max-w-xl truncate sm:truncate-none">
                  Manage pickups, shipments & rider assignments.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearPage}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border border-slate-300 bg-white px-3 sm:px-4 py-2 text-[10px] sm:text-xs font-bold uppercase tracking-wide text-slate-700 hover:bg-slate-50 flex-shrink-0 shadow-sm">
              <Eraser className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">Clear Page</span>
              <span className="sm:hidden">Clear</span>
            </button>
          </div>
        </header>
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 max-w-6xl mx-auto w-full">
          <Outlet context={access} />
        </main>
      </div>
    </div>
  );
}

export default ManagerLayout;
