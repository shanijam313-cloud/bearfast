import React, { Suspense, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  Navigate
} from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

const LazyFloatingWhatsApp = React.lazy(() =>
  import('./components/FloatingWhatsApp').then((mod) => ({
    default: mod.FloatingWhatsApp
  }))
);
const LazyProtectedAdminRoute = React.lazy(() =>
  import('./components/ProtectedAdminRoute').then((mod) => ({
    default: mod.ProtectedAdminRoute
  }))
);
const LazyProtectedManagerRoute = React.lazy(() =>
  import('./components/ProtectedManagerRoute').then((mod) => ({
    default: mod.ProtectedManagerRoute
  }))
);
const LazyProtectedAccountantRoute = React.lazy(() =>
  import('./components/ProtectedAccountantRoute').then((mod) => ({
    default: mod.ProtectedAccountantRoute
  }))
);
const LazyProtectedRiderRoute = React.lazy(() =>
  import('./components/ProtectedRiderRoute').then((mod) => ({
    default: mod.ProtectedRiderRoute
  }))
);

const Home = React.lazy(() =>
  import('./pages/Home').then((mod) => ({ default: mod.Home }))
);
const Services = React.lazy(() =>
  import('./pages/Services').then((mod) => ({ default: mod.Services }))
);
const Tracking = React.lazy(() =>
  import('./pages/Tracking').then((mod) => ({ default: mod.Tracking }))
);
const About = React.lazy(() =>
  import('./pages/About').then((mod) => ({ default: mod.About }))
);
const TrustedBrands = React.lazy(() =>
  import('./pages/TrustedBrands').then((mod) => ({
    default: mod.TrustedBrands
  }))
);
const Contact = React.lazy(() =>
  import('./pages/Contact').then((mod) => ({ default: mod.Contact }))
);
const Franchise = React.lazy(() =>
  import('./pages/Franchise').then((mod) => ({ default: mod.Franchise }))
);
const FAQ = React.lazy(() =>
  import('./pages/FAQ').then((mod) => ({ default: mod.FAQ }))
);
const BookParcel = React.lazy(() =>
  import('./pages/BookParcel').then((mod) => ({ default: mod.BookParcel }))
);
const LocalDelivery = React.lazy(() =>
  import('./pages/LocalDelivery').then((mod) => ({ default: mod.LocalDelivery }))
);
const Admin = React.lazy(() =>
  import('./pages/Admin').then((mod) => ({ default: mod.Admin }))
);
const AdminLogin = React.lazy(() =>
  import('./pages/AdminLogin').then((mod) => ({ default: mod.AdminLogin }))
);
const CodAccount = React.lazy(() =>
  import('./pages/CodAccount').then((mod) => ({ default: mod.CodAccount }))
);
const CodRegistration = React.lazy(() =>
  import('./pages/CodRegistration').then((mod) => ({
    default: mod.CodRegistration
  }))
);
const ShipmentLabel = React.lazy(() =>
  import('./pages/ShipmentLabel').then((mod) => ({
    default: mod.ShipmentLabel
  }))
);
const Alerts = React.lazy(() =>
  import('./pages/Alerts').then((mod) => ({ default: mod.Alerts }))
);
const RiderPortal = React.lazy(() =>
  import('./pages/RiderPortal').then((mod) => ({ default: mod.RiderPortal }))
);
const RiderPanel = React.lazy(() =>
  import('./pages/RiderPanel').then((mod) => ({ default: mod.RiderPanel }))
);
const Logout = React.lazy(() =>
  import('./pages/Logout').then((mod) => ({ default: mod.Logout }))
);
const ManagerLogin = React.lazy(() =>
  import('./pages/ManagerLogin').then((mod) => ({ default: mod.ManagerLogin }))
);
const AccountantLogin = React.lazy(() =>
  import('./pages/AccountantLogin').then((mod) => ({
    default: mod.AccountantLogin
  }))
);
const AccountantLayout = React.lazy(() =>
  import('./pages/accountant/AccountantLayout')
);
const AccountantDashboard = React.lazy(() =>
  import('./pages/accountant/AccountantDashboard')
);
const AccountantToday = React.lazy(() =>
  import('./pages/accountant/AccountantToday')
);
const AccountantBookings = React.lazy(() =>
  import('./pages/accountant/AccountantBookings')
);
const AccountantProfile = React.lazy(() =>
  import('./pages/accountant/AccountantProfile')
);
const ManagerLayout = React.lazy(() =>
  import('./pages/manager/ManagerLayout')
);
const ManagerOverview = React.lazy(() =>
  import('./pages/manager/ManagerOverview')
);
const ManagerOffice = React.lazy(() =>
  import('./pages/manager/ManagerOffice')
);
const ManagerRiders = React.lazy(() =>
  import('./pages/manager/ManagerRiders')
);
const ManagerRecords = React.lazy(() =>
  import('./pages/manager/ManagerRecords')
);
const ManagerBookings = React.lazy(() =>
  import('./pages/manager/ManagerBookings')
);
const ManagerNonCod = React.lazy(() =>
  import('./pages/manager/ManagerNonCod')
);
const LocalDeliveryBookings = React.lazy(() =>
  import('./pages/shared/LocalDeliveryBookings')
);

