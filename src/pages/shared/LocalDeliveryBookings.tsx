import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import {
  Clipboard,
  Download,
  Loader2,
  MapPin,
  Package,
  Phone,
  Search,
  Truck
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { AdminPortalAccess } from '../../utils/adminAuth';
import type { AccountantPortalAccess } from '../../utils/accountantAuth';
import {
  Booking,
  BookingStatusKey,
  STATUS_OPTIONS,
  isCodBooking,
  deleteBookingsByTrackingIds,
  subscribeBookings,
  subscribeBookingsByOfficeCity,
  subscribeBookingsBySenderCity,
  updateBookingAssignment,
  updateBookingStatus
} from '../../utils/bookingStore';
import { canonicalizeServiceCity } from '../../utils/serviceCities';
import { RiderApplication, subscribeRidersByCity } from '../../utils/riderStore';

type PortalAccess = AdminPortalAccess | AccountantPortalAccess;
type ViewMode = 'admin' | 'manager' | 'accountant';

const localDeliveryFilter = (booking: Booking) => booking.bookingCategory === 'local_delivery';

export function LocalDeliveryBookings({ mode }: { mode: ViewMode }) {
  const navigate = useNavigate();
  const outletContext = useOutletContext<PortalAccess | undefined>();
  const access = mode === 'admin' ? undefined : outletContext;
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [riders, setRiders] = useState<RiderApplication[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const city = access?.city?.trim() || '';

  useEffect(() => {
    if (mode === 'admin') {
      return subscribeBookings(
        (items) => {
          setBookings(items.filter(localDeliveryFilter));
          setError('');
        },
        () => setError('Local delivery bookings load nahi ho sakay.')
      );
    }
    if (!city) {
      setBookings([]);
      return () => {};
    }

    const targetCanonical = canonicalizeServiceCity(city);
    const mergeBookings = (officeItems: Booking[], senderItems: Booking[]) => {
      const map = new Map<string, Booking>();
      [...officeItems, ...senderItems].forEach((item) => {
        if (!localDeliveryFilter(item)) return;
        const bookingCanonical = canonicalizeServiceCity(
          item.officeCityNormalized || item.officeCity || item.senderCity || ''
        );
        if (bookingCanonical === targetCanonical) {
          map.set(item.trackingId, item);
        }
      });
      setBookings(
        [...map.values()].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      );
      setError('');
    };

    let officeItems: Booking[] = [];
    let senderItems: Booking[] = [];
    const unsubscribeOffice = subscribeBookingsByOfficeCity(
      city,
      (items) => {
        officeItems = items;
        mergeBookings(officeItems, senderItems);
      },
      () => setError('Local delivery bookings load nahi ho sakay.')
    );
    const unsubscribeSender = subscribeBookingsBySenderCity(
      city,
      (items) => {
        senderItems = items;
        mergeBookings(officeItems, senderItems);
      },
      () => setError('Local delivery bookings load nahi ho sakay.')
    );
    return () => {
      unsubscribeOffice();
      unsubscribeSender();
    };
  }, [city, mode]);

  useEffect(() => {
    if (mode === 'manager' && city) {
      return subscribeRidersByCity(city, setRiders, () => undefined);
    }
    setRiders([]);
    return () => {};
  }, [city, mode]);

  const approvedRiders = useMemo(
    () => riders.filter((r) => r.status === 'approved' && r.authUid),
    [riders]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter((b) => {
      const hay = [
        b.trackingId,
        b.parcelCode,
        b.deliveryCode,
        b.senderName,
        b.senderPhone,
        b.receiverName,
        b.receiverPhone,
        b.senderAddress,
        b.receiverAddress,
        b.senderCity,
        b.receiverCity
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [bookings, query]);

  const handleStatusUpdate = async (
    trackingId: string,
    status: BookingStatusKey,
    rejectionReason?: string
  ) => {
    setBusyId(trackingId);
    try {
      await updateBookingStatus(trackingId, status, rejectionReason);
    } finally {
      setBusyId(null);
    }
  };

  const handleAssign = async (trackingId: string, riderId: string) => {
    if (!riderId) return;
    const rider = approvedRiders.find((item) => item.authUid === riderId);
    if (!rider?.authUid) return;
    setBusyId(trackingId);
    try {
      await updateBookingAssignment(trackingId, {
        riderId: rider.authUid,
        riderName: rider.fullName,
        riderCity: rider.city || city
      });
    } finally {
      setBusyId(null);
    }
  };

  const getStatusBadge = (status: BookingStatusKey) =>
    STATUS_OPTIONS.find((item) => item.key === status)?.badge || 'bg-slate-100 text-slate-700';

  const getStatusLabel = (status: BookingStatusKey) =>
    STATUS_OPTIONS.find((item) => item.key === status)?.label || status;

  const downloadSlip = (trackingId: string) => {
    window.open(`/label?tracking=${encodeURIComponent(trackingId)}&autoDownload=1`, '_blank');
  };

  const handleClearPage = () => {
    if (mode !== 'admin') {
      window.location.reload();
      return;
    }
    const ok = window.confirm(
      `Delete all ${filtered.length || bookings.length} local delivery slips from the database? This cannot be undone.`
    );
    if (!ok) return;
    void (async () => {
      setClearingAll(true);
      try {
        const ids = (filtered.length ? filtered : bookings).map((item) => item.trackingId);
        await deleteBookingsByTrackingIds(ids);
        setBookings([]);
      } finally {
        setClearingAll(false);
      }
    })();
  };

  if (mode !== 'admin' && !city) {
    const fallback = mode === 'manager' ? '/manager/dashboard' : '/accountant/dashboard';
    return <Navigate to={fallback} replace />;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-orange-600">
              Local Delivery
            </p>
            <h1 className="text-2xl font-black text-slate-900 mt-1 capitalize">
              {mode === 'admin' ? 'All Cities' : city}
            </h1>
            <p className="text-sm text-slate-600 mt-2">
              {mode === 'manager'
                ? 'Apni city ki local delivery bookings, status aur rider assignment yahan se manage karein.'
                : mode === 'accountant'
                  ? 'Apni city ki local delivery slips yahan se dekhein aur download karein.'
                  : 'System-wide local delivery slips aur approvals yahan available hain.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(mode === 'admin' ? '/admin' : mode === 'manager' ? '/manager/dashboard' : '/accountant/dashboard')}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Dashboard
          </button>
          <button
            type="button"
            onClick={handleClearPage}
            disabled={clearingAll}
            className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
            {clearingAll ? 'Clearing...' : 'Clear Page'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tracking, sender, receiver..."
            className="w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div className="text-sm font-bold text-slate-700">
          {bookings.length} local delivery bookings
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[1.75rem] border-2 border-dashed border-slate-200 p-12 text-center bg-white shadow-sm">
          <Truck className="h-16 w-16 text-slate-300 mx-auto mb-4" />
          <p className="text-lg font-semibold text-slate-600">No local delivery bookings</p>
          <p className="text-sm text-slate-500 mt-2">Jab booking submit hogi to yahan show hogi.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((booking) => (
            <div
              key={booking.trackingId}
              className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm hover:shadow-xl transition-all"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Tracking</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <p className="font-mono text-lg font-semibold text-slate-900">{booking.trackingId}</p>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(booking.trackingId)}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                    >
                      <Clipboard className="w-4 h-4" />
                      Copy
                    </button>
                  </div>
                  <p className="text-sm text-slate-600 mt-2">
                    {booking.senderCity} → {booking.receiverCity}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold ring-1 ${getStatusBadge(booking.status)}`}>
                    {getStatusLabel(booking.status)}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadSlip(booking.trackingId)}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    <Download className="h-4 w-4" />
                    Download Slip
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2 text-sm">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Sender</p>
                  <p className="text-sm font-semibold text-slate-900 mt-2">{booking.senderName}</p>
                  <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                    <Phone className="w-3 h-3" />
                    {booking.senderPhone}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{booking.senderAddress}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Receiver</p>
                  <p className="text-sm font-semibold text-slate-900 mt-2">{booking.receiverName}</p>
                  <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                    <Phone className="w-3 h-3" />
                    {booking.receiverPhone}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{booking.receiverAddress}</p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-4 text-sm">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Type</p>
                  <p className="text-sm font-semibold text-slate-900 mt-2">
                    {booking.serviceTitle || booking.serviceType}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Distance</p>
                  <p className="text-sm font-semibold text-slate-900 mt-2">
                    {(booking.distanceKm || 0).toFixed(2)} km
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Price</p>
                  <p className="text-sm font-semibold text-slate-900 mt-2">Rs. {booking.totalPrice || booking.shippingCharge || 0}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">COD</p>
                  <p className="text-sm font-semibold text-slate-900 mt-2">{isCodBooking(booking) ? 'Yes' : 'No'}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  Pickup: {booking.senderAddress || booking.senderCity || '-'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5" />
                  Delivery: {booking.receiverAddress || booking.receiverCity || '-'}
                </span>
              </div>

              {mode === 'manager' && (
                <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Rider</p>
                      <p className="text-sm font-semibold text-slate-900 mt-1">
                        {booking.assignedRiderName || 'Not assigned'}
                      </p>
                    </div>
                    <select
                      value={booking.assignedRiderId || ''}
                      onChange={(e) => void handleAssign(booking.trackingId, e.target.value)}
                      disabled={busyId === booking.trackingId}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-50"
                    >
                      <option value="">Assign rider</option>
                      {approvedRiders.map((rider) => (
                        <option key={rider.authUid} value={rider.authUid!}>
                          {rider.fullName} • {rider.city || rider.area}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {booking.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleStatusUpdate(booking.trackingId, 'confirmed')}
                          disabled={busyId === booking.trackingId}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
                        >
                          {busyId === booking.trackingId ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const reason = window.prompt('Rejection reason?', 'Not provided') || '';
                            if (!reason.trim()) return;
                            void handleStatusUpdate(booking.trackingId, 'delivery_rejected', reason);
                          }}
                          disabled={busyId === booking.trackingId}
                          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default LocalDeliveryBookings;