function AppLayout() {
  const location = useLocation();
  const hideChrome =
    location.pathname === '/label' ||
    location.pathname === '/admin-login' ||
    location.pathname === '/manager/login' ||
    location.pathname === '/accountant-login' ||
    location.pathname === '/rider' ||
    location.pathname.startsWith('/rider') ||
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/manager') ||
    location.pathname.startsWith('/accountant') ||
    (location.pathname === '/alerts' &&
      new URLSearchParams(location.search).get('scope') === 'admin');
  const [showWhatsApp, setShowWhatsApp] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowWhatsApp(true), 700);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {!hideChrome && <Navbar />}
      <div className="flex-1">
        <Suspense
          fallback={
            <div className="min-h-[30vh] bg-transparent" />
          }>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/services" element={<Services />} />
            <Route path="/tracking" element={<Tracking />} />
            <Route path="/about" element={<About />} />
            <Route path="/trusted-brands" element={<TrustedBrands />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/franchise" element={<Franchise />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/book" element={<BookParcel />} />
            <Route path="/local-delivery" element={<LocalDelivery />} />
            <Route path="/manager/create-local-booking" element={<LocalDelivery />} />
            <Route path="/accountant/create-local-booking" element={<LocalDelivery />} />
            <Route path="/book-non-cod" element={<BookParcel />} />
            <Route path="/admin-login" element={<AdminLogin />} />
            <Route path="/manager/login" element={<ManagerLogin />} />
            <Route path="/accountant-login" element={<AccountantLogin />} />
            <Route element={<LazyProtectedAdminRoute />}>
              <Route path="/admin" element={<Admin />} />
            </Route>
            <Route path="/manager" element={<LazyProtectedManagerRoute />}>
              <Route element={<ManagerLayout />}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<ManagerOverview />} />
                <Route path="office/:citySlug" element={<ManagerOffice />} />
                <Route path="book-non-cod" element={<BookParcel />} />
                <Route path="create-local-booking" element={<LocalDelivery />} />
                <Route path="bookings" element={<ManagerBookings />} />
                <Route path="non-cod" element={<ManagerNonCod />} />
                <Route path="local-delivery" element={<LocalDeliveryBookings mode="manager" />} />
                <Route path="riders" element={<ManagerRiders />} />
                <Route path="records" element={<ManagerRecords />} />
              </Route>
            </Route>
            <Route
              path="/accountant"
              element={<LazyProtectedAccountantRoute />}>
              <Route element={<AccountantLayout />}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<AccountantDashboard />} />
                <Route path="book-non-cod" element={<BookParcel />} />
                <Route path="create-local-booking" element={<LocalDelivery />} />
                <Route path="today" element={<AccountantToday />} />
                <Route path="bookings" element={<AccountantBookings />} />
                <Route path="local-delivery" element={<LocalDeliveryBookings mode="accountant" />} />
                <Route path="profile" element={<AccountantProfile />} />
              </Route>
            </Route>
            <Route path="/rider" element={<RiderPortal />} />
            <Route element={<LazyProtectedRiderRoute />}>
              <Route path="/rider-panel" element={<RiderPanel />} />
            </Route>
            <Route path="/cod-account" element={<CodAccount />} />
            <Route path="/cod-registration" element={<CodRegistration />} />
            <Route path="/label" element={<ShipmentLabel />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/logout" element={<Logout />} />
          </Routes>
        </Suspense>
      </div>
      {!hideChrome && <Footer />}
      {!hideChrome && showWhatsApp && (
        <Suspense fallback={null}>
          <LazyFloatingWhatsApp />
        </Suspense>
      )}
    </div>
  );
}
export function App() {
  return (
    <BrowserRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
      <AppLayout />
    </BrowserRouter>);

}
