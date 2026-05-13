
import React, {
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Booking,
  BookingStatusKey,
  STATUS_OPTIONS,
  clearPayoutRequestFromBookings,
  deleteBookingsByTrackingIds,
  formatDate,
  formatTime,
  getBookingOfficeCity,
  isCodBooking,
  markPayoutPaidForBookings,
  deleteAllBookings,
  subscribeBookings,
  subscribeBookingsByOfficeCity,
  updateBookingStatus,
  updateBookingAssignment
} from '../utils/bookingStore';
import {
  RiderApplication,
  RiderStatus,
  clearRiders,
  subscribeRiders,
  subscribeRidersByCity,
  updateRiderStatus
} from '../utils/riderStore';
import {
  CodAccountRequest,
  CodAccountStatus,
  CARD_FEE,
  SERVICE_CITIES,
  adjustCodAccountWallet,
  clearCodAccounts,
  subscribeCodAccounts,
  subscribeCodAccountsByCity,
  updateCodAccountStatus
} from '../utils/codAccountStore';
import {
  FundRequest,
  addAcceptedFundRequest,
  subscribeFundRequests,
  updateFundRequestStatus
} from '../utils/fundRequestStore';
import {
  PayoutRequest,
  subscribePayoutRequests,
  updatePayoutRequestStatus
} from '../utils/payoutRequestStore';
import {
  MerchantFeedback,
  subscribeMerchantFeedback
} from '../utils/merchantFeedbackStore';
import {
  FranchiseApplication,
  subscribeFranchiseApplications,
  updateFranchiseStatus
} from '../utils/franchiseStore';
import { auth } from '../lib/firebase';
import {
  AdminPortalAccess,
  EMPTY_ADMIN_PORTAL_ACCESS,
  loadAdminPortalAccess
} from '../utils/adminAuth';
import {
  PortalCredentialDoc,
  PortalRole,
  normalizePortalCity,
  normalizePortalEmail,
  subscribePortalCredentials
} from '../utils/portalCredentialsStore';
import {
  ACCOUNTANT_PORTAL_DEFAULT_CREDENTIALS,
  isOfficialAccountantPortalEmail
} from '../utils/accountantPortalAllowlist';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  BadgeCheck,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  Clipboard,
  Clock,
  FileText,
  Edit3,
  History,
  LayoutGrid,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  Trash2,
  Truck,
  UserCircle2,
  UserPlus,
  Users,
  Wallet,
  XCircle,
  Package,
  ChevronDown,
  TrendingUp,
  DollarSign,
  Activity,
  IndianRupee,
  Weight
} from 'lucide-react';
import LocalDeliveryBookings from './shared/LocalDeliveryBookings';

const PUNJAB_CITIES = [
  'lahore',
  'rawalpindi',
  'faisalabad',
  'multan',
  'gujranwala',
  'sialkot',
  'bahawalpur',
  'sargodha',
  'gujrat',
  'okara',
  'sahiwal',
  'jhelum',
  'sheikhupura',
  'kasur',
  'chakwal',
  'attock',
  'dera ghazi khan',
  'bahawalnagar',
  'rahim yar khan',
  'khushab',
  'mandi bahauddin'
];
const SINDH_CITIES = [
  'karachi',
  'hyderabad',
  'sukkur',
  'larkana',
  'mirpurkhas',
  'nawabshah',
  'shaheed benazirabad',
  'khairpur',
  'jacobabad',
  'thatta'
];
const KPK_CITIES = [
  'peshawar',
  'mardan',
  'swat',
  'abbottabad',
  'mansehra',
  'swabi',
  'kohat',
  'bannu',
  'dera ismail khan',
  'charsadda',
  'nowshera',
  'dir',
  'chitral'
];
const BALOCHISTAN_CITIES = [
  'quetta',
  'gwadar',
  'khuzdar',
  'turbat',
  'chaman',
  'hub',
  'sibbi',
  'zhob'
];

const normalizeCityName = (value?: string | null) =>
  (value || '').trim().toLowerCase();

const getProvinceFromCity = (city?: string | null) => {
  const normalized = normalizeCityName(city);
  if (!normalized) return 'other';
  if (PUNJAB_CITIES.includes(normalized)) return 'punjab';
  if (SINDH_CITIES.includes(normalized)) return 'sindh';
  if (KPK_CITIES.includes(normalized)) return 'kpk';
  if (BALOCHISTAN_CITIES.includes(normalized)) return 'balochistan';
  return 'other';
};

const buildEmptyStatusCounts = () =>
  STATUS_OPTIONS.reduce(
    (acc, item) => {
      acc[item.key] = 0;
      return acc;
    },
    {} as Record<BookingStatusKey, number>
  );

const EMPTY_BOOKINGS: Booking[] = [];
const EMPTY_RIDERS: RiderApplication[] = [];
const EMPTY_COD_ACCOUNTS: CodAccountRequest[] = [];
const EMPTY_FUND_REQUESTS: FundRequest[] = [];
const EMPTY_PAYOUT_REQUESTS: PayoutRequest[] = [];
const EMPTY_COMPLAINTS: MerchantFeedback[] = [];

let qrCodeModulePromise: Promise<typeof import('qrcode')> | null = null;

const getQRCodeModule = async () => {
  if (!qrCodeModulePromise) {
    qrCodeModulePromise = import('qrcode');
  }
  return qrCodeModulePromise;
};

export function Admin() {
  const location = useLocation();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [activePanel, setActivePanel] = useState<
    | 'bookings'
    | 'local-delivery'
    | 'cod'
    | 'slips'
    | 'complaints'
    | 'riders'
    | 'receipts'
    | 'rider-history'
    | 'franchise'
    | 'security'
  >('cod');
  const [codAccounts, setCodAccounts] = useState<CodAccountRequest[]>([]);
  const [codStatusFilter, setCodStatusFilter] = useState<string>('all');
  const [codCityFilter, setCodCityFilter] = useState<string>('all');
  const [codProvinceFilter, setCodProvinceFilter] = useState<
    'all' | 'punjab' | 'sindh' | 'kpk' | 'balochistan'
  >('all');
  const [codQuery, setCodQuery] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );
  const [parcelStatusFilter, setParcelStatusFilter] = useState('all');
  const [parcelQuery, setParcelQuery] = useState('');
  const [parcelFrom, setParcelFrom] = useState('');
  const [parcelTo, setParcelTo] = useState('');
  const [slipTab, setSlipTab] = useState<'cod' | 'non-cod'>('cod');
  const [slipQuery, setSlipQuery] = useState('');
  const [receiptQuery, setReceiptQuery] = useState('');
  const [complaintsQuery, setComplaintsQuery] = useState('');
  const [riderQuery, setRiderQuery] = useState('');
  const [riderStatusFilter, setRiderStatusFilter] = useState('all');
  const [riderCityFilter, setRiderCityFilter] = useState('all');
  const [riderProvinceFilter, setRiderProvinceFilter] = useState<
    'all' | 'punjab' | 'sindh' | 'kpk' | 'balochistan'
  >('all');
  const [riders, setRiders] = useState<RiderApplication[]>([]);
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([]);
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);
  const [complaints, setComplaints] = useState<MerchantFeedback[]>([]);
  const [franchiseApplications, setFranchiseApplications] = useState<FranchiseApplication[]>([]);
  const [franchiseStatusFilter, setFranchiseStatusFilter] = useState<string>('all');
  const [franchiseCityFilter, setFranchiseCityFilter] = useState<string>('all');
  const [franchiseQuery, setFranchiseQuery] = useState('');
  const [franchiseLoadError, setFranchiseLoadError] = useState('');
  const [expandedFranchiseId, setExpandedFranchiseId] = useState<string | null>(null);
  const [manualTransactions, setManualTransactions] = useState<
    Record<
      string,
      {
        id: string;
        type: 'deposit' | 'cod' | 'charge' | 'withdrawal';
        amount: number;
        date: string;
        status: string;
        notes: string;
      }[]
    >
  >({});
  const [adminActivity, setAdminActivity] = useState<
    Record<string, { title: string; detail?: string; date: string }[]>
  >({});
  const [bookingsLoadError, setBookingsLoadError] = useState('');
  const [codAccountsLoadError, setCodAccountsLoadError] = useState('');
  const [fundRequestsLoadError, setFundRequestsLoadError] = useState('');
  const [payoutRequestsLoadError, setPayoutRequestsLoadError] = useState('');
  const [complaintsLoadError, setComplaintsLoadError] = useState('');
  const [ridersLoadError, setRidersLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isDeletingMerchantParcels, setIsDeletingMerchantParcels] =
    useState(false);
  const [liveNotifications, setLiveNotifications] = useState<
    {
      id: string;
      type: 'booking' | 'fund' | 'payout';
      title: string;
      detail: string;
      accountId?: string;
      trackingId?: string;
      requestId?: string;
    }[]
  >([]);
  const provinceParam = useMemo(() => {
    const param = new URLSearchParams(location.search).get('province');
    if (
      param === 'punjab' ||
      param === 'sindh' ||
      param === 'kpk' ||
      param === 'balochistan'
    ) {
      return param;
    }
    return null;
  }, [location.search]);
  const [highlightedAccounts, setHighlightedAccounts] = useState<
    Record<string, number>
  >({});
  const bookingIdsRef = useRef<Set<string>>(new Set());
  const fundIdsRef = useRef<Set<string>>(new Set());
  const payoutIdsRef = useRef<Set<string>>(new Set());
  const bookingsInitializedRef = useRef(false);
  const fundsInitializedRef = useRef(false);
  const payoutsInitializedRef = useRef(false);
  const dismissedNotificationsRef = useRef<Set<string>>(new Set());
  const [authReady, setAuthReady] = useState(() => !!auth.currentUser);
  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [portalAccess, setPortalAccess] = useState<AdminPortalAccess>(
    EMPTY_ADMIN_PORTAL_ACCESS
  );
  const [portalAccessReady, setPortalAccessReady] = useState(false);
  const [portalCredentials, setPortalCredentials] = useState<PortalCredentialDoc[]>([]);
  const [securityRole, setSecurityRole] = useState<PortalRole>('manager');
  const [securityQuery, setSecurityQuery] = useState('');
  const [securityDrafts, setSecurityDrafts] = useState<
    Record<
      string,
      {
        email: string;
        password: string;
        showPassword: boolean;
        saving: boolean;
        lastSetPassword?: string;
        lastError?: string;
        lastSavedAt?: string;
      }
    >
  >({});
  const firebaseProjectId =
    (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) || '';
  const firebaseFunctionsRegion =
    (import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION as string | undefined) ||
    'us-central1';
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description?: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);
  const isOwnerPortal = portalAccess.kind === 'owner';
  const isCodPanel = activePanel === 'cod';
  const isBookingsPanel = activePanel === 'bookings';
  const isLocalDeliveryPanel = activePanel === 'local-delivery';
  const isSlipsPanel = activePanel === 'slips';
  const isComplaintsPanel = activePanel === 'complaints';
  const isRidersPanel = activePanel === 'riders';
  const isReceiptsPanel = activePanel === 'receipts';
  const isRiderHistoryPanel = activePanel === 'rider-history';
  const isFranchisePanel = activePanel === 'franchise';
  const visiblePanels = [
    { key: 'cod', label: 'COD Accounts', mobileLabel: 'COD', icon: Users },
    {
      key: 'bookings',
      label: 'Non COD',
      mobileLabel: 'Non COD',
      icon: Truck
    },
    {
      key: 'local-delivery',
      label: 'Local Delivery',
      mobileLabel: 'Local',
      icon: Truck
    },
    { key: 'riders', label: 'Riders', mobileLabel: 'Riders', icon: UserCircle2 },
    { key: 'franchise', label: 'Franchise Applications', mobileLabel: 'Franchise', icon: Building2 },
    {
      key: 'receipts',
      label: 'Delivery Receipts',
      mobileLabel: 'Receipts',
      icon: FileText
    },
    {
      key: 'slips',
      label: 'Booking Slip',
      mobileLabel: 'Slips',
      icon: FileText
    },
    {
      key: 'complaints',
      label: 'Complaints',
      mobileLabel: 'Complaints',
      icon: MessageSquare
    },
    {
      key: 'rider-history',
      label: 'Rider History',
      mobileLabel: 'History',
      icon: History
    },
    ...(isOwnerPortal
      ? [{ key: 'security', label: 'Security', mobileLabel: 'Security', icon: Lock }]
      : [])
  ];
  const portalCredentialMap = useMemo(() => {
    const map = new Map<string, PortalCredentialDoc>();
    portalCredentials.forEach((item) => {
      map.set(`${item.role}_${normalizePortalCity(item.city)}`, item);
    });
    return map;
  }, [portalCredentials]);

  useEffect(() => {
    if (!isOwnerPortal) return;
    const unsubscribe = subscribePortalCredentials(
      (items) => {
        setPortalCredentials(items);
      },
      (error) => {
        console.error('[Security] portalCredentials subscribe failed', error);
      }
    );
    return () => {
      unsubscribe();
    };
  }, [isOwnerPortal]);
  const needsBookings = true;
  const needsRiders = true;
  const needsCodAccounts = true;
  const deferredBookings = useDeferredValue(bookings);
  const deferredCodAccounts = useDeferredValue(codAccounts);
  const deferredRiders = useDeferredValue(riders);
  const deferredFundRequests = useDeferredValue(fundRequests);
  const deferredPayoutRequests = useDeferredValue(payoutRequests);
  const deferredComplaints = useDeferredValue(complaints);
  const bookingData = needsBookings ? deferredBookings : EMPTY_BOOKINGS;
  const codAccountData = isCodPanel ? deferredCodAccounts : EMPTY_COD_ACCOUNTS;
  const riderData = needsRiders ? deferredRiders : EMPTY_RIDERS;
  const fundRequestData = isCodPanel
    ? deferredFundRequests
    : EMPTY_FUND_REQUESTS;
  const payoutRequestData = isCodPanel
    ? deferredPayoutRequests
    : EMPTY_PAYOUT_REQUESTS;
  const complaintData = isComplaintsPanel
    ? deferredComplaints
    : EMPTY_COMPLAINTS;

  const codStatusOptions: { key: CodAccountStatus; label: string }[] = [
    { key: 'pending', label: 'Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'suspended', label: 'Suspended' },
    { key: 'rejected', label: 'Rejected' }
  ];
  const riderStatusOptions: { key: RiderStatus; label: string }[] = [
    { key: 'pending', label: 'Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'suspended', label: 'Suspended' },
    { key: 'rejected', label: 'Rejected' }
  ];
  const codStatusBadge: Record<CodAccountStatus, string> = {
    pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
    approved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
    suspended: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/70',
    rejected: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70'
  };
  const riderStatusBadge: Record<RiderStatus, string> = {
    pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
    approved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
    suspended: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/70',
    rejected: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70'
  };
  const planBadgeClass = (planName: string) => {
    const base =
      'inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold text-white shadow-sm';
    switch (planName.toLowerCase()) {
      case 'silver':
        return `${base} bg-gradient-to-r from-slate-700 to-slate-900`;
      case 'gold':
        return `${base} bg-gradient-to-r from-amber-400 to-orange-500`;
      case 'diamond':
        return `${base} bg-gradient-to-r from-sky-500 to-blue-600`;
      case 'executive':
        return `${base} bg-gradient-to-r from-rose-500 to-red-600`;
      default:
        return `${base} bg-gradient-to-r from-slate-500 to-slate-700`;
    }
  };
  const complaintPriorityBadge = (priority: MerchantFeedback['priority']) => {
    switch (priority) {
      case 'high':
        return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70';
      case 'low':
        return 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/70';
      default:
        return 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70';
    }
  };
  const formatAmount = (value: number) =>
    value.toLocaleString('en-PK', { maximumFractionDigits: 0 });
  const formatDateTime = (value: string) => {
    if (!value) return '-';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '-';
    return `${formatDate(value)} ${formatTime(value)}`;
  };
  const summarizeRiderStats = (
    stats?: { total: number; byStatus: Record<BookingStatusKey, number> }
  ) => {
    const base = buildEmptyStatusCounts();
    const byStatus = stats?.byStatus ? { ...base, ...stats.byStatus } : base;
    const delivered = (byStatus.delivered || 0) + (byStatus.payment_received || 0);
    const inTransit =
      (byStatus.confirmed || 0) +
      (byStatus.in_transit || 0) +
      (byStatus.out_for_delivery || 0);
    const pending = byStatus.pending || 0;
    const rejected = byStatus.delivery_rejected || 0;
    return {
      total: stats?.total ?? 0,
      delivered,
      inTransit,
      pending,
      rejected
    };
  };
  const getNotificationKey = (
    notice: Partial<typeof liveNotifications[number]>
  ) => {
    if (notice.type === 'booking' && notice.trackingId) {
      return `booking:${notice.trackingId}`;
    }
    if (
      (notice.type === 'fund' || notice.type === 'payout') &&
      notice.requestId
    ) {
      return `${notice.type}:${notice.requestId}`;
    }
    return '';
  };
  const persistDismissedNotifications = (items: Set<string>) => {
    try {
      localStorage.setItem(
        'bearfast_admin_dismissed_notifications',
        JSON.stringify([...items])
      );
    } catch {
      // ignore storage errors
    }
  };
  const markNotificationDismissed = (
    notice: Partial<typeof liveNotifications[number]>
  ) => {
    const key = getNotificationKey(notice);
    if (!key) return;
    const next = dismissedNotificationsRef.current;
    if (next.has(key)) return;
    next.add(key);
    persistDismissedNotifications(next);
  };
  const dismissNotification = (notice: typeof liveNotifications[number]) => {
    markNotificationDismissed(notice);
    setLiveNotifications((prev) => prev.filter((item) => item.id !== notice.id));
  };
  const addNotification = (next: Omit<typeof liveNotifications[number], 'id'>) => {
    const key = getNotificationKey(next);
    if (key && dismissedNotificationsRef.current.has(key)) {
      return;
    }
    const entry = { ...next, id: `${Date.now()}-${Math.random()}` };
    setLiveNotifications((prev) => {
      if (key && prev.some((item) => getNotificationKey(item) === key)) {
        return prev;
      }
      return [entry, ...prev].slice(0, 6);
    });
  };
  const flashAccount = (accountId?: string | null) => {
    if (!accountId) return;
    setHighlightedAccounts((prev) => ({
      ...prev,
      [accountId]: Date.now() + 30000
    }));
  };
  const isHighlighted = (accountId?: string | null) =>
    Boolean(accountId && highlightedAccounts[accountId]);
  const maskValue = (value: string, keepStart = 2, keepEnd = 2) => {
    if (!value) return '-';
    if (value.length <= keepStart + keepEnd + 2) return value;
    const start = value.slice(0, keepStart);
    const end = value.slice(-keepEnd);
    return `${start}${'•'.repeat(Math.max(4, value.length - keepStart - keepEnd))}${end}`;
  };
  const statusLabel = (status: CodAccountStatus) => {
    if (status === 'approved') return 'Approved';
    if (status === 'pending') return 'Pending';
    if (status === 'suspended') return 'Suspended';
    if (status === 'rejected') return 'Rejected';
    return status;
  };
  const normalizeCity = (value?: string | null) =>
    (value || '').trim().toLowerCase();
  const buildSparklinePoints = (series: number[], height = 36) => {
    if (!series.length) return '';
    const max = Math.max(...series, 1);
    return series
      .map((value, index) => {
        const x = series.length === 1 ? 0 : (index / (series.length - 1)) * 100;
        const y = height - (value / max) * height;
        return `${x},${y}`;
      })
      .join(' ');
  };
  const getDisplayWalletBalance = (account: CodAccountRequest | null) => {
    if (!account) return 0;
    const planTotal = Number.isFinite(account.planTotal) ? account.planTotal : 0;
    const baseBalance = Math.max(0, planTotal - CARD_FEE);
    const hasWallet =
      typeof account.walletBalance === 'number' &&
      !Number.isNaN(account.walletBalance);
    if (!hasWallet) return baseBalance;
    if (account.walletBalance === planTotal && planTotal > CARD_FEE) {
      return baseBalance;
    }
    return account.walletBalance;
  };

  const serviceRates: Record<
    string,
    { baseHalf: number; baseOne: number; additionalPerKg: number }
  > = {
    'super-flash': { baseHalf: 400, baseOne: 560, additionalPerKg: 400 },
    overnight: { baseHalf: 320, baseOne: 460, additionalPerKg: 300 },
    '3-7-day': { baseHalf: 220, baseOne: 360, additionalPerKg: 200 },
    'next-day': { baseHalf: 150, baseOne: 260, additionalPerKg: 150 }
  };
  const buildBarcodeSvg = (value: string) => {
    const cleanValue = value.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
    const bars: string[] = [];
    let x = 0;
    const height = 54;
    const gap = 1;
    const bar = (w: number) => {
      bars.push(
        `<rect x="${x}" y="0" width="${w}" height="${height}" fill="#0f172a" />`
      );
      x += w + gap;
    };
    const space = (w: number) => {
      x += w + gap;
    };
    bar(3);
    cleanValue.split('').forEach((char) => {
      const bits = char.charCodeAt(0).toString(2).padStart(7, '0');
      bits.split('').forEach((bit) => {
        if (bit === '1') {
          bar(2);
        } else {
          space(2);
        }
      });
      space(2);
    });
    bar(3);
    const width = Math.max(180, x);
    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${bars.join(
      ''
    )}</svg>`;
  };

  const buildBookingLabelPayload = (booking: Booking) => {
    // Simplified QR payload: only tracking ID for easier scanning
    const envBase =
      (import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined) || '';
    const baseUrl = envBase.trim()
      ? envBase.trim().replace(/\/+$/, '')
      : window.location.origin;
    return `${baseUrl}/label?tracking=${booking.trackingId}`;
  };

  const buildSlipHtml = (
    booking: Booking,
    trackingQrImage?: string,
    parcelCodeQrImage?: string
  ) => {
    const baseUrl = window.location.origin;
    const logoUrl = `${baseUrl}/WhatsApp%20Image%202026-02-20%20at%203.09.46%20PM.jpeg`;
    const datetimeValue = new Date(booking.createdAt).toLocaleString('en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
    const shipperName =
      booking.merchantName || booking.senderName || 'Bear Fast Couriers';
    const shipperPhone = booking.senderPhone || '-';
    const shipperAddress = booking.senderAddress || 'BEAR FAST COURIERS';
    const consigneeName = booking.receiverName || '-';
    const consigneePhone = booking.receiverPhone || '-';
    const consigneeAddress = booking.receiverAddress || '-';
    const paymentMode =
      Number(booking.codAmount || 0) > 0 || isCodBooking(booking) ? 'COD' : 'Cash';
    const collectionAmount = booking.codAmount
      ? `Rs. ${booking.codAmount}`
      : 'Rs. 0';
    const trackingQrHtml = trackingQrImage
      ? `<img src="${trackingQrImage}" alt="Shipment QR" />`
      : `<div class="qr-placeholder">QR</div>`;
    const parcelCodeQrHtml = booking.parcelCode
      ? parcelCodeQrImage
        ? `<img src="${parcelCodeQrImage}" alt="Parcel Code QR" />`
        : `<div class="qr-placeholder">QR</div>`
      : `<div class="qr-placeholder">-</div>`;
    const barcodeSvg = buildBarcodeSvg(booking.trackingId);
    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Booking Slip</title>
    <style>
      * { box-sizing: border-box; }
      :root {
        --navy: #0b1526;
        --teal: #0ea5a4;
        --sky: #e0f2fe;
        --card: #f8fafc;
        --line: #e2e8f0;
      }
      body { margin: 0; font-family: "Garamond", "EB Garamond", "Times New Roman", serif; background: radial-gradient(circle at top, #f8fafc 0%, #e2e8f0 45%, #e0f2fe 100%); color: var(--navy); }
      @page { size: A4; margin: 12mm; }
      .page { padding: 20px; }
      .label {
        background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
        border: 1px solid var(--line);
        border-radius: 20px;
        padding: 22px;
        max-width: 1040px;
        margin: 0 auto;
        box-shadow: 0 18px 40px rgba(15, 23, 42, 0.15), 0 2px 6px rgba(15, 23, 42, 0.08);
      }
      .glass {
        background: rgba(248, 250, 252, 0.72);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 16px;
        box-shadow: 0 14px 28px rgba(15, 23, 42, 0.12);
      }
      .header-row { display: grid; grid-template-columns: 1.2fr 1.6fr 0.7fr; gap: 16px; align-items: center; }
      .logo { display: flex; align-items: center; gap: 14px; }
      .logo img { height: 112px; width: auto; object-fit: contain; image-rendering: -webkit-optimize-contrast; filter: drop-shadow(0 6px 14px rgba(15,23,42,0.18)); }
      .brand { font-size: 13px; color: #334155; font-weight: 600; letter-spacing: 0.02em; }
      .brand-title { font-size: 20px; font-weight: 700; color: var(--navy); }
      .barcode-wrap { padding: 12px 14px; }
      .barcode-text { text-align: center; font-size: 13px; font-weight: 700; letter-spacing: 0.12em; margin-top: 6px; color: var(--navy); }
      .qr { display: flex; align-items: center; justify-content: center; padding: 10px; border-radius: 16px; }
      .qr img { width: 140px; height: 140px; }
      .qr-stack { display: grid; gap: 8px; }
      .qr-card { text-align: center; padding: 8px; border-radius: 12px; background: #f8fafc; border: 1px solid var(--line); }
      .qr-card img { width: 124px; height: 124px; }
      .qr-label { font-size: 10px; color: #475569; text-transform: uppercase; letter-spacing: 0.1em; margin-top: 6px; font-weight: 700; }
      .qr-placeholder {
        width: 140px; height: 140px; border: 2px dashed #94a3b8; display: flex; align-items: center; justify-content: center; font-weight: 700; color: #94a3b8;
      }
      .section-title {
        font-size: 16px;
        text-transform: uppercase;
        letter-spacing: 0.18em;
        color: var(--navy);
        font-weight: 700;
        margin-bottom: 10px;
      }
      h3.section-title { margin: 0 0 10px; }
      .card {
        padding: 16px 18px;
        border-radius: 18px;
        background: var(--card);
        border: 1px solid var(--line);
        box-shadow: 0 14px 30px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06);
      }
      .info-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; }
      .info-item { padding: 8px 10px; border-radius: 12px; background: linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%); border: 1px solid var(--line); box-shadow: inset 0 1px 0 rgba(255,255,255,0.6); }
      .span-2 { grid-column: span 2; }
      .info-label { font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: 0.12em; }
      .info-value { font-size: 13px; font-weight: 600; margin-top: 4px; color: var(--navy); }
      .split { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .kv { display: grid; grid-template-columns: 120px 1fr; gap: 8px; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
      .kv:last-child { border-bottom: none; }
      .kv-label { font-size: 12px; color: #64748b; font-weight: 600; }
      .kv-value { font-size: 12.5px; color: var(--navy); font-weight: 600; }
      .icon { width: 14px; height: 14px; margin-right: 6px; vertical-align: -2px; }
      .package-grid { display: grid; grid-template-columns: 1.2fr 0.6fr 1.2fr; gap: 10px; }
      .payment {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px;
        background: linear-gradient(90deg, #e0f2fe 0%, #dbeafe 100%);
        border: 1px solid #7dd3fc;
        border-radius: 14px;
        font-weight: 700;
        color: var(--navy);
        box-shadow: 0 10px 22px rgba(14, 165, 233, 0.18);
      }
      .footer-note {
        margin-top: 12px;
        padding: 12px 14px;
        background: #f1f5f9;
        border: 1px solid var(--line);
        border-radius: 12px;
        font-size: 12px;
        color: #475569;
        line-height: 1.6;
      }
      .urdu { font-family: "Jameel Noori Nastaleeq", "Noto Nastaliq Urdu", "Noto Naskh Arabic", serif; font-size: 14px; }
    </style>
  </head>
  <body>
    <div class="page">
      <div class="label">
        <div class="header-row">
          <div class="logo">
            <img src="${logoUrl}" alt="Bear Fast" />
            <div>
              <div class="brand-title">Bear Fast Couriers</div>
              <div class="brand">Printed By: ${escapeHtml(
                booking.merchantName || booking.senderName || 'Bear Fast'
              )}</div>
            </div>
          </div>
          <div class="barcode-wrap glass">
            ${barcodeSvg}
            <div class="barcode-text">${escapeHtml(booking.trackingId)}</div>
          </div>
          <div class="qr glass">
            <div class="qr-stack">
              <div class="qr-card">
                ${trackingQrHtml}
                <div class="qr-label">Tracking QR</div>
              </div>
              <div class="qr-card">
                ${parcelCodeQrHtml}
                <div class="qr-label">Parcel Code QR</div>
              </div>
            </div>
          </div>
        </div>

        <div style="margin-top: 14px;" class="card">
          <h3 class="section-title">Shipment Details</h3>
          <div class="info-grid">
            <div class="info-item span-2">
              <div class="info-label">Service</div>
              <div class="info-value">${escapeHtml(booking.serviceTitle)}</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Shipment Mode</div>
              <div class="info-value">Parcel</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Date / Time</div>
              <div class="info-value">${escapeHtml(datetimeValue)}</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Order ID</div>
              <div class="info-value">${escapeHtml(
                booking.orderId || booking.trackingId
              )}</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Tracking ID</div>
              <div class="info-value">${escapeHtml(booking.trackingId || '-')}</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Parcel QR Serial / Label Code</div>
              <div class="info-value">${escapeHtml(booking.parcelCode || '-')}</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Origin</div>
              <div class="info-value">${escapeHtml(booking.senderCity || '-')}</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Destination</div>
              <div class="info-value">${escapeHtml(booking.receiverCity || '-')}</div>
            </div>
            <div class="info-item span-2">
              <div class="info-label">Business Category</div>
              <div class="info-value">Domestic</div>
            </div>
          </div>
        </div>

        <div style="margin-top: 14px;" class="split">
          <div class="card">
            <h3 class="section-title">Sender Details</h3>
            <div class="kv"><div class="kv-label">Name</div><div class="kv-value">${escapeHtml(shipperName)}</div></div>
            <div class="kv">
              <div class="kv-label">
                <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92V21a1 1 0 0 1-1.09 1 19.86 19.86 0 0 1-8.63-3.07A19.5 19.5 0 0 1 3.07 11.72 19.86 19.86 0 0 1 0 3.09 1 1 0 0 1 1 2h4.09a1 1 0 0 1 1 .75l1 4a1 1 0 0 1-.29.95L5.21 9.29a16 16 0 0 0 9.5 9.5l1.59-1.59a1 1 0 0 1 .95-.29l4 1a1 1 0 0 1 .75 1z"/></svg>
                Phone
              </div>
              <div class="kv-value">${escapeHtml(shipperPhone)}</div>
            </div>
            <div class="kv">
              <div class="kv-label">
                <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>
                Address
              </div>
              <div class="kv-value">${escapeHtml(shipperAddress)}</div>
            </div>
          </div>
          <div class="card">
            <h3 class="section-title">Receiver Details</h3>
            <div class="kv"><div class="kv-label">Name</div><div class="kv-value">${escapeHtml(consigneeName)}</div></div>
            <div class="kv">
              <div class="kv-label">
                <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92V21a1 1 0 0 1-1.09 1 19.86 19.86 0 0 1-8.63-3.07A19.5 19.5 0 0 1 3.07 11.72 19.86 19.86 0 0 1 0 3.09 1 1 0 0 1 1 2h4.09a1 1 0 0 1 1 .75l1 4a1 1 0 0 1-.29.95L5.21 9.29a16 16 0 0 0 9.5 9.5l1.59-1.59a1 1 0 0 1 .95-.29l4 1a1 1 0 0 1 .75 1z"/></svg>
                Phone
              </div>
              <div class="kv-value">${escapeHtml(consigneePhone)}</div>
            </div>
            <div class="kv">
              <div class="kv-label">
                <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>
                Address
              </div>
              <div class="kv-value">${escapeHtml(consigneeAddress)}</div>
            </div>
          </div>
        </div>

        <div style="margin-top: 14px;" class="card">
          <h3 class="section-title">Package Details</h3>
          <div class="package-grid">
            <div class="info-item">
              <div class="info-label">Item Type</div>
              <div class="info-value">${escapeHtml(booking.itemDetail || '-')}</div>
            </div>
            <div class="info-item">
              <div class="info-label">Quantity</div>
              <div class="info-value">${escapeHtml(String(booking.pieces ?? 1))}</div>
            </div>
            <div class="info-item">
              <div class="info-label">Special Instructions</div>
              <div class="info-value">${escapeHtml(booking.specialInstruction || '-')}</div>
            </div>
          </div>
        </div>

        <div style="margin-top: 14px;" class="payment">
          <div>Payment Mode: ${escapeHtml(paymentMode)}</div>
          <div>Collection Amount: ${escapeHtml(collectionAmount)}</div>
        </div>

        <div class="footer-note urdu">
          نوٹ: براہ کرم پارسل وصول کرنے سے پہلے پیکج کی حالت چیک کریں۔ پارسل وصول کرنے کے بعد کمپنی ذمہ دار نہیں ہوگی۔
          <br />
          اہم: اگر پارسل/آرڈر منسوخ ہو تو فوراً کمپنی کو مطلع کریں۔
        </div>
      </div>
    </div>
  </body>
</html>`;
  };

  const handlePrintSlip = async (booking: Booking) => {
    let trackingQrImage = '';
    let parcelCodeQrImage = '';
    try {
      const payload = buildBookingLabelPayload(booking);
      const { default: QRCode } = await getQRCodeModule();
      trackingQrImage = await QRCode.toDataURL(payload, {
        margin: 2,
        width: 480,
        errorCorrectionLevel: 'M'
      });
    } catch {
      trackingQrImage = '';
    }
    if (booking.parcelCode) {
      try {
        const { default: QRCode } = await getQRCodeModule();
        parcelCodeQrImage = await QRCode.toDataURL(booking.parcelCode, {
          margin: 2,
          width: 420,
          errorCorrectionLevel: 'M'
        });
      } catch {
        parcelCodeQrImage = '';
      }
    }
    const html = buildSlipHtml(booking, trackingQrImage, parcelCodeQrImage);
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      window.print();
      return;
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handleDownloadSlip = async (booking: Booking) => {
    let trackingQrImage = '';
    let parcelCodeQrImage = '';
    try {
      const payload = buildBookingLabelPayload(booking);
      const { default: QRCode } = await getQRCodeModule();
      trackingQrImage = await QRCode.toDataURL(payload, {
        margin: 2,
        width: 480,
        errorCorrectionLevel: 'M'
      });
    } catch {
      trackingQrImage = '';
    }
    if (booking.parcelCode) {
      try {
        const { default: QRCode } = await getQRCodeModule();
        parcelCodeQrImage = await QRCode.toDataURL(booking.parcelCode, {
          margin: 2,
          width: 420,
          errorCorrectionLevel: 'M'
        });
      } catch {
        parcelCodeQrImage = '';
      }
    }
    const html = buildSlipHtml(booking, trackingQrImage, parcelCodeQrImage);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `booking-slip-${booking.trackingId}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  const isLocalDeliveryBooking = (booking: Booking) => booking.bookingCategory === 'local_delivery';
  const isCodBookingVisible = (booking: Booking) => isCodBooking(booking) && !isLocalDeliveryBooking(booking);
  const isNonCodBooking = (booking: Booking) => !isCodBooking(booking) && !isLocalDeliveryBooking(booking);
  useEffect(() => {
    let cancelled = false;
    try {
      const raw = localStorage.getItem('bearfast_admin_dismissed_notifications');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          dismissedNotificationsRef.current = new Set(
            parsed.filter((item) => typeof item === 'string')
          );
        }
      }
    } catch {
      // ignore storage errors
    }

    const handleAccess = async (user: User | null) => {
      if (!user || user.isAnonymous) {
        if (!cancelled) {
          setPortalAccess(EMPTY_ADMIN_PORTAL_ACCESS);
          setPortalAccessReady(true);
        }
        return;
      }
      try {
        const access = await loadAdminPortalAccess(user);
        if (!cancelled) {
          setPortalAccess(access);
          setPortalAccessReady(true);
        }
      } catch {
        if (!cancelled) setPortalAccessReady(true);
      }
    };

    // Initial check if user is already here
    if (auth.currentUser) {
      handleAccess(auth.currentUser);
    } else {
      setPortalAccessReady(true);
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (cancelled) return;
      setAuthUser(user);
      setAuthReady(true);
      if (user?.uid !== authUser?.uid) {
        handleAccess(user);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!portalAccessReady) return;
    const allowedKeys = new Set(visiblePanels.map((item) => item.key));
    if (!allowedKeys.has(activePanel)) {
      const fallbackPanel = isOwnerPortal ? 'cod' : 'bookings';
      setActivePanel(fallbackPanel);
    }
  }, [activePanel, isOwnerPortal, portalAccessReady, visiblePanels]);

  useEffect(() => {
    if (!authReady || !authUser || !needsBookings || !portalAccessReady) return;
    const handleItems = (items: Booking[]) => {
      startTransition(() => {
        setBookings(items);
        setBookingsLoadError('');
      });
    };
    const handleError = (error: Error) => {
      console.error('[Admin] bookings subscribe failed', error);
      setBookingsLoadError(
        'Unable to load bookings. Please check Firebase permissions.'
      );
    };
    const unsubscribe = subscribeBookings(handleItems, handleError);
    return () => unsubscribe();
  }, [
    authReady,
    authUser?.uid,
    needsBookings,
    portalAccessReady
  ]);

  useEffect(() => {
    if (!authReady || !authUser || !needsCodAccounts || !portalAccessReady) return;
    const handleItems = (items: CodAccountRequest[]) => {
      startTransition(() => {
        setCodAccounts(items);
        setCodAccountsLoadError('');
      });
    };
    const handleError = (error: Error) => {
      console.error('[Admin] cod accounts subscribe failed', error);
      setCodAccountsLoadError(
        'Unable to load COD accounts. Please check Firebase permissions.'
      );
    };
    const unsubscribe = subscribeCodAccounts(handleItems, handleError);
    return () => unsubscribe();
  }, [
    authReady,
    authUser?.uid,
    needsCodAccounts,
    portalAccessReady
  ]);

  useEffect(() => {
    if (!authReady || !authUser || !needsRiders || !portalAccessReady) return;
    const handleItems = (items: RiderApplication[]) => {
      startTransition(() => {
        setRiders(items);
        setRidersLoadError('');
      });
    };
    const handleError = (error: Error) => {
      console.error('[Admin] riders subscribe failed', error);
      setRidersLoadError(
        'Unable to load riders. Please check Firebase permissions.'
      );
    };
    const unsubscribe = subscribeRiders(handleItems, handleError);
    return () => unsubscribe();
  }, [
    authReady,
    authUser?.uid,
    needsRiders,
    portalAccessReady
  ]);

  useEffect(() => {
    if (!authReady || !authUser || !isCodPanel) return;
    const unsubscribe = subscribeFundRequests((items) => {
      startTransition(() => {
        setFundRequests(items);
        setFundRequestsLoadError('');
      });
    }, (error) => {
      console.error('[Admin] fund requests subscribe failed', error);
      setFundRequestsLoadError(
        'Unable to load fund requests. Please check Firebase permissions.'
      );
    });
    return () => unsubscribe();
  }, [authReady, authUser?.uid, isCodPanel]);

  useEffect(() => {
    if (!authReady || !authUser || !isCodPanel) return;
    const unsubscribe = subscribePayoutRequests((items) => {
      startTransition(() => {
        setPayoutRequests(items);
        setPayoutRequestsLoadError('');
      });
    }, (error) => {
      console.error('[Admin] payout requests subscribe failed', error);
      setPayoutRequestsLoadError(
        'Unable to load payout requests. Please check Firebase permissions.'
      );
    });
    return () => unsubscribe();
  }, [authReady, authUser?.uid, isCodPanel]);

  useEffect(() => {
    if (!authReady || !authUser || !isComplaintsPanel) return;
    const unsubscribe = subscribeMerchantFeedback((items) => {
      startTransition(() => {
        setComplaints(items);
        setComplaintsLoadError('');
      });
    }, (error) => {
      console.error('[Admin] complaints subscribe failed', error);
      setComplaintsLoadError(
        'Unable to load complaints. Please check Firebase permissions.'
      );
    });
    return () => unsubscribe();
  }, [authReady, authUser?.uid, isComplaintsPanel]);

  // Franchise Applications Subscription
  useEffect(() => {
    if (!authReady || !authUser || !isFranchisePanel) return;
    
    const unsubscribe = subscribeFranchiseApplications((applications) => {
      startTransition(() => {
        setFranchiseApplications(applications);
        setFranchiseLoadError('');
      });
    }, (error) => {
      console.error('[Admin] franchise subscribe failed', error);
      setFranchiseLoadError(
        'Unable to load franchise applications. Please check Firebase permissions.'
      );
    });
    
    return () => unsubscribe();
  }, [authReady, authUser?.uid, isFranchisePanel]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'cod') {
      setActivePanel('cod');
    }
    if (params.get('tab') === 'bookings') {
      setActivePanel('bookings');
    }
    if (params.get('tab') === 'local-delivery') {
      setActivePanel('local-delivery');
    }
    if (params.get('tab') === 'slips') {
      setActivePanel('slips');
    }
    if (params.get('tab') === 'complaints') {
      setActivePanel('complaints');
    }
    if (params.get('tab') === 'riders') {
      setActivePanel('riders');
    }
    if (params.get('tab') === 'receipts') {
      setActivePanel('receipts');
    }
    if (params.get('tab') === 'rider-history') {
      setActivePanel('rider-history');
    }
    if (params.get('tab') === 'franchise') {
      setActivePanel('franchise');
    }
    if (params.get('tab') === 'security') {
      setActivePanel('security');
    }
    if (params.get('tab') === 'cod') {
      const province = params.get('province');
      if (
        province === 'punjab' ||
        province === 'sindh' ||
        province === 'kpk' ||
        province === 'balochistan'
      ) {
        setCodProvinceFilter(province);
        setSelectedAccountId(null);
      }
      const status = params.get('status');
      if (
        status === 'all' ||
        status === 'pending' ||
        status === 'approved' ||
        status === 'rejected' ||
        status === 'suspended'
      ) {
        setCodStatusFilter(status);
      }
    }
  }, [location.search]);

  useEffect(() => {
    if (Object.keys(highlightedAccounts).length === 0) return;
    const timer = window.setInterval(() => {
      setHighlightedAccounts((prev) => {
        const now = Date.now();
        const next: Record<string, number> = {};
        Object.entries(prev).forEach(([id, expires]) => {
          if (expires > now) next[id] = expires;
        });
        return next;
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [highlightedAccounts]);

  const counts = useMemo(() => {
    const baseBookings = bookingData.filter((booking) => isNonCodBooking(booking));
    const base: Record<string, number> = {
      all: baseBookings.length
    };
    STATUS_OPTIONS.forEach((status) => {
      base[status.key] = baseBookings.filter(
        (booking) => booking.status === status.key
      ).length;
    });
    return base;
  }, [bookingData]);

  const codCounts = useMemo(() => {
    const base: Record<string, number> = {
      all: codAccountData.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      suspended: 0
    };
    codAccountData.forEach((account) => {
      base[account.status] = (base[account.status] || 0) + 1;
    });
    return base;
  }, [codAccountData]);

  const codProvinceCounts = useMemo(() => {
    const base = {
      punjab: 0,
      sindh: 0,
      kpk: 0,
      balochistan: 0
    };
    codAccountData.forEach((account) => {
      const province = getProvinceFromCity(account.city);
      if (province === 'punjab') base.punjab += 1;
      if (province === 'sindh') base.sindh += 1;
      if (province === 'kpk') base.kpk += 1;
      if (province === 'balochistan') base.balochistan += 1;
    });
    return base;
  }, [codAccountData]);

  const codProvincePendingCounts = useMemo(() => {
    const base = {
      punjab: 0,
      sindh: 0,
      kpk: 0,
      balochistan: 0
    };
    codAccountData.forEach((account) => {
      if (account.status !== 'pending') return;
      const province = getProvinceFromCity(account.city);
      if (province === 'punjab') base.punjab += 1;
      if (province === 'sindh') base.sindh += 1;
      if (province === 'kpk') base.kpk += 1;
      if (province === 'balochistan') base.balochistan += 1;
    });
    return base;
  }, [codAccountData]);

  const riderCounts = useMemo(() => {
    const base: Record<string, number> = {
      all: riderData.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      suspended: 0
    };
    riderData.forEach((rider) => {
      base[rider.status] = (base[rider.status] || 0) + 1;
    });
    return base;
  }, [riderData]);

  const riderProvinceCounts = useMemo(() => {
    const base = {
      punjab: 0,
      sindh: 0,
      kpk: 0,
      balochistan: 0
    };
    riderData.forEach((rider) => {
      const province = getProvinceFromCity(rider.city);
      if (province === 'punjab') base.punjab += 1;
      if (province === 'sindh') base.sindh += 1;
      if (province === 'kpk') base.kpk += 1;
      if (province === 'balochistan') base.balochistan += 1;
    });
    return base;
  }, [riderData]);

  const filtered = useMemo(() => {
    return bookingData.filter((booking) => {
      if (!isNonCodBooking(booking)) return false;
      const matchStatus =
        statusFilter === 'all' ? true : booking.status === statusFilter;
      const matchQuery = query.trim()
        ? booking.trackingId.toLowerCase().includes(query.trim().toLowerCase())
        : true;
      return matchStatus && matchQuery;
    });
  }, [bookingData, statusFilter, query]);

  const slipBaseBookings = useMemo(
    () =>
      slipTab === 'cod'
        ? bookingData.filter((booking) => isCodBooking(booking))
        : bookingData.filter((booking) => isNonCodBooking(booking)),
    [bookingData, slipTab]
  );

  const slipFiltered = useMemo(() => {
    const base = slipBaseBookings;
    const search = slipQuery.trim().toLowerCase();
    if (!search) return base;
    return base.filter((booking) => {
      const haystack = [
        booking.trackingId,
        booking.senderName,
        booking.senderPhone,
        booking.receiverName,
        booking.receiverPhone,
        booking.senderCity,
        booking.receiverCity,
        booking.merchantName,
        booking.merchantEmail,
        booking.orderId,
        booking.referenceNo
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(search);
    });
  }, [slipBaseBookings, slipQuery]);

  const deliveryReceiptBase = useMemo(
    () =>
      bookingData.filter(
        (booking) =>
          booking.assignedRiderId &&
          (booking.status === 'delivered' || booking.status === 'payment_received')
      ),
    [bookingData]
  );

  const deliveryReceipts = useMemo(() => {
    const base = deliveryReceiptBase;
    const search = receiptQuery.trim().toLowerCase();
    const filteredBase = search
      ? base.filter((booking) => {
          const haystack = [
            booking.trackingId,
            booking.senderName,
            booking.senderPhone,
            booking.receiverName,
            booking.receiverPhone,
            booking.senderCity,
            booking.receiverCity,
            booking.assignedRiderName,
            booking.assignedRiderId,
            booking.assignedRiderCity
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(search);
        })
      : base;
    return filteredBase.sort((a, b) => {
      const aTime = new Date(
        a.statusHistory[a.statusHistory.length - 1]?.at || a.createdAt
      ).getTime();
      const bTime = new Date(
        b.statusHistory[b.statusHistory.length - 1]?.at || b.createdAt
      ).getTime();
      return bTime - aTime;
    });
  }, [deliveryReceiptBase, receiptQuery]);

  const filteredCodAccounts = useMemo(() => {
    return codAccountData.filter((account) => {
      const matchStatus =
        codStatusFilter === 'all' ? true : account.status === codStatusFilter;
      const normalizedCity = normalizeCityName(account.city);
      const cityFilter = normalizeCityName(codCityFilter);
      const matchCity =
        codCityFilter === 'all' ? true : normalizedCity === cityFilter;
      const matchProvince =
        codProvinceFilter === 'all'
          ? true
          : getProvinceFromCity(account.city) === codProvinceFilter;
      const search = codQuery.trim().toLowerCase();
      const matchQuery = search
        ? account.companyName.toLowerCase().includes(search) ||
          account.contactName.toLowerCase().includes(search) ||
          account.email.toLowerCase().includes(search) ||
          account.phone.toLowerCase().includes(search) ||
          account.id.toLowerCase().includes(search)
        : true;
      const provinceOk = codCityFilter === 'all' ? matchProvince : true;
      return matchStatus && provinceOk && matchCity && matchQuery;
    });
  }, [codAccountData, codStatusFilter, codCityFilter, codQuery, codProvinceFilter]);

  const riderCityOptions = useMemo(() => {
    const cities = new Set<string>();
    riderData.forEach((rider) => {
      if (rider.city) cities.add(rider.city);
    });
    return Array.from(cities).sort();
  }, [riderData]);

  const filteredRiders = useMemo(() => {
    return riderData.filter((rider) => {
      const matchStatus =
        riderStatusFilter === 'all' ? true : rider.status === riderStatusFilter;
      const matchCity =
        riderCityFilter === 'all' ? true : rider.city === riderCityFilter;
      const matchProvince =
        riderProvinceFilter === 'all'
          ? true
          : getProvinceFromCity(rider.city) === riderProvinceFilter;
      const search = riderQuery.trim().toLowerCase();
      const matchQuery = search
        ? [
            rider.fullName,
            rider.fatherName,
            rider.cnic,
            rider.mobile,
            rider.email,
            rider.city,
            rider.area
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(search)
        : true;
      const provinceOk = riderCityFilter === 'all' ? matchProvince : true;
      return matchStatus && provinceOk && matchCity && matchQuery;
    });
  }, [riderData, riderStatusFilter, riderCityFilter, riderQuery, riderProvinceFilter]);

  const riderStats = useMemo(() => {
    const stats: Record<
      string,
      { total: number; byStatus: Record<BookingStatusKey, number> }
    > = {};
    bookingData.forEach((booking) => {
      if (!booking.assignedRiderId) return;
      if (!stats[booking.assignedRiderId]) {
        stats[booking.assignedRiderId] = {
          total: 0,
          byStatus: buildEmptyStatusCounts()
        };
      }
      const bucket = stats[booking.assignedRiderId];
      bucket.total += 1;
      bucket.byStatus[booking.status] =
        (bucket.byStatus[booking.status] || 0) + 1;
    });
    return stats;
  }, [bookingData]);

  const riderBookingMap = useMemo(() => {
    const map = new Map<string, Booking[]>();
    bookingData.forEach((booking) => {
      if (!booking.assignedRiderId) return;
      if (!map.has(booking.assignedRiderId)) {
        map.set(booking.assignedRiderId, []);
      }
      map.get(booking.assignedRiderId)?.push(booking);
    });
    map.forEach((items) => {
      items.sort((a, b) => {
        const aTime = new Date(a.createdAt).getTime();
        const bTime = new Date(b.createdAt).getTime();
        return bTime - aTime;
      });
    });
    return map;
  }, [bookingData]);

  const riderHistorySummary = useMemo(() => {
    const totals = {
      assigned: 0,
      delivered: 0,
      inTransit: 0,
      pending: 0,
      rejected: 0
    };
    Object.values(riderStats).forEach((stats) => {
      const summary = summarizeRiderStats(stats);
      totals.assigned += summary.total;
      totals.delivered += summary.delivered;
      totals.inTransit += summary.inTransit;
      totals.pending += summary.pending;
      totals.rejected += summary.rejected;
    });
    return totals;
  }, [riderStats]);

  const riderHistoryRows = useMemo(() => {
    return filteredRiders.map((rider) => {
      const stats = rider.authUid ? riderStats[rider.authUid] : undefined;
      const summary = summarizeRiderStats(stats);
      const lastAssigned = rider.authUid
        ? riderBookingMap.get(rider.authUid)?.[0]?.createdAt
        : undefined;
      return { rider, summary, lastAssigned };
    });
  }, [filteredRiders, riderStats, riderBookingMap]);

  const approvedActiveRiders = useMemo(
    () =>
      riderData.filter((rider) => rider.status === 'approved' && rider.authUid),
    [riderData]
  );

  const riderLookup = useMemo(() => {
    const map = new Map<string, RiderApplication>();
    approvedActiveRiders.forEach((rider) => {
      if (rider.authUid) {
        map.set(rider.authUid, rider);
      }
    });
    return map;
  }, [approvedActiveRiders]);

  const totalCodBalance = useMemo(() => {
    return codAccountData.reduce((sum, account) => {
      const planTotal = Number.isFinite(account.planTotal) ? account.planTotal : 0;
      const fallback = Math.max(0, planTotal - CARD_FEE);
      const wallet =
        typeof account.walletBalance === 'number' && !Number.isNaN(account.walletBalance)
          ? account.walletBalance
          : fallback;
      return sum + wallet;
    }, 0);
  }, [codAccountData]);

  const codBookingMap = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        delivered: number;
        pending: number;
        totalCharge: number;
        codTotal: number;
        services: Record<string, number>;
        lastBooking?: string;
      }
    >();
    bookingData.forEach((booking) => {
      if (!isCodBooking(booking)) return;
      const key =
        booking.merchantId ||
        (booking.merchantEmail ? booking.merchantEmail.toLowerCase() : '');
      if (!key) return;
      const current =
        map.get(key) || {
          total: 0,
          delivered: 0,
          pending: 0,
          totalCharge: 0,
          codTotal: 0,
          services: {}
        };
      current.total += 1;
      if (booking.status === 'delivered') {
        current.delivered += 1;
      }
      if (booking.status === 'pending') {
        current.pending += 1;
      }
      current.totalCharge += booking.shippingCharge || 0;
      const codValue = Number(booking.codAmount || 0);
      if (!Number.isNaN(codValue)) {
        current.codTotal += codValue;
      }
      const serviceKey = booking.serviceTitle || booking.serviceType || 'Other';
      current.services[serviceKey] =
        (current.services[serviceKey] || 0) + 1;
      if (!current.lastBooking) {
        current.lastBooking = booking.createdAt;
      } else if (new Date(booking.createdAt) > new Date(current.lastBooking)) {
        current.lastBooking = booking.createdAt;
      }
      map.set(key, current);
    });
    return map;
  }, [bookingData]);

  const selectedAccount = useMemo(() => {
    if (!selectedAccountId) return null;
    return (
      deferredCodAccounts.find((account) => account.id === selectedAccountId) ??
      null
    );
  }, [deferredCodAccounts, selectedAccountId]);

  useEffect(() => {
    if (!isCodPanel) return;
    if (selectedAccountId && !selectedAccount) {
      setSelectedAccountId(null);
    }
  }, [isCodPanel, selectedAccountId, selectedAccount]);

  const selectedBookings = useMemo(() => {
    if (!selectedAccount) return [];
    const email = selectedAccount.email?.toLowerCase().trim();
    return bookingData.filter((booking) => {
      if (!isCodBooking(booking)) return false;
      if (booking.merchantId && booking.merchantId === selectedAccount.id) {
        return true;
      }
      if (
        email &&
        booking.merchantEmail &&
        booking.merchantEmail.toLowerCase() === email
      ) {
        return true;
      }
      return false;
    });
  }, [bookingData, selectedAccount]);

  const selectedMetrics = useMemo(() => {
    const totalParcels = selectedBookings.length;
    const delivered = selectedBookings.filter(
      (booking) => booking.status === 'delivered'
    ).length;
    const inTransit = selectedBookings.filter(
      (booking) =>
        booking.status === 'in_transit' ||
        booking.status === 'out_for_delivery'
    ).length;
    const returned = selectedBookings.filter(
      (booking) => booking.status === 'delivery_rejected'
    ).length;
    const cancelled = selectedBookings.filter(
      (booking) => booking.status === 'pending'
    ).length;
    const totalCharges = selectedBookings.reduce(
      (sum, booking) => sum + (booking.shippingCharge || 0),
      0
    );
    const totalCodCollected = selectedBookings.reduce((sum, booking) => {
      const value = Number(booking.codAmount || 0);
      if (Number.isNaN(value)) return sum;
      if (booking.status === 'payment_received') {
        return sum + value;
      }
      return sum;
    }, 0);
    const officeSettlementAmount = selectedBookings.reduce((sum, booking) => {
      const value = Number(booking.codAmount || 0);
      if (Number.isNaN(value)) return sum;
      if (booking.status === 'payment_received' && !booking.payoutPaidAt) {
        return sum + value;
      }
      return sum;
    }, 0);
    const paidOutAmount = selectedBookings.reduce((sum, booking) => {
      const value = Number(booking.codAmount || 0);
      if (Number.isNaN(value)) return sum;
      if (booking.payoutPaidAt) {
        return sum + value;
      }
      return sum;
    }, 0);
    const pendingCodAmount = selectedBookings.reduce((sum, booking) => {
      const value = Number(booking.codAmount || 0);
      if (Number.isNaN(value)) return sum;
      if (booking.status === 'payment_received') return sum;
      return sum + value;
    }, 0);
    const pendingPayments = selectedBookings.filter((booking) => {
      const value = Number(booking.codAmount || 0);
      return !Number.isNaN(value) && value > 0 && booking.status !== 'payment_received';
    }).length;
    const lastActivity = selectedBookings
      .map((booking) => booking.createdAt)
      .filter(Boolean)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
    return {
      totalParcels,
      delivered,
      inTransit,
      returned,
      cancelled,
      totalCharges,
      totalCodCollected,
      officeSettlementAmount,
      paidOutAmount,
      pendingCodAmount,
      pendingPayments,
      lastActivity
    };
  }, [selectedBookings]);

  const merchantMonthlySeries = useMemo(() => {
    const items: {
      key: string;
      label: string;
      shipments: number;
      revenue: number;
      cod: number;
    }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${date.getFullYear()}-${date.getMonth() + 1}`;
      const label = date.toLocaleString('en-US', { month: 'short' });
      items.push({ key, label, shipments: 0, revenue: 0, cod: 0 });
    }
    const lookup = new Map(items.map((item) => [item.key, item]));
    selectedBookings.forEach((booking) => {
      const created = new Date(booking.createdAt);
      if (Number.isNaN(created.getTime())) return;
      const key = `${created.getFullYear()}-${created.getMonth() + 1}`;
      const entry = lookup.get(key);
      if (!entry) return;
      entry.shipments += 1;
      entry.revenue += booking.shippingCharge || 0;
      const codValue = Number(booking.codAmount || 0);
      if (!Number.isNaN(codValue)) {
        entry.cod += codValue;
      }
    });
    return items;
  }, [selectedBookings]);

  const merchantTransactions = useMemo(() => {
    if (!selectedAccount) return [];
    const base: {
      id: string;
      type: 'deposit' | 'cod' | 'charge' | 'withdrawal';
      amount: number;
      date: string;
      status: string;
      notes: string;
    }[] = [];
    if (selectedAccount.planTotal) {
      base.push({
        id: `PLAN-${selectedAccount.id}`,
        type: 'deposit',
        amount: selectedAccount.planTotal,
        date: selectedAccount.createdAt,
        status: 'settled',
        notes: `${selectedAccount.planName} plan activation`
      });
    }
    selectedBookings.forEach((booking) => {
      base.push({
        id: `CHG-${booking.trackingId}`,
        type: 'charge',
        amount: booking.shippingCharge || 0,
        date: booking.createdAt,
        status: 'settled',
        notes: 'Shipping charge'
      });
      const codValue = Number(booking.codAmount || 0);
      if (!Number.isNaN(codValue) && codValue > 0) {
        base.push({
          id: `COD-${booking.trackingId}`,
          type: 'cod',
          amount: codValue,
          date: booking.createdAt,
          status:
            booking.status === 'payment_received' ? 'settled' : 'pending',
          notes: 'Cash on delivery'
        });
      }
    });
    payoutRequestData
      .filter((request) => request.accountId === selectedAccount.id)
      .forEach((request) => {
        base.push({
          id: request.id,
          type: 'withdrawal',
          amount: request.amount,
          date: request.approvedAt || request.createdAt,
          status:
            request.status === 'approved'
              ? 'settled'
              : request.status === 'rejected'
                ? 'rejected'
                : 'pending',
          notes:
            request.status === 'approved'
              ? `COD payout handed over (${request.shipmentCount} shipments)`
              : request.status === 'rejected'
                ? 'COD payout request rejected'
                : `COD payout requested (${request.shipmentCount} shipments)`
        });
      });
    const extras = manualTransactions[selectedAccount.id] || [];
    return [...base, ...extras].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [selectedAccount, selectedBookings, payoutRequestData, manualTransactions]);

  const transactionTotals = useMemo(() => {
    return merchantTransactions.reduce(
      (acc, transaction) => {
        if (transaction.type === 'deposit') acc.deposits += transaction.amount;
        if (
          transaction.type === 'withdrawal' &&
          transaction.status === 'settled'
        ) {
          acc.withdrawals += transaction.amount;
        }
        if (transaction.type === 'cod' && transaction.status === 'settled') {
          acc.cod += transaction.amount;
        }
        if (transaction.type === 'charge') acc.charges += transaction.amount;
        return acc;
      },
      { deposits: 0, withdrawals: 0, cod: 0, charges: 0 }
    );
  }, [merchantTransactions]);

  const filteredParcels = useMemo(() => {
    return selectedBookings.filter((booking) => {
      const queryNeedle = parcelQuery.trim().toLowerCase();
      const matchQuery = parcelQuery.trim()
        ? booking.trackingId.toLowerCase().includes(queryNeedle) ||
          (booking.parcelCode || '').toLowerCase().includes(queryNeedle) ||
          booking.receiverName.toLowerCase().includes(queryNeedle)
        : true;
      const matchStatus =
        parcelStatusFilter === 'all'
          ? true
          : booking.status === parcelStatusFilter;
      const date = new Date(booking.createdAt).getTime();
      const fromOk = parcelFrom ? date >= new Date(parcelFrom).getTime() : true;
      const toOk = parcelTo ? date <= new Date(parcelTo).getTime() : true;
      return matchQuery && matchStatus && fromOk && toOk;
    });
  }, [selectedBookings, parcelQuery, parcelStatusFilter, parcelFrom, parcelTo]);

  const filteredComplaints = useMemo(() => {
    const needle = complaintsQuery.trim().toLowerCase();
    if (!needle) return complaintData;
    return complaintData.filter((entry) => {
      return [
        entry.subject,
        entry.message,
        entry.merchantName,
        entry.email,
        entry.phone,
        entry.id
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [complaintData, complaintsQuery]);

  const handleOpenMerchant = (accountId: string) => {
    setSelectedAccountId(accountId);
    setActivePanel('cod');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pendingFundRequests = useMemo(
    () => fundRequestData.filter((request) => request.status === 'pending'),
    [fundRequestData]
  );
  const pendingPayoutRequests = useMemo(
    () => payoutRequestData.filter((request) => request.status === 'pending'),
    [payoutRequestData]
  );
  const selectedFundRequests = useMemo(() => {
    if (!selectedAccount) return [];
    return pendingFundRequests.filter(
      (request) => request.accountId === selectedAccount.id
    );
  }, [pendingFundRequests, selectedAccount]);
  const selectedPayoutRequests = useMemo(() => {
    if (!selectedAccount) return [];
    return pendingPayoutRequests.filter(
      (request) => request.accountId === selectedAccount.id
    );
  }, [pendingPayoutRequests, selectedAccount]);

  useEffect(() => {
    if (!isCodPanel) return;
    const nextIds = new Set(bookingData.map((item) => item.trackingId));
    if (!bookingsInitializedRef.current) {
      bookingIdsRef.current = nextIds;
      bookingsInitializedRef.current = true;
      return;
    }
    const prev = bookingIdsRef.current;
    const newBookings = bookingData.filter((item) => !prev.has(item.trackingId));
    bookingIdsRef.current = nextIds;
    newBookings.forEach((booking) => {
      if (!isCodBooking(booking)) return;
      const accountId = booking.merchantId || undefined;
      const accountName =
        deferredCodAccounts.find((account) => account.id === accountId)?.companyName ||
        booking.merchantName ||
        'Merchant';
      flashAccount(accountId);
      addNotification({
        type: 'booking',
        title: 'New COD booking received',
        detail: `${accountName} • ${booking.trackingId}`,
        accountId,
        trackingId: booking.trackingId
      });
    });
  }, [isCodPanel, bookingData, deferredCodAccounts]);

  useEffect(() => {
    if (!isCodPanel) return;
    const pending = fundRequestData.filter((request) => request.status === 'pending');
    const nextIds = new Set(pending.map((request) => request.id));
    if (!fundsInitializedRef.current) {
      fundIdsRef.current = nextIds;
      fundsInitializedRef.current = true;
      return;
    }
    const prev = fundIdsRef.current;
    const newRequests = pending.filter((request) => !prev.has(request.id));
    fundIdsRef.current = nextIds;
    newRequests.forEach((request) => {
      flashAccount(request.accountId);
      addNotification({
        type: 'fund',
        title: 'New fund request received',
        detail: `${request.companyName || 'Merchant'} • Rs. ${formatAmount(
          request.amount
        )}`,
        accountId: request.accountId,
        requestId: request.id
      });
    });
  }, [isCodPanel, fundRequestData]);

  useEffect(() => {
    if (!isCodPanel) return;
    const pending = payoutRequestData.filter(
      (request) => request.status === 'pending'
    );
    const nextIds = new Set(pending.map((request) => request.id));
    if (!payoutsInitializedRef.current) {
      payoutIdsRef.current = nextIds;
      payoutsInitializedRef.current = true;
      return;
    }
    const prev = payoutIdsRef.current;
    const newRequests = pending.filter((request) => !prev.has(request.id));
    payoutIdsRef.current = nextIds;
    newRequests.forEach((request) => {
      flashAccount(request.accountId);
      addNotification({
        type: 'payout',
        title: 'New payout request received',
        detail: `${request.companyName || 'Merchant'} • Rs. ${formatAmount(
          request.amount
        )}`,
        accountId: request.accountId,
        requestId: request.id
      });
    });
  }, [isCodPanel, payoutRequestData]);

  const merchantActivity = useMemo(() => {
    if (!selectedAccount) return [];
    const base: { title: string; detail?: string; date: string }[] = [];
    base.push({
      title: 'Account created',
      detail: `Plan ${selectedAccount.planName} activated`,
      date: selectedAccount.createdAt
    });
    (selectedAccount.statusHistory || []).forEach((item) => {
      base.push({
        title: `Status changed to ${statusLabel(item.status)}`,
        detail: 'Admin action',
        date: item.at
      });
    });
    selectedBookings.forEach((booking) => {
      base.push({
        title: 'Parcel booked',
        detail: `Tracking ${booking.trackingId}`,
        date: booking.createdAt
      });
      if (booking.status === 'delivered') {
        base.push({
          title: 'Parcel delivered',
          detail: `Tracking ${booking.trackingId}`,
          date: booking.createdAt
        });
      }
      if (booking.status === 'payment_received') {
        base.push({
          title: 'COD payment received',
          detail: `Tracking ${booking.trackingId}`,
          date: booking.createdAt
        });
      }
    });
    payoutRequestData
      .filter((request) => request.accountId === selectedAccount.id)
      .forEach((request) => {
        base.push({
          title:
            request.status === 'approved'
              ? 'COD payout completed'
              : request.status === 'rejected'
                ? 'COD payout request rejected'
                : 'COD payout requested',
          detail: `Rs. ${formatAmount(request.amount)} • ${request.shipmentCount} shipments`,
          date:
            request.status === 'approved'
              ? request.approvedAt || request.createdAt
              : request.status === 'rejected'
                ? request.rejectedAt || request.createdAt
                : request.createdAt
        });
      });
    const manual = adminActivity[selectedAccount.id] || [];
    return [...base, ...manual].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [selectedAccount, selectedBookings, payoutRequestData, adminActivity]);

  const shipmentSeries = merchantMonthlySeries.map((item) => item.shipments);
  const revenueSeries = merchantMonthlySeries.map((item) => item.revenue);
  const codSeries = merchantMonthlySeries.map((item) => item.cod);
  const shipmentPoints = buildSparklinePoints(shipmentSeries, 40);
  const revenuePoints = buildSparklinePoints(revenueSeries, 40);
  const codPoints = buildSparklinePoints(codSeries, 40);
  const maxMerchantShipments = Math.max(1, ...shipmentSeries);
  const maxMerchantRevenue = Math.max(1, ...revenueSeries);
  const maxMerchantCod = Math.max(1, ...codSeries);
  const walletBalance = getDisplayWalletBalance(selectedAccount);
  const returnRate = selectedMetrics.totalParcels
    ? Math.round((selectedMetrics.returned / selectedMetrics.totalParcels) * 100)
    : 0;

  const riskAlerts = useMemo(() => {
    const alerts: { title: string; detail: string; tone: string }[] = [];
    if (returnRate >= 20) {
      alerts.push({
        title: 'High return rate',
        detail: `Return rate at ${returnRate}% requires review.`,
        tone: 'bg-rose-50 text-rose-700 border-rose-200'
      });
    }
    if (walletBalance < 2000) {
      alerts.push({
        title: 'Low wallet balance',
        detail: 'Wallet balance below Rs. 2,000.',
        tone: 'bg-amber-50 text-amber-700 border-amber-200'
      });
    }
    if (selectedMetrics.pendingCodAmount > 0) {
      alerts.push({
        title: 'Overdue COD alert',
        detail: `Pending COD Rs. ${formatAmount(selectedMetrics.pendingCodAmount)}.`,
        tone: 'bg-orange-50 text-orange-700 border-orange-200'
      });
    }
    if (selectedMetrics.cancelled >= 5) {
      alerts.push({
        title: 'Suspicious activity',
        detail: 'Multiple pending or cancelled shipments detected.',
        tone: 'bg-slate-50 text-slate-700 border-slate-200'
      });
    }
    return alerts;
  }, [
    returnRate,
    walletBalance,
    selectedMetrics.pendingCodAmount,
    selectedMetrics.cancelled
  ]);

  const monthlyData = useMemo(() => {
    const items: { key: string; label: string; count: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${date.getFullYear()}-${date.getMonth() + 1}`;
      const label = date.toLocaleString('en-US', { month: 'short' });
      items.push({ key, label, count: 0 });
    }
    const lookup = new Map(items.map((item) => [item.key, item]));
    codAccountData.forEach((account) => {
      const created = new Date(account.createdAt);
      if (Number.isNaN(created.getTime())) return;
      const key = `${created.getFullYear()}-${created.getMonth() + 1}`;
      const entry = lookup.get(key);
      if (entry) entry.count += 1;
    });
    return items;
  }, [codAccountData]);

  const maxMonthly = Math.max(1, ...monthlyData.map((item) => item.count));

  const pushAdminActivity = (
    accountId: string,
    title: string,
    detail?: string
  ) => {
    setAdminActivity((prev) => {
      const next = { ...prev };
      const items = next[accountId] ? [...next[accountId]] : [];
      items.unshift({ title, detail, date: new Date().toISOString() });
      next[accountId] = items.slice(0, 120);
      return next;
    });
  };

  const requestConfirm = (
    title: string,
    description: string,
    onConfirm: () => void,
    confirmLabel = 'Confirm'
  ) => {
    setConfirmAction({ title, description, onConfirm, confirmLabel });
  };

  const handleCodStatusChange = async (
    accountId: string,
    nextStatus: CodAccountStatus
  ) => {
    try {
      await updateCodAccountStatus(accountId, nextStatus);
      setActionError('');
      pushAdminActivity(
        accountId,
        `Status changed to ${statusLabel(nextStatus)}`,
        'Admin control'
      );
    } catch (error) {
      console.error('[Admin] status update failed', error);
      setActionError(
        'Unable to update account status. Please check Firebase permissions.'
      );
    }
  };

  const handleBookingStatusChange = async (
    booking: Booking,
    nextStatus: BookingStatusKey,
    rejectionReason?: string
  ) => {
    try {
      await updateBookingStatus(
        booking.trackingId,
        nextStatus,
        rejectionReason
      );
      setActionError('');
    } catch (error) {
      console.error('[Admin] booking status update failed', error);
      setActionError(
        'Unable to update booking status. Please check Firebase permissions.'
      );
    }
  };

  const handleRiderStatusChange = async (
    riderId: string,
    nextStatus: RiderStatus
  ) => {
    try {
      await updateRiderStatus(riderId, nextStatus);
      setActionError('');
    } catch (error) {
      console.error('[Admin] rider status update failed', error);
      setActionError(
        'Unable to update rider status. Please check Firebase permissions.'
      );
    }
  };

  const handleAssignRider = async (booking: Booking, riderAuthUid: string) => {
    const rider = riderLookup.get(riderAuthUid);
    if (!rider || !rider.authUid) {
      setActionError('Selected rider does not have an active login.');
      return;
    }
    try {
      await updateBookingAssignment(booking.trackingId, {
        riderId: rider.authUid,
        riderName: rider.fullName,
        riderCity: rider.city
      });
      setActionError('');
    } catch (error) {
      console.error('[Admin] assign rider failed', error);
      setActionError(
        'Unable to assign rider. Please check Firebase permissions.'
      );
    }
  };

  const handleApproveFundRequest = async (request: FundRequest) => {
    try {
      const approvedAt = new Date().toISOString();
      const approvedBy = auth.currentUser?.email || null;
      await updateFundRequestStatus(request.id, 'approved');
      await adjustCodAccountWallet(request.accountId, request.amount);
      await addAcceptedFundRequest(request, { approvedAt, approvedBy });
      setActionError('');
      pushAdminActivity(
        request.accountId,
        'Fund request approved',
        `Rs. ${formatAmount(request.amount)} added to wallet`
      );
    } catch (error) {
      console.error('[Admin] fund approve failed', error);
      setActionError(
        'Unable to approve fund request. Please check Firebase permissions.'
      );
    }
  };

  const handleRejectFundRequest = async (request: FundRequest) => {
    await updateFundRequestStatus(request.id, 'rejected');
    pushAdminActivity(
      request.accountId,
      'Fund request rejected',
      `Rs. ${formatAmount(request.amount)}`
    );
  };

  const handleApprovePayoutRequest = async (request: PayoutRequest) => {
    try {
      const approvedAt = new Date().toISOString();
      const approvedBy = auth.currentUser?.email || null;
      await markPayoutPaidForBookings(request.bookingIds || [], {
        paidAt: approvedAt,
        paidBy: approvedBy,
        requestId: request.id
      });
      await updatePayoutRequestStatus(request.id, 'approved', {
        approvedAt,
        approvedBy,
        rejectedAt: null,
        rejectedBy: null
      });
      setActionError('');
      pushAdminActivity(
        request.accountId,
        'COD payout completed',
        `Rs. ${formatAmount(request.amount)} handed over from office. Wallet balance kept separate.`
      );
    } catch (error) {
      console.error('[Admin] payout approve failed', error);
      setActionError(
        'Unable to approve payout request. Please check Firebase permissions.'
      );
    }
  };

  const handleRejectPayoutRequest = async (request: PayoutRequest) => {
    try {
      const rejectedAt = new Date().toISOString();
      const rejectedBy = auth.currentUser?.email || null;
      await clearPayoutRequestFromBookings(request.bookingIds || []);
      await updatePayoutRequestStatus(request.id, 'rejected', {
        approvedAt: null,
        approvedBy: null,
        rejectedAt,
        rejectedBy
      });
      setActionError('');
      pushAdminActivity(
        request.accountId,
        'COD payout request rejected',
        `Rs. ${formatAmount(request.amount)} released back for review`
      );
    } catch (error) {
      console.error('[Admin] payout reject failed', error);
      setActionError(
        'Unable to reject payout request. Please check Firebase permissions.'
      );
    }
  };

  const handleClear = async () => {
    await deleteAllBookings();
    setBookings([]);
  };

  const handleReceiptClear = async () => {
    try {
      await deleteBookingsByTrackingIds(
        deliveryReceiptBase.map((booking) => booking.trackingId)
      );
      setActionError('');
    } catch (error) {
      console.error('[Admin] receipt clear failed', error);
      setActionError(
        'Unable to clear delivery receipts. Please check Firebase permissions.'
      );
    }
  };

  const handleSlipClear = async () => {
    try {
      await deleteBookingsByTrackingIds(
        slipBaseBookings.map((booking) => booking.trackingId)
      );
      setActionError('');
    } catch (error) {
      console.error('[Admin] slip clear failed', error);
      setActionError(
        'Unable to clear booking slips. Please check Firebase permissions.'
      );
    }
  };

  const handleCodClear = async () => {
    await clearCodAccounts();
    setCodAccounts([]);
    setSelectedAccountId(null);
  };

  const handleDeleteMerchantParcelHistory = async () => {
    if (!selectedAccount) return;
    const trackingIds = selectedBookings.map((booking) => booking.trackingId);
    if (!trackingIds.length) return;
    try {
      setIsDeletingMerchantParcels(true);
      await deleteBookingsByTrackingIds(trackingIds);
      setActionError('');
      pushAdminActivity(
        selectedAccount.id,
        'Parcel history deleted',
        `${trackingIds.length} shipments removed by admin`
      );
      setParcelQuery('');
      setParcelStatusFilter('all');
      setParcelFrom('');
      setParcelTo('');
    } catch (error) {
      console.error('[Admin] merchant parcel history delete failed', error);
      setActionError(
        'Unable to delete merchant parcel history. Please check Firebase permissions.'
      );
    } finally {
      setIsDeletingMerchantParcels(false);
    }
  };

  const handleRiderClear = async () => {
    await clearRiders();
    setRiders([]);
  };

  const handleCopy = async (value: string) => {
    const doFallbackCopy = () => {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'absolute';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    };
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        doFallbackCopy();
      }
      setCopiedId(value);
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      doFallbackCopy();
      setCopiedId(value);
      setTimeout(() => setCopiedId(''), 1500);
    }
  };

  const portalAccountEndpoint = useMemo(() => {
    if (!firebaseProjectId) return '';
    return `https://${firebaseFunctionsRegion}-${firebaseProjectId}.cloudfunctions.net/upsertPortalAccount`;
  }, [firebaseFunctionsRegion, firebaseProjectId]);

  const buildSuggestedPortalEmail = (role: PortalRole, city: string) => {
    const slug = normalizePortalCity(city);
    if (!slug) return '';
    return `${role}.${slug}@bearfast.pk`;
  };

  const getDefaultAccountantPassword = (city: string) => {
    const citySlug = normalizePortalCity(city);
    const entry = Object.entries(ACCOUNTANT_PORTAL_DEFAULT_CREDENTIALS).find(
      ([, value]) => normalizePortalCity(value.city) === citySlug
    );
    return entry?.[1].password || '';
  };

  const generatePassword = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < 10; i += 1) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return `BF-${out}`;
  };

  const updateSecurityDraft = (
    key: string,
    patch:
      | Partial<{
          email: string;
          password: string;
          showPassword: boolean;
          saving: boolean;
          lastSetPassword?: string;
          lastError?: string;
          lastSavedAt?: string;
        }>
      | ((prev: {
          email: string;
          password: string;
          showPassword: boolean;
          saving: boolean;
          lastSetPassword?: string;
          lastError?: string;
          lastSavedAt?: string;
        }) => Partial<{
          email: string;
          password: string;
          showPassword: boolean;
          saving: boolean;
          lastSetPassword?: string;
          lastError?: string;
          lastSavedAt?: string;
        }>)
  ) => {
    setSecurityDrafts((prev) => {
      const existing = prev[key] || {
        email: '',
        password: '',
        showPassword: false,
        saving: false
      };
      const nextPatch = typeof patch === 'function' ? patch(existing) : patch;
      return {
        ...prev,
        [key]: { ...existing, ...nextPatch }
      };
    });
  };

  const savePortalAccount = async (role: PortalRole, city: string) => {
    const citySlug = normalizePortalCity(city);
    const key = `${role}_${citySlug}`;
    const stored = portalCredentialMap.get(key);
    const draft = securityDrafts[key];
    const email = normalizePortalEmail(
      draft?.email || stored?.email || buildSuggestedPortalEmail(role, citySlug)
    );
    const password = draft?.password || '';

    if (!authUser) {
      updateSecurityDraft(key, { lastError: 'No authenticated admin user.' });
      return;
    }
    if (!portalAccountEndpoint) {
      updateSecurityDraft(key, {
        lastError: 'Missing Firebase Functions endpoint (projectId not configured).'
      });
      return;
    }
    if (!email) {
      updateSecurityDraft(key, { lastError: 'Email is required.' });
      return;
    }

    updateSecurityDraft(key, {
      saving: true,
      lastError: '',
      lastSavedAt: undefined
    });

    try {
      const token = await authUser.getIdToken();
      const response = await fetch(portalAccountEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          role,
          city: citySlug,
          email,
          password: password ? password : null
        })
      });

      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;

      if (!response.ok) {
        throw new Error(payload?.error || `Save failed (${response.status})`);
      }

      updateSecurityDraft(key, {
        saving: false,
        password: '',
        lastSetPassword: password || undefined,
        lastSavedAt: new Date().toISOString()
      });
    } catch (error) {
      updateSecurityDraft(key, {
        saving: false,
        lastError:
          error instanceof Error
            ? error.message
            : 'Save failed. Please try again.'
      });
    }
  };

  const openPortalLogin = (role: PortalRole, email: string, password?: string) => {
    if (typeof window === 'undefined') return;
    const normalizedEmail = normalizePortalEmail(email);
    if (!normalizedEmail) return;
    if (role === 'manager') {
      window.localStorage.setItem('bearfast_manager_login_email', normalizedEmail);
      if (password) {
        window.localStorage.setItem('bearfast_manager_login_password', password);
      }
      navigate('/manager/login');
      return;
    }
    window.localStorage.setItem('bearfast_accountant_login_email', normalizedEmail);
    if (password) {
      window.localStorage.setItem('bearfast_accountant_login_password', password);
    }
    navigate('/accountant-login');
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } finally {
      navigate('/admin-login', { replace: true });
    }
  };

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  if (!authReady || !portalAccessReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 antialiased">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-2xl bg-blue-600/10 flex items-center justify-center animate-pulse">
            <div className="h-5 w-5 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          </div>
          <p className="text-sm font-medium text-slate-600 tracking-wide">
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="admin-ui min-h-screen overflow-x-hidden bg-gradient-to-br from-slate-50 via-white to-blue-50/30 text-slate-900 antialiased"
      style={{ fontFamily: "'Poppins', 'Inter', system-ui, sans-serif" }}>
      
      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar - Premium Design */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 flex flex-col bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 text-slate-200 transition-all duration-500 ease-in-out lg:translate-x-0 ${isMobileSidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}>
        {/* Logo Section */}
        <div className="px-6 py-8 flex items-center gap-4 border-b border-white/10 bg-gradient-to-r from-blue-600/20 to-purple-600/20">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-600 flex items-center justify-center shadow-xl shadow-blue-500/40 ring-4 ring-blue-500/20">
            <LayoutGrid className="h-7 w-7 text-white" />
          </div>
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.35em] text-blue-300">
              Admin Portal
            </p>
            <p className="text-xl font-black text-white mt-1 tracking-tight">
              Bear Fast
            </p>
          </div>
        </div>
        
        {/* Navigation */}
        <nav className="px-4 py-6 space-y-1.5 flex-1 overflow-y-auto">
          {visiblePanels.map((item) => {
            const Icon = item.icon;
            const isActive = activePanel === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  setActivePanel(item.key as typeof activePanel);
                  setIsMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3.5 rounded-xl px-5 py-3.5 text-sm font-bold transition-all duration-300 group relative overflow-hidden ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-600/30 scale-[1.02]'
                    : 'text-slate-400 hover:bg-white/5 hover:text-white'
                }`}>
                {isActive && (
                  <div className="absolute left-0 top-0 h-full w-1 bg-white/50 rounded-r-full" />
                )}
                <Icon className={`h-5 w-5 transition-all duration-300 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`} />
                <span className="tracking-tight">{item.label}</span>
                {isActive && (
                  <div className="ml-auto h-2 w-2 rounded-full bg-white/80 animate-pulse" />
                )}
              </button>
            );
          })}
        </nav>

        {/* User Profile & Logout */}
        <div className="p-5 border-t border-white/10 bg-black/20">
          <div className="flex items-center gap-3 px-2 mb-4 p-3 rounded-xl bg-white/5">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center border-2 border-white/20 shadow-lg">
              <UserCircle2 className="h-6 w-6 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-white truncate">{authUser?.email?.split('@')[0] || 'Admin'}</p>
              <p className="text-[10px] text-blue-300 truncate font-semibold uppercase tracking-wider">{portalAccess.role || 'Super Admin'}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 rounded-xl px-5 py-3.5 text-sm font-bold text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-all duration-300 group active:scale-95 border border-transparent hover:border-rose-500/20">
            <XCircle className="h-5 w-5 transition-transform group-hover:rotate-12" />
            <span className="tracking-tight">Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="lg:pl-72 flex flex-col min-h-screen">
        {/* Enhanced Header */}
        <header className="sticky top-0 z-40 border-b border-slate-200/60 bg-white/75 backdrop-blur-2xl px-4 sm:px-6 lg:px-10 py-3 sm:py-4 transition-all duration-300 shadow-sm">
          <div className="flex items-center justify-between gap-3 sm:gap-4 max-w-[1600px] mx-auto">
            <button 
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2.5 sm:p-3 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all active:scale-95 shadow-sm flex-shrink-0"
            >
              <LayoutGrid className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>

            {/* Search Bar */}
            <div className="relative flex-1 max-w-xl sm:max-w-2xl group min-w-0">
              <Search className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 h-4 w-4 sm:h-5 sm:w-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
              <input
                type="text"
                value={
                  activePanel === 'cod'
                    ? codQuery
                    : activePanel === 'riders' || activePanel === 'rider-history'
                      ? riderQuery
                      : activePanel === 'receipts'
                        ? receiptQuery
                    : activePanel === 'slips'
                      ? slipQuery
                      : activePanel === 'complaints'
                        ? complaintsQuery
                        : activePanel === 'security'
                          ? securityQuery
                        : query
                }
                onChange={(e) =>
                  activePanel === 'cod'
                    ? setCodQuery(e.target.value)
                    : activePanel === 'riders' || activePanel === 'rider-history'
                      ? setRiderQuery(e.target.value)
                      : activePanel === 'receipts'
                        ? setReceiptQuery(e.target.value)
                    : activePanel === 'slips'
                      ? setSlipQuery(e.target.value)
                      : activePanel === 'complaints'
                        ? setComplaintsQuery(e.target.value)
                        : activePanel === 'security'
                          ? setSecurityQuery(e.target.value)
                        : setQuery(e.target.value)
                }
                placeholder={
                  activePanel === 'cod'
                    ? 'Search merchants...'
                    : activePanel === 'riders' || activePanel === 'rider-history'
                      ? 'Search riders...'
                      : activePanel === 'receipts'
                        ? 'Search receipts...'
                    : activePanel === 'slips'
                      ? 'Search slips...'
                      : activePanel === 'complaints'
                        ? 'Search complaints...'
                        : activePanel === 'security'
                          ? 'Search city or email...'
                        : 'Search tracking ID...'
                }
                className="w-full rounded-xl border-2 border-slate-200 bg-slate-50/50 pl-10 sm:pl-14 pr-4 py-2.5 sm:py-3.5 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 focus:bg-white transition-all shadow-sm"
              />
            </div>
            
            {/* Action Buttons */}
            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
              {isOwnerPortal && (
                <button
                  onClick={() => navigate('/alerts?scope=admin')}
                  className="relative h-10 w-10 sm:h-12 sm:w-12 rounded-xl border-2 border-slate-200 bg-white text-slate-600 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50 transition-all duration-300 group shadow-sm active:scale-95"
                >
                  <Bell className="h-4 w-4 sm:h-5 sm:w-5 mx-auto group-hover:scale-110 transition-transform" />
                  {liveNotifications.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full bg-red-500 ring-2 ring-white animate-pulse" />
                  )}
                </button>
              )}
              <div className="hidden sm:flex h-10 w-10 lg:h-12 lg:w-12 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 items-center justify-center border-2 border-slate-200 shadow-sm">
                <UserCircle2 className="h-5 w-5 lg:h-7 lg:w-7 text-slate-700" />
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-10 py-4 sm:py-6 lg:py-10 max-w-7xl mx-auto w-full">
          {(bookingsLoadError ||
            codAccountsLoadError ||
            fundRequestsLoadError ||
            payoutRequestsLoadError ||
            complaintsLoadError ||
            ridersLoadError ||
            actionError) && (
            <section className="rounded-2xl border border-rose-200 bg-rose-50/50 backdrop-blur-sm px-5 py-4 text-sm text-rose-700 shadow-sm mb-8 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {bookingsLoadError && <div>{bookingsLoadError}</div>}
                {codAccountsLoadError && <div>{codAccountsLoadError}</div>}
                {fundRequestsLoadError && <div>{fundRequestsLoadError}</div>}
                {payoutRequestsLoadError && <div>{payoutRequestsLoadError}</div>}
                {complaintsLoadError && <div>{complaintsLoadError}</div>}
                {ridersLoadError && <div>{ridersLoadError}</div>}
                {actionError && <div>{actionError}</div>}
              </div>
            </section>
          )}

          {/* Enhanced Color-Coded Notifications */}
          {liveNotifications.length > 0 && (
            <section className="mb-8 space-y-3">
              <div className="flex items-center gap-2 mb-4">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
                  <Bell className="h-4 w-4 text-white" />
                </div>
                <p className="text-sm font-black uppercase tracking-[0.15em] text-slate-900">
                  Live Notifications
                </p>
                <span className="ml-auto px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-xs font-bold">
                  {liveNotifications.length} new
                </span>
              </div>
              <div className="grid gap-3">
                {liveNotifications.map((notice) => {
                  // Color coding based on notification type
                  const getColorScheme = (type: string) => {
                    switch(type) {
                      case 'booking':
                        return {
                          bg: 'from-blue-50 to-white',
                          border: 'border-blue-200',
                          iconBg: 'bg-blue-100',
                          iconColor: 'text-blue-600',
                          text: 'text-blue-700',
                          btn: 'from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600',
                          icon: Package
                        };
                      case 'fund':
                        return {
                          bg: 'from-emerald-50 to-white',
                          border: 'border-emerald-200',
                          iconBg: 'bg-emerald-100',
                          iconColor: 'text-emerald-600',
                          text: 'text-emerald-700',
                          btn: 'from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600',
                          icon: DollarSign
                        };
                      case 'payout':
                        return {
                          bg: 'from-purple-50 to-white',
                          border: 'border-purple-200',
                          iconBg: 'bg-purple-100',
                          iconColor: 'text-purple-600',
                          text: 'text-purple-700',
                          btn: 'from-purple-600 to-purple-500 hover:from-purple-700 hover:to-purple-600',
                          icon: Wallet
                        };
                      default:
                        return {
                          bg: 'from-slate-50 to-white',
                          border: 'border-slate-200',
                          iconBg: 'bg-slate-100',
                          iconColor: 'text-slate-600',
                          text: 'text-slate-700',
                          btn: 'from-slate-600 to-slate-500 hover:from-slate-700 hover:to-slate-600',
                          icon: Bell
                        };
                    }
                  };
                  
                  const colors = getColorScheme(notice.type);
                  const IconComponent = colors.icon;
                  
                  return (
                    <div
                      key={notice.id}
                      className={`flex items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r ${colors.bg} border-2 ${colors.border} shadow-sm hover:shadow-md transition-all duration-200 animate-in fade-in slide-in-from-top-2`}>
                      <div className="flex items-center gap-4">
                        <div className={`h-12 w-12 rounded-xl ${colors.iconBg} flex items-center justify-center ${colors.iconColor} shadow-md border border-white/50`}>
                          <IconComponent className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">{notice.title}</p>
                          <p className={`text-xs ${colors.text} mt-1 font-medium`}>{notice.detail}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {notice.accountId && (
                          <button
                            type="button"
                            onClick={() => {
                              setActivePanel('cod');
                              setSelectedAccountId(notice.accountId || null);
                              dismissNotification(notice);
                            }}
                            className={`px-5 py-2.5 rounded-xl bg-gradient-to-r ${colors.btn} text-white text-xs font-bold transition-all shadow-md hover:shadow-lg active:scale-95`}>
                            View Details
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => dismissNotification(notice)}
                          className="p-2.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all">
                          <XCircle className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Enhanced Page Header */}
          <div className="mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                {visiblePanels.find(p => p.key === activePanel)?.label}
              </h1>
              <p className="text-sm text-slate-600 mt-2 font-medium">
                Manage and monitor all {visiblePanels.find(p => p.key === activePanel)?.label.toLowerCase()}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isOwnerPortal && activePanel === 'cod' ? (
                <button
                  onClick={handleCodClear}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 transition-all text-sm font-bold shadow-lg shadow-slate-900/20 active:scale-95">
                  <Trash2 className="w-4 h-4" />
                  Clear Accounts
                </button>
              ) : isOwnerPortal && activePanel === 'bookings' ? (
                <button
                  onClick={handleClear}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 transition-all text-sm font-bold shadow-lg shadow-slate-900/20 active:scale-95">
                  <Trash2 className="w-4 h-4" />
                  Clear Bookings
                </button>
              ) : null}
          </div>
        </div>
          {isLocalDeliveryPanel ? (
            <LocalDeliveryBookings mode="admin" />
          ) : activePanel === 'cod' ? (
            selectedAccount ? (
              <div className="space-y-8">
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <button
                        onClick={() => setSelectedAccountId(null)}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800">
                        <ArrowLeft className="h-4 w-4" />
                        Back to merchants
                      </button>
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-400 mt-3">
                        Merchant Profile
                      </p>
                      <h2 className="text-3xl font-semibold text-slate-900 mt-2">
                        {selectedAccount.companyName || 'Merchant Account'}
                      </h2>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <span className={planBadgeClass(selectedAccount.planName)}>
                          {selectedAccount.planName}
                        </span>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold ${codStatusBadge[selectedAccount.status]}`}>
                          {statusLabel(selectedAccount.status)}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600">
                          ID: {selectedAccount.id}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                        Status
                        <select
                          value={selectedAccount.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as CodAccountStatus;
                            if (nextStatus === selectedAccount.status) return;
                            requestConfirm(
                              'Change account status',
                              `Change status to ${statusLabel(nextStatus)}?`,
                              () => handleCodStatusChange(selectedAccount.id, nextStatus)
                            );
                          }}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500">
                          {codStatusOptions.map((status) => (
                            <option key={status.key} value={status.key}>
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        onClick={() => {
                          const nextStatus =
                            selectedAccount.status === 'suspended' ||
                            selectedAccount.status === 'rejected'
                              ? 'approved'
                              : 'suspended';
                          requestConfirm(
                            nextStatus === 'approved'
                              ? 'Activate account'
                              : 'Suspend account',
                            `Are you sure you want to set status to ${statusLabel(
                              nextStatus
                            )}?`,
                            () => handleCodStatusChange(selectedAccount.id, nextStatus)
                          );
                        }}
                        className={`px-4 py-2 rounded-xl text-sm font-semibold shadow-sm transition ${
                          selectedAccount.status === 'suspended' ||
                          selectedAccount.status === 'rejected'
                            ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                            : 'bg-rose-500 text-white hover:bg-rose-600'
                        }`}>
                        {selectedAccount.status === 'suspended' ||
                        selectedAccount.status === 'rejected'
                          ? 'Activate'
                          : 'Suspend'}
                      </button>
                      <button
                        onClick={() =>
                          document
                            .getElementById('company-info')
                            ?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50">
                        <Edit3 className="h-4 w-4 inline-block mr-2" />
                        Edit Profile
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      {
                        label: 'Registration ID',
                        value: selectedAccount.id
                      },
                      {
                        label: 'Account Status',
                        value: statusLabel(selectedAccount.status)
                      },
                      {
                        label: 'Plan Type',
                        value: selectedAccount.planName
                      },
                      {
                        label: 'City',
                        value: selectedAccount.city || '-'
                      },
                      {
                        label: 'Account Created',
                        value: formatDateTime(selectedAccount.createdAt)
                      },
                      {
                        label: 'Last Login',
                        value: selectedAccount.lastLoginAt
                          ? formatDateTime(selectedAccount.lastLoginAt)
                          : 'Not available'
                      },
                      {
                        label: 'Last Activity',
                        value: selectedMetrics.lastActivity
                          ? formatDateTime(selectedMetrics.lastActivity)
                          : '-'
                      },
                      {
                        label: 'Assigned Manager',
                        value: selectedAccount.assignedManager || 'Not assigned'
                      }
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                          {item.label}
                        </p>
                        <p className="text-lg font-semibold text-slate-900 mt-2">
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
                {selectedFundRequests.length > 0 && (
                  <section className="rounded-3xl border border-rose-200 bg-rose-50/60 p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-rose-600">
                          Fund Request
                        </p>
                        <h2 className="text-2xl font-semibold text-slate-900 mt-2">
                          Wallet Top-up Pending
                        </h2>
                        <p className="text-sm text-slate-600 mt-2">
                          Review this request and approve to add funds instantly.
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/70 border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600">
                        Action Required
                      </div>
                    </div>
                    <div className="mt-5 grid gap-4">
                      {selectedFundRequests.map((request) => (
                        <div
                          key={request.id}
                          className={`rounded-2xl border border-rose-100 bg-white p-5 shadow-sm ${
                            isHighlighted(request.accountId)
                              ? 'ring-2 ring-rose-200 animate-pulse'
                              : ''
                          }`}>
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-lg font-semibold text-slate-900">
                                {request.companyName || 'Merchant'}
                              </p>
                              <p className="text-xs text-slate-500 mt-1">
                                Account ID: {request.accountId}
                              </p>
                              <p className="text-xs text-slate-500">
                                Requested: {formatDateTime(request.createdAt)}
                              </p>
                              <p className="text-xs text-slate-500">
                                Contact: {request.contactName || '-'} •{' '}
                                {request.phone || '-'}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs uppercase tracking-[0.3em] text-rose-600">
                                Amount
                              </p>
                              <p className="text-2xl font-black text-slate-900 mt-1">
                                Rs. {formatAmount(request.amount)}
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
                            <div>Bank: {request.bankName || '-'}</div>
                            <div>Title: {request.accountTitle || '-'}</div>
                            <div>Account: {request.accountNumber || '-'}</div>
                            <div>IBAN: {request.iban || '-'}</div>
                            <div>CNIC: {request.cnic || '-'}</div>
                            <div>Email: {request.email || '-'}</div>
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2">
                            <button
                              onClick={() => handleApproveFundRequest(request)}
                              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700">
                              <BadgeCheck className="h-4 w-4" />
                              Approve & Add Rs. {formatAmount(request.amount)}
                            </button>
                            <button
                              onClick={() => handleRejectFundRequest(request)}
                              className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100">
                              <XCircle className="h-4 w-4" />
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                {selectedPayoutRequests.length > 0 && (
                  <section className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-emerald-700">
                          COD Payout Request
                        </p>
                        <h2 className="text-2xl font-semibold text-slate-900 mt-2">
                          Office Handover Pending
                        </h2>
                        <p className="text-sm text-slate-600 mt-2">
                          Confirm once COD payment has been handed over to the merchant.
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/80 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-700">
                        Action Required
                      </div>
                    </div>
                    <div className="mt-5 grid gap-4">
                      {selectedPayoutRequests.map((request) => (
                        <div
                          key={request.id}
                          className={`rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm ${
                            isHighlighted(request.accountId)
                              ? 'ring-2 ring-emerald-200 animate-pulse'
                              : ''
                          }`}>
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-lg font-semibold text-slate-900">
                                {request.companyName || 'Merchant'}
                              </p>
                              <p className="text-xs text-slate-500 mt-1">
                                Account ID: {request.accountId}
                              </p>
                              <p className="text-xs text-slate-500">
                                Requested: {formatDateTime(request.createdAt)}
                              </p>
                              <p className="text-xs text-slate-500">
                                Contact: {request.contactName || '-'} • {request.phone || '-'}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs uppercase tracking-[0.3em] text-emerald-700">
                                Amount
                              </p>
                              <p className="text-2xl font-black text-slate-900 mt-1">
                                Rs. {formatAmount(request.amount)}
                              </p>
                              <p className="text-xs text-slate-500 mt-1">
                                {request.shipmentCount} COD shipments
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
                            <div>Bank: {request.bankName || '-'}</div>
                            <div>Title: {request.accountTitle || '-'}</div>
                            <div>Account: {request.accountNumber || '-'}</div>
                            <div>IBAN: {request.iban || '-'}</div>
                            <div>CNIC: {request.cnic || '-'}</div>
                            <div>Email: {request.email || '-'}</div>
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2">
                            <button
                              onClick={() =>
                                requestConfirm(
                                  'Confirm COD handover',
                                  `Mark Rs. ${formatAmount(request.amount)} as paid to the merchant?`,
                                  () => handleApprovePayoutRequest(request),
                                  'Approve & Mark Paid'
                                )
                              }
                              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700">
                              <BadgeCheck className="h-4 w-4" />
                              Approve & Mark Paid
                            </button>
                            <button
                              onClick={() =>
                                requestConfirm(
                                  'Reject payout request',
                                  `Reject payout request of Rs. ${formatAmount(request.amount)}?`,
                                  () => handleRejectPayoutRequest(request),
                                  'Reject Request'
                                )
                              }
                              className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100">
                              <XCircle className="h-4 w-4" />
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        Financial Overview
                      </p>
                      <p className="text-xs text-slate-500">
                        Wallet, deposits, COD and charges
                      </p>
                    </div>
                    <div className="text-xs text-slate-400">
                      Updated: {formatDateTime(new Date().toISOString())}
                    </div>
                  </div>
                  <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {[
                      {
                        label: 'Total Wallet Balance',
                        value: `Rs. ${formatAmount(walletBalance)}`,
                        icon: Wallet,
                        points: revenuePoints
                      },
                      {
                        label: 'Total Deposits',
                        value: `Rs. ${formatAmount(transactionTotals.deposits)}`,
                        icon: BadgeCheck,
                        points: revenuePoints
                      },
                      {
                        label: 'Total Withdrawals',
                        value: `Rs. ${formatAmount(transactionTotals.withdrawals)}`,
                        icon: Clipboard,
                        points: revenuePoints
                      },
                      {
                        label: 'Total COD Collected',
                        value: `Rs. ${formatAmount(transactionTotals.cod)}`,
                        icon: Wallet,
                        points: codPoints
                      },
                      {
                        label: 'Office Settlement Due',
                        value: `Rs. ${formatAmount(selectedMetrics.officeSettlementAmount)}`,
                        icon: Clock,
                        points: codPoints
                      },
                      {
                        label: 'Paid Out COD',
                        value: `Rs. ${formatAmount(selectedMetrics.paidOutAmount)}`,
                        icon: BadgeCheck,
                        points: codPoints
                      },
                      {
                        label: 'Pending Payments',
                        value: `${selectedMetrics.pendingPayments}`,
                        icon: Clock,
                        points: shipmentPoints
                      },
                      {
                        label: 'Total Charges',
                        value: `Rs. ${formatAmount(transactionTotals.charges)}`,
                        icon: BarChart3,
                        points: revenuePoints
                      }
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              {item.label}
                            </p>
                            <p className="text-2xl font-semibold text-slate-900 mt-2">
                              {item.value}
                            </p>
                          </div>
                          <div className="h-10 w-10 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
                            <item.icon className="h-5 w-5" />
                          </div>
                        </div>
                        <div className="mt-4 h-10">
                          <svg
                            viewBox="0 0 100 40"
                            preserveAspectRatio="none"
                            className="w-full h-full">
                            <polyline
                              fill="none"
                              stroke="rgba(59,130,246,0.6)"
                              strokeWidth="2"
                              points={item.points}
                            />
                          </svg>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="grid gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-4 grid gap-4">
                    {[
                      {
                        label: 'Total Parcels',
                        value: selectedMetrics.totalParcels,
                        icon: Truck
                      },
                      {
                        label: 'Delivered',
                        value: selectedMetrics.delivered,
                        icon: CheckCircle2
                      },
                      {
                        label: 'In Transit',
                        value: selectedMetrics.inTransit,
                        icon: Truck
                      },
                      {
                        label: 'Returned',
                        value: selectedMetrics.returned,
                        icon: XCircle
                      },
                      {
                        label: 'Cancelled',
                        value: selectedMetrics.cancelled,
                        icon: Clipboard
                      }
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            {item.label}
                          </p>
                          <div className="h-9 w-9 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
                            <item.icon className="h-4 w-4" />
                          </div>
                        </div>
                        <p className="text-2xl font-semibold text-slate-900 mt-3">
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="lg:col-span-8 grid gap-4">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
                        Monthly Shipments
                        <span className="text-xs text-slate-400">
                          Last 6 months
                        </span>
                      </div>
                      <div className="mt-5 h-44 relative rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
                        <div className="absolute inset-4 rounded-xl bg-[linear-gradient(to_top,rgba(15,23,42,0.06)_1px,transparent_1px)] bg-[size:100%_20px]" />
                        <div className="relative flex items-end gap-4 h-full">
                          {merchantMonthlySeries.map((item) => {
                            const height = Math.round(
                              (item.shipments / maxMerchantShipments) * 100
                            );
                            return (
                              <div
                                key={item.key}
                                className="flex-1 flex flex-col items-center gap-2">
                                <div className="w-full flex items-end h-full">
                                  <div
                                    className="w-full rounded-t-2xl rounded-b-md bg-gradient-to-t from-indigo-600 via-blue-500 to-sky-300 shadow-sm"
                                    style={{ height: `${Math.max(8, height)}%` }}
                                  />
                                </div>
                                <div className="text-xs text-slate-500">
                                  {item.label}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
                          Revenue Trend
                          <span className="text-xs text-slate-400">
                            Monthly
                          </span>
                        </div>
                        <div className="mt-5 h-32">
                          <svg
                            viewBox="0 0 100 40"
                            preserveAspectRatio="none"
                            className="w-full h-full">
                            <polyline
                              fill="none"
                              stroke="rgba(14,165,233,0.9)"
                              strokeWidth="2"
                              points={revenuePoints}
                            />
                          </svg>
                        </div>
                        <div className="mt-3 text-xs text-slate-500">
                          Peak revenue: Rs. {formatAmount(maxMerchantRevenue)}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
                          COD Performance
                          <span className="text-xs text-slate-400">
                            Pending vs Collected
                          </span>
                        </div>
                        <div className="mt-5 space-y-4">
                          <div>
                            <div className="flex items-center justify-between text-xs text-slate-500">
                              <span>Collected</span>
                              <span>
                                Rs. {formatAmount(transactionTotals.cod)}
                              </span>
                            </div>
                            <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500"
                                style={{
                                  width: `${
                                    transactionTotals.cod + selectedMetrics.pendingCodAmount
                                      ? (transactionTotals.cod /
                                          (transactionTotals.cod +
                                            selectedMetrics.pendingCodAmount)) *
                                        100
                                      : 0
                                  }%`
                                }}
                              />
                            </div>
                          </div>
                          <div>
                            <div className="flex items-center justify-between text-xs text-slate-500">
                              <span>Pending</span>
                              <span>
                                Rs. {formatAmount(selectedMetrics.pendingCodAmount)}
                              </span>
                            </div>
                            <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-amber-500"
                                style={{
                                  width: `${
                                    transactionTotals.cod + selectedMetrics.pendingCodAmount
                                      ? (selectedMetrics.pendingCodAmount /
                                          (transactionTotals.cod +
                                            selectedMetrics.pendingCodAmount)) *
                                        100
                                      : 0
                                  }%`
                                }}
                              />
                            </div>
                          </div>
                          <div className="text-xs text-slate-500">
                            COD recovery rate: {returnRate > 0 ? 100 - returnRate : 100}%
                          </div>
                          <div className="text-xs text-slate-500">
                            Peak COD: Rs. {formatAmount(maxMerchantCod)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
                <section
                  id="company-info"
                  className="grid gap-6 lg:grid-cols-2">
                  <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-blue-600 font-semibold text-lg">
                        <Building2 className="h-4 w-4" />
                        Company Info
                      </div>
                      <button className="text-slate-400 hover:text-slate-600">
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-4 text-sm text-slate-600 space-y-2">
                      <p className="font-semibold text-slate-900">
                        {selectedAccount.companyName || '-'}
                      </p>
                      <p>{selectedAccount.companyLegalName || '-'}</p>
                      <p>{selectedAccount.businessType || '-'}</p>
                      <p>{selectedAccount.website || '-'}</p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-violet-600 font-semibold text-lg">
                        <UserCircle2 className="h-4 w-4" />
                        Contact Info
                      </div>
                      <button className="text-slate-400 hover:text-slate-600">
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-4 text-sm text-slate-600 space-y-2">
                      <p className="font-semibold text-slate-900">
                        {selectedAccount.contactName || '-'}
                      </p>
                      <p>{selectedAccount.phone || '-'}</p>
                      <p>{selectedAccount.email || '-'}</p>
                      <p>{selectedAccount.altPhone || '-'}</p>
                      <p>{selectedAccount.address || '-'}</p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-emerald-600 font-semibold text-lg">
                        <BadgeCheck className="h-4 w-4" />
                        Compliance
                      </div>
                      <button className="text-slate-400 hover:text-slate-600">
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-4 text-sm text-slate-600 space-y-2">
                      <p>CNIC: {selectedAccount.cnic || '-'}</p>
                      <p>NTN/GST: {maskValue(selectedAccount.ntnGst || '')}</p>
                      <p>Registration ID: {selectedAccount.id}</p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-amber-600 font-semibold text-lg">
                        <MapPin className="h-4 w-4" />
                        Pickup Address
                      </div>
                      <button className="text-slate-400 hover:text-slate-600">
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-4 text-sm text-slate-600 space-y-2">
                      <p>City: {selectedAccount.city || '-'}</p>
                      <p>Pickup: {selectedAccount.pickupTimings || '-'}</p>
                      <p>Monthly: {selectedAccount.monthlyShipment || '-'}</p>
                      <p>Instructions: {selectedAccount.specialInstructions || '-'}</p>
                      <p>Map Pin: {selectedAccount.googleMapPin || '-'}</p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-sm lg:col-span-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sky-600 font-semibold text-lg">
                        <Wallet className="h-4 w-4" />
                        Bank Details
                      </div>
                      <button className="text-slate-400 hover:text-slate-600">
                        <Edit3 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-2 text-sm text-slate-600">
                      <p>Bank: {selectedAccount.bankName || '-'}</p>
                      <p>Title: {selectedAccount.accountTitle || '-'}</p>
                      <p>Account: {maskValue(selectedAccount.accountNumber || '')}</p>
                      <p>IBAN: {selectedAccount.iban || '-'}</p>
                      <p>Swift: {selectedAccount.swiftCode || '-'}</p>
                      <p>
                        Branch: {selectedAccount.branchName || '-'}{' '}
                        {selectedAccount.branchCode || ''}
                      </p>
                    </div>
                  </div>
                </section>
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-2xl font-semibold text-slate-800">
                        Activity Log
                      </p>
                      <p className="text-sm text-slate-500">
                        Full timeline of account activity and admin actions
                      </p>
                    </div>
                    <div className="text-xs text-slate-400">
                      Audit log enabled
                    </div>
                  </div>
                  <div className="mt-6 space-y-4">
                    {merchantActivity.slice(0, 14).map((event, index) => (
                      <div
                        key={`${event.title}-${index}`}
                        className="flex gap-4">
                        <div className="relative">
                          <div className="h-10 w-10 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
                            <Bell className="h-4 w-4" />
                          </div>
                          {index !== merchantActivity.length - 1 && (
                            <div className="absolute left-1/2 top-10 h-6 w-px bg-slate-200" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {event.title}
                          </p>
                          {event.detail && (
                            <p className="text-xs text-slate-500 mt-1">
                              {event.detail}
                            </p>
                          )}
                          <p className="text-xs text-slate-400 mt-1">
                            {formatDateTime(event.date)}
                          </p>
                        </div>
                      </div>
                    ))}
                    {merchantActivity.length === 0 && (
                      <p className="text-sm text-slate-500">
                        No activity recorded yet.
                      </p>
                    )}
                  </div>
                </section>
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-2xl font-semibold text-slate-800">
                        Risk & Alerts
                      </p>
                      <p className="text-sm text-slate-500">
                        Smart risk signals and automated warnings
                      </p>
                    </div>
                    <AlertTriangle className="h-5 w-5 text-amber-500" />
                  </div>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {riskAlerts.length ? (
                      riskAlerts.map((alert) => (
                        <div
                          key={alert.title}
                          className={`rounded-2xl border p-4 ${alert.tone}`}>
                          <p className="text-sm font-semibold">{alert.title}</p>
                          <p className="text-xs mt-2">{alert.detail}</p>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-700 text-sm">
                        All clear. No risk alerts for this merchant.
                      </div>
                    )}
                  </div>
                </section>
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-2xl font-semibold text-slate-800">
                        Parcel History
                      </p>
                      <p className="text-sm text-slate-500">
                        Complete shipment record for this merchant
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        {filteredParcels.length} parcels
                      </div>
                      <button
                        type="button"
                        disabled={
                          isDeletingMerchantParcels || selectedBookings.length === 0
                        }
                        onClick={() =>
                          requestConfirm(
                            'Delete Merchant Parcel History',
                            `Delete all ${selectedBookings.length} parcels for ${selectedAccount.companyName || 'this merchant'}? This action cannot be undone.`,
                            () => {
                              handleDeleteMerchantParcelHistory().catch(
                                () => undefined
                              );
                            },
                            'Delete All'
                          )
                        }
                        className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          isDeletingMerchantParcels || selectedBookings.length === 0
                            ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                            : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                        }`}>
                        <Trash2 className="h-4 w-4" />
                        {isDeletingMerchantParcels
                          ? 'Deleting...'
                          : 'Delete history'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-3 lg:grid-cols-5">
                    <div className="relative lg:col-span-2">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        value={parcelQuery}
                        onChange={(e) => setParcelQuery(e.target.value)}
                        placeholder="Search tracking or receiver"
                        className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <select
                      value={parcelStatusFilter}
                      onChange={(e) => setParcelStatusFilter(e.target.value)}
                      className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="all">All status</option>
                      {STATUS_OPTIONS.map((status) => (
                        <option key={status.key} value={status.key}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2 lg:col-span-2">
                      <input
                        type="date"
                        value={parcelFrom}
                        onChange={(e) => setParcelFrom(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <input
                        type="date"
                        value={parcelTo}
                        onChange={(e) => setParcelTo(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {filteredParcels.length === 0 ? (
                    <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                      No parcels found for the selected filters.
                    </div>
                  ) : (
                    <section className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                      {filteredParcels.map((booking) => {
                        const statusConfig =
                          STATUS_OPTIONS.find((s) => s.key === booking.status) ??
                          STATUS_OPTIONS[0];
                        const lastUpdate =
                          booking.statusHistory[booking.statusHistory.length - 1]
                            ?.at ?? booking.createdAt;
                        const rate = serviceRates[booking.serviceType] ?? {
                          baseHalf: 0,
                          baseOne: 0,
                          additionalPerKg: 0
                        };
                        const baseRate =
                          booking.weightKg <= 0.5 ? rate.baseHalf : rate.baseOne;
                        const extraKg =
                          booking.weightKg > 1 ? Math.ceil(booking.weightKg - 1) : 0;
                        const extraCharge = extraKg * rate.additionalPerKg;
                        const outCityCharge = booking.outOfCity ? 200 : 0;
                        const totalAmount =
                          booking.shippingCharge ??
                          baseRate + extraCharge + outCityCharge;
                        const riderOptions = approvedActiveRiders;
                        return (
                          <div
                            key={booking.trackingId}
                            className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm transition hover:shadow-xl hover:-translate-y-1 space-y-5">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                  Tracking ID
                                </p>
                                <div className="flex flex-wrap items-center gap-2 mt-2">
                                  <p className="text-lg font-semibold text-slate-900 break-words">
                                    {booking.trackingId}
                                  </p>
                                  <button
                                    onClick={() => handleCopy(booking.trackingId)}
                                    className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors">
                                    <Clipboard className="w-4 h-4" />
                                    {copiedId === booking.trackingId ? 'Copied' : 'Copy'}
                                  </button>
                                </div>
                                <p className="text-sm text-slate-600 mt-2 break-words">
                                  {booking.senderCity} → {booking.receiverCity}
                                </p>
                                <p className="text-xs text-emerald-700 mt-1 break-words font-semibold">
                                  Parcel Code: {booking.parcelCode || '-'}
                                </p>
                                <div className="mt-2 text-xs text-slate-500">
                                  Created {formatDate(booking.createdAt)} •{' '}
                                  {formatTime(booking.createdAt)}
                                </div>
                                <div className="text-xs text-slate-500">
                                  Updated {formatDate(lastUpdate)} •{' '}
                                  {formatTime(lastUpdate)}
                                </div>
                              </div>
                              <span
                                className={`px-3 py-1 rounded-full text-xs font-semibold tracking-wide ${statusConfig.badge}`}>
                                {statusConfig.label}
                              </span>
                            </div>

                            <div className="grid gap-3 md:grid-cols-2 text-sm">
                              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                  Sender
                                </p>
                              <p className="text-sm font-semibold text-slate-900 mt-2">
                                {booking.senderName || '-'}
                              </p>
                              {isCodBooking(booking) && (
                                <p className="text-xs text-emerald-700 mt-1">
                                  Shipper (COD): {booking.merchantName || booking.merchantEmail || booking.merchantId || '-'}
                                </p>
                              )}
                              <p className="text-xs text-slate-500">
                                {booking.senderPhone || '-'}
                              </p>
                                <p className="text-xs text-slate-500">
                                  {booking.senderAddress || '-'}
                                </p>
                              </div>
                              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                  Receiver
                                </p>
                                <p className="text-sm font-semibold text-slate-900 mt-2">
                                  {booking.receiverName || '-'}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {booking.receiverPhone || '-'}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {booking.receiverAddress || '-'}
                                </p>
                              </div>
                            </div>

                            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-4 text-sm">
                              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                  Service
                                </p>
                                <p className="text-sm font-semibold text-slate-900 mt-2">
                                  {booking.serviceTitle}
                                </p>
                              </div>
                              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                  Weight
                                </p>
                                <p className="text-sm font-semibold text-slate-900 mt-2">
                                  {booking.weightKg.toFixed(3)} kg
                                </p>
                              </div>
                              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                  COD
                                </p>
                                <p className="text-sm font-semibold text-slate-900 mt-2">
                                  {booking.codAmount
                                    ? `Rs. ${booking.codAmount}`
                                    : 'Rs. 0'}
                                </p>
                              </div>
                              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                  Total
                                </p>
                                <p className="text-sm font-semibold text-slate-900 mt-2">
                                  Rs. {formatAmount(totalAmount)}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
                              <div className="text-slate-700">
                                Delivery Code{' '}
                                <span className="font-semibold text-slate-900">
                                  {booking.deliveryCode}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-3 py-2 rounded-xl text-xs font-semibold ${statusConfig.badge}`}>
                                  {statusConfig.label}
                                </span>
                                <span className="text-xs text-slate-400">
                                  Rider controlled
                                </span>
                              </div>
                            </div>

                            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 text-sm">
                              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                Assigned Rider
                              </p>
                              <p className="text-sm font-semibold text-slate-900 mt-2">
                                {booking.assignedRiderName || 'Not assigned'}
                              </p>
                              <p className="text-xs text-slate-500">
                                {booking.assignedRiderCity || booking.receiverCity || '-'}
                              </p>
                              {riderOptions.length > 0 ? (
                                <div className="mt-3">
                                  <select
                                    value={booking.assignedRiderId || ''}
                                    onChange={(e) => {
                                      const riderAuthUid = e.target.value;
                                      if (!riderAuthUid) return;
                                      handleAssignRider(booking, riderAuthUid);
                                    }}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm">
                                    <option value="">Assign rider</option>
                                    {riderOptions.map((rider) => (
                                      <option
                                        key={rider.authUid || rider.id}
                                        value={rider.authUid || ''}>
                                        {rider.fullName} • {rider.city}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500 mt-2">
                                  No approved riders with active login yet.
                                </p>
                              )}
                            </div>

                            {booking.status === 'delivery_rejected' &&
                              booking.rejectionReason && (
                                <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
                                  <p className="text-xs uppercase tracking-[0.2em] text-rose-400">
                                    Rejection Reason
                                  </p>
                                  <p className="mt-2 font-semibold text-rose-800">
                                    {booking.rejectionReason}
                                  </p>
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </section>
                  )}
                </section>
              </div>
            ) : (
            <>
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  {provinceParam ? (
                    <>
                      <button
                        onClick={() => {
                          setCodProvinceFilter('all');
                          setCodStatusFilter('all');
                          navigate('/admin?tab=cod');
                        }}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800">
                        <ArrowLeft className="h-4 w-4" />
                        Back to COD Dashboard
                      </button>
                      <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-3">
                        {provinceParam === 'punjab'
                          ? 'Punjab Customers'
                          : provinceParam === 'sindh'
                            ? 'Sindh Customers'
                            : provinceParam === 'kpk'
                              ? 'KP Customers'
                              : 'Balochistan Customers'}
                      </h2>
                      <p className="text-sm text-slate-500 mt-2">
                        View and approve COD accounts for this province.
                      </p>
                    </>
                  ) : (
                    <>
                      <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-2">
                        COD Control Center
                      </h2>
                    </>
                  )}
                </div>
              </div>

              {!provinceParam && (
                <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      key: 'punjab',
                      label: 'Punjab Customers',
                      count: codProvinceCounts.punjab,
                      pending: codProvincePendingCounts.punjab,
                      className:
                        'border-emerald-200 bg-emerald-50 text-emerald-700'
                    },
                    {
                      key: 'sindh',
                      label: 'Sindh Customers',
                      count: codProvinceCounts.sindh,
                      pending: codProvincePendingCounts.sindh,
                      className:
                        'border-blue-200 bg-blue-50 text-blue-700'
                    },
                    {
                      key: 'kpk',
                      label: 'KP Customers',
                      count: codProvinceCounts.kpk,
                      pending: codProvincePendingCounts.kpk,
                      className:
                        'border-amber-200 bg-amber-50 text-amber-700'
                    },
                    {
                      key: 'balochistan',
                      label: 'Balochistan Customers',
                      count: codProvinceCounts.balochistan,
                      pending: codProvincePendingCounts.balochistan,
                      className:
                        'border-rose-200 bg-rose-50 text-rose-700'
                    }
                  ].map((item) => (
                    <button
                      key={item.key}
                      onClick={() => {
                        setCodProvinceFilter(item.key as typeof codProvinceFilter);
                        setSelectedAccountId(null);
                        if (item.pending > 0) {
                          setCodStatusFilter('pending');
                        }
                        const params = new URLSearchParams();
                        params.set('tab', 'cod');
                        params.set('province', item.key);
                        if (item.pending > 0) {
                          params.set('status', 'pending');
                        }
                        navigate(`/admin?${params.toString()}`);
                      }}
                      className={`rounded-2xl border p-4 text-left transition-all hover:-translate-y-1 ${
                        codProvinceFilter === item.key
                          ? 'shadow-lg shadow-slate-900/10 ring-2 ring-slate-900/10'
                          : 'shadow-sm'
                      } ${item.className}`}>
                      {item.pending > 0 && (
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.2em]">
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            <span className="relative flex h-2 w-2">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-60"></span>
                              <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600"></span>
                            </span>
                            Pending {item.pending}
                          </span>
                          <span className="text-[10px] text-slate-600">
                            Click to review
                          </span>
                        </div>
                      )}
                      <div className="text-xs uppercase tracking-[0.2em]">
                        {item.label}
                      </div>
                      <div className="text-2xl font-semibold mt-2">
                        {item.count}
                      </div>
                    </button>
                  ))}
                </section>
              )}
                <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: 'Total Merchants',
                      value: codCounts.all,
                      icon: Users,
                      color: 'blue',
                      gradient: 'from-blue-600 to-indigo-700',
                      lightColor: 'bg-blue-50 text-blue-600'
                    },
                    {
                      label: 'Wallet Balance',
                      value: `Rs. ${formatAmount(totalCodBalance)}`,
                      icon: Wallet,
                      color: 'emerald',
                      gradient: 'from-emerald-500 to-teal-600',
                      lightColor: 'bg-emerald-50 text-emerald-600'
                    },
                    {
                      label: 'Pending Review',
                      value: codCounts.pending,
                      icon: Clock,
                      color: 'amber',
                      gradient: 'from-amber-500 to-orange-600',
                      lightColor: 'bg-amber-50 text-amber-600'
                    },
                    {
                      label: 'Approved',
                      value: codCounts.approved,
                      icon: CheckCircle2,
                      color: 'indigo',
                      gradient: 'from-indigo-500 to-purple-600',
                      lightColor: 'bg-indigo-50 text-indigo-600'
                    }
                  ].map((item) => (
                    <div 
                      key={item.label}
                      className="group relative overflow-hidden rounded-[2.5rem] bg-white border border-slate-200/60 p-8 shadow-sm transition-all duration-500 hover:shadow-2xl hover:-translate-y-2"
                    >
                      <div className={`absolute top-0 right-0 -mr-12 -mt-12 h-40 w-40 rounded-full bg-slate-50 opacity-0 group-hover:opacity-100 transition-all duration-700 group-hover:scale-150`} />
                      <div className="relative flex items-center justify-between z-10">
                        <div className="space-y-3">
                          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 group-hover:text-blue-500 transition-colors">
                            {item.label}
                          </p>
                          <p className="text-3xl font-black text-slate-900 tracking-tighter leading-none">
                            {item.value}
                          </p>
                        </div>
                        <div className={`h-16 w-16 rounded-[1.25rem] flex items-center justify-center shadow-lg shadow-slate-200 transition-all duration-500 group-hover:scale-110 group-hover:rotate-6 ${item.lightColor} group-hover:bg-gradient-to-br ${item.gradient} group-hover:text-white group-hover:shadow-xl`}>
                          <item.icon className="h-8 w-8" />
                        </div>
                      </div>
                    </div>
                  ))}
                </section>

              <section className="grid gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <BarChart3 className="h-4 w-4 text-blue-500" />
                      Monthly Registrations
                    </div>
                    <span className="text-xs text-slate-400">
                      Last 6 months
                    </span>
                  </div>
                  <div className="mt-6 h-44 relative rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
                    <div className="absolute inset-4 rounded-xl bg-[linear-gradient(to_top,rgba(15,23,42,0.06)_1px,transparent_1px)] bg-[size:100%_20px]" />
                    <div className="relative flex items-end gap-4 h-full">
                      {monthlyData.map((item) => {
                        const height = Math.round(
                          (item.count / maxMonthly) * 100
                        );
                        return (
                          <div
                            key={item.key}
                            className="flex-1 flex flex-col items-center gap-2">
                            <div className="w-full flex items-end h-full">
                              <div
                                className="w-full rounded-t-2xl rounded-b-md bg-gradient-to-t from-blue-500 via-blue-400 to-blue-200 shadow-sm"
                                style={{ height: `${Math.max(8, height)}%` }}
                              />
                            </div>
                            <div className="text-xs text-slate-500">
                              {item.label}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <BadgeCheck className="h-4 w-4 text-emerald-500" />
                    Quick Insights
                  </div>
                  <div className="mt-6 space-y-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Approval Rate</span>
                      <span className="font-semibold text-slate-900">
                        {codCounts.all
                          ? Math.round(
                              (codCounts.approved / codCounts.all) * 100
                            )
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Rejection Rate</span>
                      <span className="font-semibold text-slate-900">
                        {codCounts.all
                          ? Math.round(
                              (codCounts.rejected / codCounts.all) * 100
                            )
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Pending</span>
                      <span className="font-semibold text-slate-900">
                        {codCounts.pending}
                      </span>
                    </div>
                    <div className="mt-6 rounded-2xl bg-slate-50 border border-slate-200 p-4">
                      <div className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Total Merchants
                      </div>
                      <div className="text-2xl font-semibold text-slate-900 mt-2">
                        {codCounts.all}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { key: 'all', label: 'All', count: codCounts.all, icon: LayoutGrid, color: 'slate' },
                  { key: 'pending', label: 'Pending', count: codCounts.pending, icon: Clock, color: 'amber' },
                  { key: 'approved', label: 'Approved', count: codCounts.approved, icon: CheckCircle2, color: 'emerald' },
                  { key: 'suspended', label: 'Suspended', count: codCounts.suspended, icon: AlertTriangle, color: 'rose' },
                  { key: 'rejected', label: 'Rejected', count: codCounts.rejected, icon: XCircle, color: 'slate' }
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setCodStatusFilter(item.key)}
                    className={`group relative overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 hover:-translate-y-1 active:scale-95 ${
                      codStatusFilter === item.key
                        ? item.color === 'amber' ? 'bg-amber-500 text-white border-amber-500 shadow-lg shadow-amber-200' :
                          item.color === 'emerald' ? 'bg-emerald-500 text-white border-emerald-500 shadow-lg shadow-emerald-200' :
                          item.color === 'rose' ? 'bg-rose-500 text-white border-rose-500 shadow-lg shadow-rose-200' :
                          'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-900/20'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:shadow-md'
                    }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-80">
                        {item.label}
                      </span>
                      <item.icon className={`h-4 w-4 transition-transform duration-300 ${codStatusFilter === item.key ? 'scale-110' : 'group-hover:scale-110 group-hover:rotate-12'}`} />
                    </div>
                    <div className="text-2xl font-black mt-3 tracking-tight">
                      {item.count}
                    </div>
                  </button>
                ))}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur p-4 shadow-sm">
                <div className="grid gap-3 sm:grid-cols-2 lg:flex lg:items-center">
                  <div className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
                    Province
                    <select
                      value={codProvinceFilter}
                      onChange={(e) => {
                        const next = e.target.value as typeof codProvinceFilter;
                        setCodProvinceFilter(next);
                        if (next !== 'all') {
                          setCodCityFilter('all');
                        }
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      <option value="punjab">Punjab</option>
                      <option value="sindh">Sindh</option>
                      <option value="kpk">KP</option>
                      <option value="balochistan">Balochistan</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
                    Status
                    <select
                      value={codStatusFilter}
                      onChange={(e) => setCodStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      {codStatusOptions.map((status) => (
                        <option key={status.key} value={status.key}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
                    City
                    <select
                      value={codCityFilter}
                      onChange={(e) => {
                        setCodCityFilter(e.target.value);
                        if (e.target.value !== 'all') {
                          setCodProvinceFilter('all');
                        }
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      {SERVICE_CITIES.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={codQuery}
                      onChange={(e) => setCodQuery(e.target.value)}
                      placeholder="Search company, contact, email..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                    />
                  </div>
                </div>
              </section>
              {filteredCodAccounts.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center text-slate-600">
                  No COD account registrations yet.
                </div>
              )}

              <section className="grid gap-8 lg:grid-cols-2">
                {filteredCodAccounts.map((account, index) => {
                  const stats =
                    codBookingMap.get(account.id) ||
                    (account.email
                      ? codBookingMap.get(account.email.toLowerCase())
                      : undefined) || {
                      total: 0,
                      delivered: 0,
                      pending: 0,
                      totalCharge: 0,
                      codTotal: 0,
                      services: {}
                    };
                  const topService =
                    Object.entries(stats.services).sort(
                      (a, b) => b[1] - a[1]
                    )[0]?.[0] || '-';
                  const highlightClass = isHighlighted(account.id)
                    ? 'ring-4 ring-emerald-400/30 bg-emerald-50/20 animate-pulse'
                    : '';
                  return (
                    <div
                      key={account.id}
                      className={`group relative overflow-hidden rounded-[2.5rem] bg-white border border-slate-200 shadow-sm p-8 space-y-7 transition-all duration-500 hover:shadow-2xl hover:-translate-y-2 ${highlightClass}`}>
                      <div className="absolute top-0 right-0 -mr-16 -mt-16 h-48 w-48 rounded-full bg-slate-50 transition-transform duration-700 group-hover:scale-150" />
                      
                      <div className="relative flex items-start justify-between gap-6">
                        <div className="space-y-2">
                          <p className="text-[10px] font-black uppercase tracking-[0.4em] text-blue-500">
                            Merchant ID: {account.id}
                          </p>
                          <h3 className="text-2xl font-black text-slate-900 tracking-tight leading-none">
                            {account.companyName || 'Unnamed Merchant'}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 mt-4">
                            <span className={planBadgeClass(account.planName)}>
                              {account.planName}
                            </span>
                            <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${codStatusBadge[account.status]}`}>
                              {statusLabel(account.status)}
                            </span>
                          </div>
                        </div>
                        <div className="h-16 w-16 rounded-3xl bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500 shadow-inner group-hover:rotate-6 group-hover:shadow-blue-500/20">
                          <Building2 className="h-8 w-8" />
                        </div>
                      </div>

                      <div className="relative grid grid-cols-2 gap-4">
                        <div className="p-5 rounded-[1.5rem] bg-slate-50 border border-slate-100 shadow-sm group-hover:bg-white transition-colors duration-300">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                            <MapPin className="h-3 w-3" /> City
                          </p>
                          <p className="text-sm font-black text-slate-800 mt-2">{account.city || '-'}</p>
                        </div>
                        <div className="p-5 rounded-[1.5rem] bg-slate-50 border border-slate-100 shadow-sm group-hover:bg-white transition-colors duration-300">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                            <Phone className="h-3 w-3" /> Phone
                          </p>
                          <p className="text-sm font-black text-slate-800 mt-2">{account.phone || '-'}</p>
                        </div>
                      </div>

                      <div className="relative grid grid-cols-3 gap-3">
                        <div className="text-center p-3 rounded-2xl bg-slate-50/50">
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Orders</p>
                          <p className="text-lg font-black text-slate-900 mt-1">{stats.total}</p>
                        </div>
                        <div className="text-center p-3 rounded-2xl bg-slate-50/50">
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Delivered</p>
                          <p className="text-lg font-black text-emerald-600 mt-1">{stats.delivered}</p>
                        </div>
                        <div className="text-center p-3 rounded-2xl bg-slate-50/50">
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Pending</p>
                          <p className="text-lg font-black text-amber-600 mt-1">{stats.pending}</p>
                        </div>
                      </div>

                      <div className="relative p-7 rounded-[2rem] bg-[#0F172A] text-white shadow-2xl shadow-slate-900/20 overflow-hidden group/wallet">
                        <div className="absolute top-0 right-0 -mr-4 -mt-4 h-24 w-24 rounded-full bg-blue-500/10 blur-2xl group-hover/wallet:scale-150 transition-transform duration-700" />
                        <div className="flex items-center justify-between relative z-10">
                          <div className="space-y-2">
                            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-400/80">Current Wallet Balance</p>
                            <p className="text-3xl font-black tracking-tight flex items-baseline gap-1">
                              <span className="text-sm font-bold text-blue-400">Rs.</span>
                              {formatAmount(getDisplayWalletBalance(account))}
                            </p>
                          </div>
                          <div className="h-14 w-14 rounded-2xl bg-white/5 flex items-center justify-center backdrop-blur-md border border-white/10">
                            <Wallet className="h-7 w-7 text-blue-400" />
                          </div>
                        </div>
                      </div>

                      <div className="relative flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => {
                            setSelectedAccountId(account.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="flex-1 min-w-[140px] px-6 py-4 rounded-2xl bg-blue-600 text-white text-[11px] font-black uppercase tracking-[0.2em] shadow-lg shadow-blue-600/20 hover:bg-blue-500 hover:shadow-blue-500/40 transition-all active:scale-95">
                          Open Profile
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleCodStatusChange(account.id, 'approved')}
                            className="p-4 rounded-2xl bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white transition-all duration-300 shadow-sm hover:shadow-emerald-500/20"
                            title="Approve">
                            <BadgeCheck className="h-5 w-5" />
                          </button>
                          <button
                            onClick={() => handleCodStatusChange(account.id, 'rejected')}
                            className="p-4 rounded-2xl bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition-all duration-300 shadow-sm hover:shadow-rose-500/20"
                            title="Reject">
                            <XCircle className="h-5 w-5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
            )
          ) : activePanel === 'bookings' ? (
            <>
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
                    Non COD Dashboard
                  </p>
                  <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-2">
                    Non COD Bookings
                  </h2>
                  <p className="text-sm text-slate-500 mt-2">
                    Track and manage prepaid shipments without COD settlement.
                  </p>
                </div>
              </div>
              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: 'all', label: 'All', count: counts.all },
                  {
                    key: 'pending',
                    label: 'Pending',
                    count: counts.pending
                  },
                  {
                    key: 'in_transit',
                    label: 'In Transit',
                    count: counts.in_transit
                  },
                  {
                    key: 'delivered',
                    label: 'Delivered',
                    count: counts.delivered
                  }
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setStatusFilter(item.key)}
                    className={`rounded-2xl border p-4 text-left transition-all hover:-translate-y-1 ${
                      statusFilter === item.key
                        ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-900/10'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}>
                    <div className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      {item.label}
                    </div>
                    <div className="text-2xl font-semibold mt-2">
                      {item.count ?? 0}
                    </div>
                  </button>
                ))}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur p-4 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    Status
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      {STATUS_OPTIONS.map((status) => (
                        <option key={status.key} value={status.key}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search tracking ID..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                    />
                  </div>
                </div>
              </section>

              {filtered.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center text-slate-600">
                  No bookings yet. New parcels will appear here.
                </div>
              )}

              <section className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((booking) => {
                  const statusConfig =
                    STATUS_OPTIONS.find((s) => s.key === booking.status) ??
                    STATUS_OPTIONS[0];
                  const rate = serviceRates[booking.serviceType] ?? {
                    baseHalf: 0,
                    baseOne: 0,
                    additionalPerKg: 0
                  };
                  const baseRate =
                    booking.weightKg <= 0.5 ? rate.baseHalf : rate.baseOne;
                  const extraKg =
                    booking.weightKg > 1 ? Math.ceil(booking.weightKg - 1) : 0;
                  const extraCharge = extraKg * rate.additionalPerKg;
                  const outCityCharge = booking.outOfCity ? 200 : 0;
                  const totalAmount = baseRate + extraCharge + outCityCharge;
                  const riderOptions = approvedActiveRiders.filter((rider) => Boolean(rider.authUid));
                  const pickupCity = (booking.senderCity || '').trim().toLowerCase();
                  const cityRiders = riderOptions.filter(
                    (rider) => (rider.city || '').trim().toLowerCase() === pickupCity
                  );
                  const otherRiders = riderOptions.filter(
                    (rider) => (rider.city || '').trim().toLowerCase() !== pickupCity
                  );
                  const lastStatus = booking.statusHistory?.length
                    ? booking.statusHistory[booking.statusHistory.length - 1]
                    : null;
                  return (
                    <div
                      key={booking.trackingId}
                      className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm transition hover:shadow-xl hover:-translate-y-1 space-y-5"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Tracking ID
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <p className="text-lg font-semibold text-slate-900 break-words font-mono">
                              {booking.trackingId}
                            </p>
                            <button
                              onClick={() => handleCopy(booking.trackingId)}
                              className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                              title="Copy Tracking ID"
                            >
                              <Clipboard className="w-4 h-4" />
                              Copy
                            </button>
                          </div>
                          <p className="text-sm text-slate-600 mt-2 break-words">
                            {booking.senderCity} → {booking.receiverCity}
                          </p>
                          <p className="text-xs text-emerald-700 mt-1 break-words font-semibold">
                            Parcel Code: {booking.parcelCode || '-'}
                          </p>
                          <div className="mt-2 text-xs text-slate-500 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Created {formatDate(booking.createdAt)} • {formatTime(booking.createdAt)}
                          </div>
                          {lastStatus?.at && (
                            <div className="text-xs text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Updated {formatDate(lastStatus.at)} • {formatTime(lastStatus.at)}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-2">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold tracking-wide ring-1 ${statusConfig.badge}`}
                          >
                            {statusConfig.label}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handlePrintSlip(booking)}
                              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                            >
                              Print Slip
                            </button>
                            <button
                              onClick={() => handleDownloadSlip(booking)}
                              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                            >
                              Download
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-2 text-sm">
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Sender
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-2 capitalize">
                            {booking.senderName || '-'}
                          </p>
                          <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                            <Phone className="w-3 h-3" />
                            {booking.senderPhone || '-'}
                          </div>
                          {booking.senderAddress && (
                            <p className="text-xs text-slate-500 mt-1 capitalize">
                              {booking.senderAddress}
                            </p>
                          )}
                          {isCodBooking(booking) && (
                            <p className="text-xs text-emerald-700 mt-2 font-semibold">
                              Shipper (COD)
                            </p>
                          )}
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Receiver
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-2 capitalize">
                            {booking.receiverName || '-'}
                          </p>
                          <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                            <Phone className="w-3 h-3" />
                            {booking.receiverPhone || '-'}
                          </div>
                          {booking.receiverWhatsapp && (
                            <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                              <Phone className="w-3 h-3" />
                              WhatsApp: {booking.receiverWhatsapp}
                            </div>
                          )}
                          {booking.receiverAddress && (
                            <p className="text-xs text-slate-500 mt-1 capitalize">
                              {booking.receiverAddress}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-4 text-sm">
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Service
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-2">
                            {booking.serviceTitle || booking.serviceType}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400 flex items-center gap-1">
                            <Weight className="w-3 h-3" />
                            Weight
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-2">
                            {booking.weightKg?.toFixed(3)} kg
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400 flex items-center gap-1">
                            <IndianRupee className="w-3 h-3" />
                            COD
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-2">
                            Rs. {booking.codAmount || '0'}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400 flex items-center gap-1">
                            <IndianRupee className="w-3 h-3" />
                            Total
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-2">
                            Rs. {formatAmount(totalAmount)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
                        <div className="text-slate-700">
                          Delivery Code{' '}
                          <span className="font-semibold text-slate-900 font-mono">
                            {booking.deliveryCode}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-2 rounded-xl text-xs font-semibold ring-1 ${statusConfig.badge}`}
                          >
                            {statusConfig.label}
                          </span>
                          {booking.assignedRiderId && (
                            <span className="text-xs text-slate-400">
                              Rider controlled
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-sm">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-400 flex items-center gap-1">
                          <UserPlus className="w-3 h-3" />
                          Assigned Rider
                        </p>
                        {booking.assignedRiderName ? (
                          <div className="mt-2">
                            <p className="text-sm font-semibold text-slate-900 capitalize">
                              {booking.assignedRiderName}
                            </p>
                            <p className="text-xs text-slate-500 capitalize">
                              {booking.assignedRiderCity || booking.senderCity}
                            </p>
                          </div>
                        ) : (
                          <p className="text-sm font-semibold text-slate-900 mt-2">
                            Not assigned
                          </p>
                        )}
                        <div className="mt-3">
                          <select
                            value={booking.assignedRiderId || ''}
                            onChange={(e) => {
                              const riderAuthUid = e.target.value;
                              if (!riderAuthUid) return;
                              handleAssignRider(booking, riderAuthUid);
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <option value="">Assign rider</option>
                            {[...cityRiders, ...otherRiders].map((rider) => (
                              <option key={rider.authUid} value={rider.authUid}>
                                {rider.fullName} • {rider.city || rider.area}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {booking.status === 'pending' && (
                        <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200">
                          <button
                            onClick={() => handleBookingStatusChange(booking, 'confirmed')}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-all disabled:opacity-70 disabled:cursor-not-allowed shadow-lg shadow-emerald-600/30 hover:shadow-xl hover:shadow-emerald-700/40"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve Booking
                          </button>
                          <button
                            onClick={() => {
                              const reason = window.prompt('Rejection reason (optional):');
                              if (reason !== null) {
                                handleBookingStatusChange(booking, 'delivery_rejected', reason);
                              }
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-all disabled:opacity-70 disabled:cursor-not-allowed shadow-lg shadow-rose-600/30 hover:shadow-xl hover:shadow-rose-700/40"
                          >
                            <XCircle className="w-4 h-4" />
                            Reject Booking
                          </button>
                        </div>
                      )}

                      {(booking.itemDetail ||
                        booking.specialInstruction ||
                        booking.referenceNo ||
                        booking.orderId ||
                        (booking.status === 'delivery_rejected' &&
                          booking.rejectionReason)) && (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-sm space-y-2">
                          {booking.status === 'delivery_rejected' &&
                            booking.rejectionReason && (
                              <div>
                                <p className="text-xs uppercase tracking-[0.2em] text-rose-500">
                                  Rejection Reason
                                </p>
                                <p className="text-sm text-rose-700 mt-1">
                                  {booking.rejectionReason}
                                </p>
                              </div>
                            )}
                          {booking.itemDetail && (
                            <div>
                              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                Item Detail
                              </p>
                              <p className="text-sm text-slate-700 mt-1">
                                {booking.itemDetail}
                              </p>
                            </div>
                          )}
                          {booking.specialInstruction && (
                            <div>
                              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                Special Instructions
                              </p>
                              <p className="text-sm text-slate-700 mt-1">
                                {booking.specialInstruction}
                              </p>
                            </div>
                          )}
                          {booking.referenceNo && (
                            <div>
                              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                Reference No
                              </p>
                              <p className="text-sm font-mono text-slate-900 mt-1">
                                {booking.referenceNo}
                              </p>
                            </div>
                          )}
                          {booking.orderId && (
                            <div>
                              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                Order ID
                              </p>
                              <p className="text-sm font-mono text-slate-900 mt-1">
                                {booking.orderId}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            </>
          ) : isOwnerPortal && activePanel === 'security' ? (
            <>
              {/* Header Section */}
              <div className="mb-8">
                <div className="flex items-start gap-4 mb-6">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center shadow-lg shadow-rose-500/30">
                    <Lock className="h-7 w-7 text-white" />
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.3em] text-rose-600">
                      Security Center
                    </p>
                    <h2 className="text-3xl lg:text-4xl font-black text-slate-900 mt-2">
                      Portal Credentials Manager
                    </h2>
                    <p className="text-sm text-slate-600 mt-2 max-w-2xl">
                      Manage all city Manager & Accountant login credentials. View, update emails, reset passwords, and instantly access any panel.
                    </p>
                  </div>
                </div>

                {/* Info Banner */}
                <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-4 mb-6">
                  <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center flex-shrink-0">
                      <AlertTriangle className="h-4 w-4 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-blue-900">Important Security Notes</p>
                      <ul className="text-xs text-blue-800 mt-1 space-y-1">
                        <li>• Accountant credentials are shown here for city-wise access and can be updated if needed</li>
                        <li>• Use "Copy New" to copy the current password or "Generate" to create a new one</li>
                        <li>• Use "Copy Last" to retrieve the most recently saved password</li>
                        <li>• Click "Open Panel" to directly navigate to the login page</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Role Switcher & Search */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-100">
                    <button
                      onClick={() => setSecurityRole('manager')}
                      className={`px-6 py-3 rounded-xl text-sm font-black uppercase tracking-wider transition-all duration-300 active:scale-95 ${
                        securityRole === 'manager'
                          ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/30'
                          : 'bg-transparent text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <UserCircle2 className="h-4 w-4" />
                        Manager Panel
                      </div>
                    </button>
                    <button
                      onClick={() => setSecurityRole('accountant')}
                      className={`px-6 py-3 rounded-xl text-sm font-black uppercase tracking-wider transition-all duration-300 active:scale-95 ${
                        securityRole === 'accountant'
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/30'
                          : 'bg-transparent text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4" />
                        Accountant Panel
                      </div>
                    </button>
                  </div>

                  <div className="flex-1 w-full sm:w-auto sm:ml-auto">
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={securityQuery}
                        onChange={(e) => setSecurityQuery(e.target.value)}
                        placeholder="Search by city or email..."
                        className="w-full sm:w-72 rounded-xl border border-slate-200 bg-white pl-11 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Stats Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Cities</p>
                  <p className="text-3xl font-black text-slate-900 mt-2">{SERVICE_CITIES.length}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Role</p>
                  <p className="text-2xl font-black text-slate-900 mt-2 capitalize">{securityRole}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Configured</p>
                  <p className="text-3xl font-black text-emerald-600 mt-2">
                    {SERVICE_CITIES.filter((city) => {
                      const citySlug = normalizePortalCity(city);
                      const key = `${securityRole}_${citySlug}`;
                      return portalCredentialMap.has(key);
                    }).length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Pending Setup</p>
                  <p className="text-3xl font-black text-amber-600 mt-2">
                    {SERVICE_CITIES.filter((city) => {
                      const citySlug = normalizePortalCity(city);
                      const key = `${securityRole}_${citySlug}`;
                      return !portalCredentialMap.has(key);
                    }).length}
                  </p>
                </div>
              </div>

              {/* Credentials Grid */}
              <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {SERVICE_CITIES.filter((city) => {
                  const citySlug = normalizePortalCity(city);
                  const key = `${securityRole}_${citySlug}`;
                  const stored = portalCredentialMap.get(key);
                  const email = stored?.email || '';
                  const q = securityQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    citySlug.includes(q) ||
                    normalizePortalEmail(email).includes(q)
                  );
                }).map((city) => {
                  const citySlug = normalizePortalCity(city);
                  const key = `${securityRole}_${citySlug}`;
                  const stored = portalCredentialMap.get(key);
                  const draft = securityDrafts[key];
                  const emailValue =
                    draft?.email ||
                    stored?.email ||
                    buildSuggestedPortalEmail(securityRole, citySlug);
                  const passwordValue =
                    draft?.password ||
                    stored?.password ||
                    (securityRole === 'accountant'
                      ? getDefaultAccountantPassword(citySlug)
                      : '');
                  const showPassword = draft?.showPassword || false;
                  const saving = draft?.saving || false;
                  const lastPassword = draft?.lastSetPassword;
                  const lastError = draft?.lastError;
                  const isConfigured = !!stored?.email;
                  const isOfficialAccountant = isOfficialAccountantPortalEmail(emailValue);
                  
                  return (
                    <article
                      key={key}
                      className={`rounded-3xl border-2 bg-white shadow-sm transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 overflow-hidden ${
                        isConfigured
                          ? 'border-emerald-200 bg-gradient-to-br from-white to-emerald-50/30'
                          : 'border-slate-200 bg-gradient-to-br from-white to-slate-50/30'
                      }`}
                    >
                      {/* Card Header */}
                      <div className={`px-6 py-4 border-b-2 ${
                        isConfigured ? 'border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50' : 'border-slate-200 bg-gradient-to-r from-slate-50 to-gray-50'
                      }`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <div className={`h-12 w-12 rounded-xl flex items-center justify-center flex-shrink-0 ${
                              isConfigured
                                ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/30'
                                : 'bg-gradient-to-br from-slate-400 to-slate-500 shadow-lg shadow-slate-400/30'
                            }`}>
                              <MapPin className="h-6 w-6 text-white" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-xl font-black text-slate-900 tracking-tight capitalize">
                                {citySlug}
                              </h3>
                              <div className="flex items-center gap-2 mt-1">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                                  isConfigured
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-amber-100 text-amber-700'
                                }`}>
                                  <div className={`h-2 w-2 rounded-full ${
                                    isConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                                  }`} />
                                  {isConfigured ? 'Active' : 'Not Configured'}
                                </span>
                                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                                  securityRole === 'manager'
                                    ? 'bg-orange-100 text-orange-700'
                                    : 'bg-blue-100 text-blue-700'
                                }`}>
                                  {securityRole}
                                </span>
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => openPortalLogin(securityRole, emailValue, lastPassword)}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all active:scale-95 shadow-lg ${
                              securityRole === 'manager'
                                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-500/30 hover:shadow-xl'
                                : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-emerald-500/30 hover:shadow-xl'
                            }`}
                            title="Open portal login"
                          >
                            <Lock className="h-4 w-4" />
                            Open Panel
                          </button>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="px-6 py-5 space-y-5">
                        {/* Email Field */}
                        <div>
                          <label className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
                            <Mail className="h-3.5 w-3.5" />
                            Login Email
                          </label>
                          <div className="mt-2 flex items-center gap-2">
                            <div className="relative flex-1">
                              <input
                                value={emailValue}
                                onChange={(e) =>
                                  updateSecurityDraft(key, {
                                    email: e.target.value,
                                    lastError: ''
                                  })
                                }
                                placeholder={buildSuggestedPortalEmail(securityRole, citySlug)}
                                className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                              />
                            </div>
                            <button
                              onClick={() => handleCopy(normalizePortalEmail(emailValue))}
                              className="px-4 py-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-black uppercase tracking-wider hover:bg-slate-200 transition-all active:scale-95 border-2 border-slate-200"
                              title="Copy email"
                            >
                              Copy
                            </button>
                          </div>
                        </div>

                        {/* Password Field */}
                        <div>
                          <label className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
                            <Lock className="h-3.5 w-3.5" />
                            Password
                          </label>
                          <div className="mt-2 space-y-3">
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <input
                                  type={showPassword ? 'text' : 'password'}
                                  value={passwordValue}
                                  onChange={(e) =>
                                    updateSecurityDraft(key, {
                                      password: e.target.value,
                                      lastError: ''
                                    })
                                  }
                                  placeholder="Enter new password (optional)"
                                  className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 pr-24 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all"
                                />
                                <button
                                  onClick={() =>
                                    updateSecurityDraft(key, (prev) => ({
                                      showPassword: !prev.showPassword
                                    }))
                                  }
                                  className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-black uppercase tracking-wider hover:bg-slate-200 transition-all active:scale-95"
                                >
                                  {showPassword ? 'Hide' : 'Show'}
                                </button>
                              </div>
                            </div>
                            
                            {/* Password Actions */}
                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={() =>
                                  updateSecurityDraft(key, { password: generatePassword() })
                                }
                                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-500 text-white text-xs font-black uppercase tracking-wider hover:shadow-lg transition-all active:scale-95 shadow-md shadow-blue-500/20"
                              >
                                🔐 Generate
                              </button>
                              <button
                                onClick={() => passwordValue && handleCopy(passwordValue)}
                                className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-black uppercase tracking-wider hover:bg-slate-200 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed border-2 border-slate-200"
                                disabled={!passwordValue}
                              >
                                📋 Copy New
                              </button>
                              <button
                                onClick={() => lastPassword && handleCopy(lastPassword)}
                                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-black uppercase tracking-wider hover:shadow-lg transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-emerald-500/20"
                                disabled={!lastPassword}
                                title="Copy last set password (shown once in this session)"
                              >
                                ⚡ Copy Last
                              </button>
                            </div>
                            {isOfficialAccountant && !draft?.password && !stored?.password && (
                              <p className="text-xs text-slate-500">
                                Default accountant password loaded from the official list.
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Error Message */}
                        {lastError && (
                          <div className="rounded-xl border-2 border-rose-200 bg-gradient-to-r from-rose-50 to-red-50 px-4 py-3">
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="h-4 w-4 text-rose-600 flex-shrink-0 mt-0.5" />
                              <p className="text-sm font-medium text-rose-700">
                                {lastError}
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Save Button & Metadata */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-4 border-t-2 border-slate-200">
                          <div className="text-xs text-slate-500 space-y-1">
                            {stored?.updatedAt ? (
                              <div className="flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                <span>Updated: {formatDate(stored.updatedAt)} • {formatTime(stored.updatedAt)}</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                                <span>Not configured yet</span>
                              </div>
                            )}
                            {stored?.updatedBy ? (
                              <div className="truncate">By: {stored.updatedBy}</div>
                            ) : null}
                          </div>

                          <button
                            onClick={() => savePortalAccount(securityRole, citySlug)}
                            disabled={saving}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black uppercase tracking-wider hover:shadow-xl hover:shadow-emerald-500/40 transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-lg shadow-emerald-500/30 active:scale-95"
                          >
                            {saving ? (
                              <>
                                <div className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                                Saving...
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="h-5 w-5" />
                                Save & Deploy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            </>
          ) : activePanel === 'riders' ? (
            <>
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-2">
                    Rider Applications
                  </h2>
                  <p className="text-sm text-slate-500 mt-2">
                    Review rider signups, approve accounts, and monitor workloads.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-sm text-slate-500">
                    Total riders: {riderCounts.all}
                  </div>
                  {isOwnerPortal && (
                    <button
                      onClick={() => {
                        if (window.confirm('Are you sure you want to clear all rider applications?')) {
                          handleRiderClear();
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                      Clear Riders
                    </button>
                  )}
                </div>
              </div>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: 'all', label: 'All', count: riderCounts.all },
                  { key: 'pending', label: 'Pending', count: riderCounts.pending },
                  { key: 'approved', label: 'Approved', count: riderCounts.approved },
                  { key: 'rejected', label: 'Rejected', count: riderCounts.rejected }
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setRiderStatusFilter(item.key)}
                    className={`rounded-2xl border p-4 text-left transition-all hover:-translate-y-1 ${
                      riderStatusFilter === item.key
                        ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-900/10'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}>
                    <div className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      {item.label}
                    </div>
                    <div className="text-2xl font-semibold mt-2">
                      {item.count ?? 0}
                    </div>
                  </button>
                ))}
              </section>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    key: 'punjab',
                    label: 'Punjab Riders',
                    count: riderProvinceCounts.punjab,
                    className:
                      'border-emerald-200 bg-emerald-50 text-emerald-700'
                  },
                  {
                    key: 'sindh',
                    label: 'Sindh Riders',
                    count: riderProvinceCounts.sindh,
                    className:
                      'border-blue-200 bg-blue-50 text-blue-700'
                  },
                  {
                    key: 'kpk',
                    label: 'KP Riders',
                    count: riderProvinceCounts.kpk,
                    className:
                      'border-amber-200 bg-amber-50 text-amber-700'
                  },
                  {
                    key: 'balochistan',
                    label: 'Balochistan Riders',
                    count: riderProvinceCounts.balochistan,
                    className:
                      'border-rose-200 bg-rose-50 text-rose-700'
                  }
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => {
                      setRiderProvinceFilter(item.key as typeof riderProvinceFilter);
                      setRiderCityFilter('all');
                    }}
                    className={`rounded-2xl border p-4 text-left transition-all hover:-translate-y-1 ${
                      riderProvinceFilter === item.key
                        ? 'shadow-lg shadow-slate-900/10 ring-2 ring-slate-900/10'
                        : 'shadow-sm'
                    } ${item.className}`}>
                    <div className="text-xs uppercase tracking-[0.2em]">
                      {item.label}
                    </div>
                    <div className="text-2xl font-semibold mt-2">
                      {item.count}
                    </div>
                  </button>
                ))}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur p-4 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 text-sm font-semibold text-slate-700">
                    Province
                    <select
                      value={riderProvinceFilter}
                      onChange={(e) => {
                        const next = e.target.value as typeof riderProvinceFilter;
                        setRiderProvinceFilter(next);
                        if (next !== 'all') {
                          setRiderCityFilter('all');
                        }
                      }}
                      className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      <option value="punjab">Punjab</option>
                      <option value="sindh">Sindh</option>
                      <option value="kpk">KP</option>
                      <option value="balochistan">Balochistan</option>
                    </select>
                  </div>
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 text-sm font-semibold text-slate-700">
                    Status
                    <select
                      value={riderStatusFilter}
                      onChange={(e) => setRiderStatusFilter(e.target.value)}
                      className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      {riderStatusOptions.map((status) => (
                        <option key={status.key} value={status.key}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 text-sm font-semibold text-slate-700">
                    City
                    <select
                      value={riderCityFilter}
                      onChange={(e) => {
                        setRiderCityFilter(e.target.value);
                        if (e.target.value !== 'all') {
                          setRiderProvinceFilter('all');
                        }
                      }}
                      className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      {riderCityOptions.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {filteredRiders.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center text-slate-600">
                  No riders found for this filter.
                </div>
              )}

              <section className="grid gap-8 lg:grid-cols-2">
                {filteredRiders.map((rider) => {
                  const stats =
                    (rider.authUid && riderStats[rider.authUid]) || {
                      total: 0,
                      byStatus: buildEmptyStatusCounts()
                    };
                  return (
                    <div
                      key={rider.id}
                      className="group relative overflow-hidden rounded-[2.5rem] bg-white border border-slate-200/60 p-8 space-y-7 transition-all duration-500 hover:shadow-2xl hover:-translate-y-2">
                      <div className="absolute top-0 right-0 -mr-16 -mt-16 h-48 w-48 rounded-full bg-slate-50 transition-transform duration-700 group-hover:scale-150 opacity-0 group-hover:opacity-100" />
                      
                      <div className="relative flex items-start justify-between gap-6">
                        <div className="space-y-3">
                          <p className="text-[10px] font-black uppercase tracking-[0.4em] text-blue-500">
                            Rider Profile
                          </p>
                          <h3 className="text-2xl font-black text-slate-900 tracking-tighter leading-none">
                            {rider.fullName}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 mt-4">
                            <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${riderStatusBadge[rider.status]}`}>
                              {rider.status}
                            </span>
                            <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border ${rider.authUid ? 'border-emerald-200 bg-emerald-50 text-emerald-600' : 'border-slate-200 bg-slate-50 text-slate-400'}`}>
                              {rider.authUid ? 'Active' : 'Pending Access'}
                            </span>
                          </div>
                        </div>
                        <div className="h-16 w-16 rounded-[1.25rem] bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500 shadow-inner group-hover:rotate-6 group-hover:shadow-blue-500/20">
                          <UserCircle2 className="h-8 w-8" />
                        </div>
                      </div>

                      <div className="relative grid grid-cols-2 gap-4">
                        <div className="p-5 rounded-[1.5rem] bg-slate-50 border border-slate-100 group-hover:bg-white transition-colors duration-300">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1.5">
                            <MapPin className="h-3 w-3" /> Location
                          </p>
                          <p className="text-sm font-black text-slate-800">{rider.city}</p>
                          <p className="text-[11px] font-bold text-slate-500 mt-1">{rider.area}</p>
                        </div>
                        <div className="p-5 rounded-[1.5rem] bg-slate-50 border border-slate-100 group-hover:bg-white transition-colors duration-300">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1.5">
                            <Phone className="h-3 w-3" /> Contact
                          </p>
                          <p className="text-sm font-black text-slate-800">{rider.mobile}</p>
                          <p className="text-[11px] font-bold text-slate-500 mt-1 truncate">{rider.cnic}</p>
                        </div>
                      </div>

                      <div className="relative grid grid-cols-2 gap-4">
                        <div className="p-5 rounded-[1.5rem] bg-blue-50/50 border border-blue-100 group-hover:bg-white transition-colors duration-300">
                          <p className="text-[9px] font-black uppercase tracking-widest text-blue-600 mb-3 flex items-center gap-1.5">
                            <Truck className="h-3 w-3" /> Vehicle
                          </p>
                          <p className="text-sm font-black text-slate-800">{rider.vehicleType}</p>
                          <p className="text-[11px] font-bold text-slate-500 mt-1">{rider.vehicleNumber}</p>
                        </div>
                        <div className="p-5 rounded-[1.5rem] bg-amber-50/50 border border-amber-100 group-hover:bg-white transition-colors duration-300">
                          <p className="text-[9px] font-black uppercase tracking-widest text-amber-600 mb-3 flex items-center gap-1.5">
                            <History className="h-3 w-3" /> Assigned
                          </p>
                          <p className="text-2xl font-black text-slate-900 leading-none">{stats.total}</p>
                          <p className="text-[10px] font-bold text-slate-500 mt-2">Total Parcels</p>
                        </div>
                      </div>

                      {isOwnerPortal && (
                        <div className="relative flex flex-wrap items-center gap-3 pt-2">
                          <button
                            onClick={() => handleRiderStatusChange(rider.id, 'approved')}
                            className="flex-1 px-6 py-4 rounded-2xl bg-emerald-600 text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 hover:shadow-emerald-500/40 transition-all active:scale-95">
                            Approve
                          </button>
                          <button
                            onClick={() => handleRiderStatusChange(rider.id, 'rejected')}
                            className="flex-1 px-6 py-4 rounded-2xl bg-rose-600 text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-rose-600/20 hover:bg-rose-500 hover:shadow-rose-500/40 transition-all active:scale-95">
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            </>
          ) : activePanel === 'receipts' ? (
            <>
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
                    Delivery Receipts
                  </p>
                  <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-2">
                    Delivered Parcels History
                  </h2>
                  <p className="text-sm text-slate-500 mt-2">
                    View rider delivery history and download parcel receipts.
                  </p>
                </div>
                <div className="text-sm text-slate-500">
                  Total receipts: {deliveryReceipts.length}
                </div>
              </div>

              {deliveryReceipts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center text-slate-600">
                  No delivered parcels yet.
                </div>
              ) : (
                <section className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
                  {deliveryReceipts.map((booking) => (
                    <div
                      key={booking.trackingId}
                      className="group relative overflow-hidden rounded-[2.5rem] bg-white border border-slate-200/60 p-8 space-y-6 transition-all duration-500 hover:shadow-2xl hover:-translate-y-2"
                    >
                      <div className="absolute top-0 right-0 -mr-16 -mt-16 h-48 w-48 rounded-full bg-slate-50 transition-transform duration-700 group-hover:scale-150 opacity-0 group-hover:opacity-100" />
                      
                      <div className="relative flex items-start justify-between gap-4">
                        <div className="space-y-2">
                          <p className="text-[10px] font-black uppercase tracking-[0.4em] text-emerald-600">
                            Delivered Parcel
                          </p>
                          <h3 className="text-xl font-black text-slate-900 tracking-tighter">
                            {booking.trackingId}
                          </h3>
                          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                            Parcel Code: {booking.parcelCode || '-'}
                          </p>
                        </div>
                        <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-sm">
                          <BadgeCheck className="h-6 w-6" />
                        </div>
                      </div>

                      <div className="relative p-5 rounded-[1.5rem] bg-slate-50 border border-slate-100 group-hover:bg-white transition-colors duration-300">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center shadow-sm text-slate-400">
                            <UserCircle2 className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Rider</p>
                            <p className="text-sm font-black text-slate-800">{booking.assignedRiderName || 'Unknown'}</p>
                          </div>
                        </div>
                      </div>

                      <div className="relative grid grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl bg-slate-50/50 border border-slate-100">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Recipient</p>
                          <p className="text-xs font-bold text-slate-700 mt-1 truncate">{booking.receiverName}</p>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-50/50 border border-slate-100">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Amount</p>
                          <p className="text-xs font-bold text-emerald-600 mt-1">Rs. {booking.codAmount || 0}</p>
                        </div>
                      </div>

                      <div className="relative flex flex-col gap-3">
                        <button
                          onClick={() => handleDownloadSlip(booking)}
                          className="w-full px-6 py-4 rounded-2xl bg-slate-900 text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-slate-900/20 hover:bg-slate-800 transition-all active:scale-95">
                          Download Receipt
                        </button>
                        <p className="text-[10px] text-center font-bold text-slate-400 uppercase tracking-widest">
                          Delivered on {formatDate(booking.statusHistory.find(h => h.status === 'delivered')?.at || booking.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </>
          ) : activePanel === 'complaints' ? (
            <>
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
                    Complaints Center
                  </p>
                  <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-2">
                    Merchant Complaints
                  </h2>
                  <p className="text-sm text-slate-500 mt-2">
                    Review issues submitted by merchants and jump to their profile.
                  </p>
                </div>
                <div className="text-sm text-slate-500">
                  Total: {filteredComplaints.length}
                </div>
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur p-4 shadow-sm">
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full min-w-[980px] text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-[0.2em] text-slate-400">
                        <th className="pb-3">Date</th>
                        <th className="pb-3">Merchant</th>
                        <th className="pb-3">Contact</th>
                        <th className="pb-3">Subject</th>
                        <th className="pb-3">Complaint</th>
                        <th className="pb-3">Priority</th>
                        <th className="pb-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredComplaints.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50">
                          <td className="py-3 text-slate-600">
                            {formatDate(entry.createdAt)} {formatTime(entry.createdAt)}
                          </td>
                          <td className="py-3 text-slate-800 font-semibold">
                            {entry.merchantName || 'Merchant'}
                          </td>
                          <td className="py-3 text-slate-600">
                            <div>{entry.email || '-'}</div>
                            <div>{entry.phone || '-'}</div>
                          </td>
                          <td className="py-3 text-slate-800 font-semibold">
                            {entry.subject}
                          </td>
                          <td className="py-3 text-slate-600">
                            {entry.message.length > 120
                              ? `${entry.message.slice(0, 120)}...`
                              : entry.message}
                          </td>
                          <td className="py-3">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-semibold ${complaintPriorityBadge(
                                entry.priority
                              )}`}>
                              {entry.priority}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              onClick={() => handleOpenMerchant(entry.accountId)}
                              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800">
                              Open Merchant
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredComplaints.length === 0 && (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-6 text-center text-sm text-slate-500">
                            No complaints submitted yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="grid gap-4 lg:hidden">
                  {filteredComplaints.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Merchant
                          </p>
                          <p className="text-base font-semibold text-slate-900 mt-1">
                            {entry.merchantName || 'Merchant'}
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            {formatDate(entry.createdAt)} {formatTime(entry.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold ${complaintPriorityBadge(
                            entry.priority
                          )}`}>
                          {entry.priority}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600">
                        <p className="font-semibold text-slate-800">
                          {entry.subject}
                        </p>
                        <p className="mt-1">
                          {entry.message.length > 160
                            ? `${entry.message.slice(0, 160)}...`
                            : entry.message}
                        </p>
                      </div>
                      <div className="text-xs text-slate-500">
                        <div>{entry.email || '-'}</div>
                        <div>{entry.phone || '-'}</div>
                      </div>
                      <button
                        onClick={() => handleOpenMerchant(entry.accountId)}
                        className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800">
                        Open Merchant
                      </button>
                    </div>
                  ))}
                  {filteredComplaints.length === 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                      No complaints submitted yet.
                    </div>
                  )}
                </div>
              </section>
            </>
          ) : activePanel === 'rider-history' ? (
            <>
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
                    Rider Insights
                  </p>
                  <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-2">
                    Rider History
                  </h2>
                  <p className="text-sm text-slate-500 mt-2">
                    View rider profiles, assignments, and overall performance in one place.
                  </p>
                </div>
                <div className="text-sm text-slate-500">
                  Total riders: {riderCounts.all}
                </div>
              </div>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Total Riders
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderCounts.all}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        All rider profiles
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-slate-900/10 text-slate-900 flex items-center justify-center">
                      <Users className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Approved Riders
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderCounts.approved}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Login active: {approvedActiveRiders.length}
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Pending Riders
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderCounts.pending}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Awaiting review
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                      <Clock className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Suspended Riders
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderCounts.suspended}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Temporarily paused
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
                      <XCircle className="h-5 w-5" />
                    </div>
                  </div>
                </div>
              </section>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Total Assigned
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderHistorySummary.assigned}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Overall parcels assigned
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-slate-900/10 text-slate-900 flex items-center justify-center">
                      <Truck className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Delivered
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderHistorySummary.delivered}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Delivered or paid
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                      <BadgeCheck className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        In Transit
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderHistorySummary.inTransit}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Confirmed / In transit
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                      <BarChart3 className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-lg hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                        Rejected
                      </p>
                      <p className="text-2xl font-semibold text-slate-900 mt-2">
                        {riderHistorySummary.rejected}
                      </p>
                      <p className="text-xs text-slate-500 mt-2">
                        Delivery rejected
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur p-4 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 text-sm font-semibold text-slate-700">
                    Province
                    <select
                      value={riderProvinceFilter}
                      onChange={(e) => {
                        const next = e.target.value as typeof riderProvinceFilter;
                        setRiderProvinceFilter(next);
                        if (next !== 'all') {
                          setRiderCityFilter('all');
                        }
                      }}
                      className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      <option value="punjab">Punjab</option>
                      <option value="sindh">Sindh</option>
                      <option value="kpk">KP</option>
                      <option value="balochistan">Balochistan</option>
                    </select>
                  </div>
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 text-sm font-semibold text-slate-700">
                    Status
                    <select
                      value={riderStatusFilter}
                      onChange={(e) => setRiderStatusFilter(e.target.value)}
                      className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      {riderStatusOptions.map((status) => (
                        <option key={status.key} value={status.key}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 text-sm font-semibold text-slate-700">
                    City
                    <select
                      value={riderCityFilter}
                      onChange={(e) => {
                        setRiderCityFilter(e.target.value);
                        if (e.target.value !== 'all') {
                          setRiderProvinceFilter('all');
                        }
                      }}
                      className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                      <option value="all">All</option>
                      {riderCityOptions.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    onClick={() => {
                      setRiderProvinceFilter('all');
                      setRiderStatusFilter('all');
                      setRiderCityFilter('all');
                      setRiderQuery('');
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50">
                    Reset Filters
                  </button>
                </div>
              </section>

              {riderHistoryRows.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center text-slate-600">
                  No riders found for this filter.
                </div>
              ) : (
                <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {riderHistoryRows.map(({ rider, summary, lastAssigned }) => (
                    <div
                      key={rider.id}
                      className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Rider
                          </p>
                          <h3 className="text-base sm:text-lg font-semibold text-slate-900 mt-1">
                            {rider.fullName}
                          </h3>
                          <p className="text-xs text-slate-500 mt-1">
                            {rider.city || '-'}
                            {rider.area ? ` • ${rider.area}` : ''}
                          </p>
                          <p className="text-xs text-slate-500">
                            CNIC: {rider.cnic}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${riderStatusBadge[rider.status]}`}>
                            {rider.status}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {rider.authUid ? 'Login active' : 'Login pending'}
                          </span>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2 text-sm">
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Contact
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-1.5">
                            {rider.mobile || '-'}
                          </p>
                          <p className="text-xs text-slate-500">
                            {rider.email || '-'}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                            Vehicle
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-1.5">
                            {rider.vehicleType} • {rider.vehicleModel}
                          </p>
                          <p className="text-xs text-slate-500">
                            {rider.vehicleNumber ||
                              rider.vehicleRegistrationNumber ||
                              '-'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-3 text-sm">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                          Performance
                        </p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                            <span className="text-xs text-slate-500">
                              Assigned
                            </span>
                            <span className="text-xs font-semibold text-slate-900">
                              {summary.total}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                            <span className="text-xs text-slate-500">
                              Delivered
                            </span>
                            <span className="text-xs font-semibold text-slate-900">
                              {summary.delivered}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                            <span className="text-xs text-slate-500">
                              In Transit
                            </span>
                            <span className="text-xs font-semibold text-slate-900">
                              {summary.inTransit}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                            <span className="text-xs text-slate-500">
                              Pending
                            </span>
                            <span className="text-xs font-semibold text-slate-900">
                              {summary.pending}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                            <span className="text-xs text-slate-500">
                              Rejected
                            </span>
                            <span className="text-xs font-semibold text-slate-900">
                              {summary.rejected}
                            </span>
                          </div>
                        </div>
                        <p className="mt-2 text-xs text-slate-500">
                          Last assigned:{' '}
                          {lastAssigned ? formatDateTime(lastAssigned) : 'No assignments yet'}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-500">
                        <div>Joined: {formatDateTime(rider.createdAt)}</div>
                        <div>Address: {rider.fullAddress || '-'}</div>
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </>
          ) : activePanel === 'franchise' ? (
            <>
              <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-orange-500 via-orange-500 to-rose-500 flex items-center justify-center shadow-lg shadow-orange-500/20">
                      <Building2 className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.45em] text-orange-500">
                        Franchise Management
                      </p>
                      <h2 className="text-2xl lg:text-4xl font-black text-slate-900 tracking-tight">
                        Franchise Applications
                      </h2>
                    </div>
                  </div>
                  <p className="text-sm lg:text-base text-slate-600 max-w-2xl">
                    Manage and monitor all franchise applications in one clean, organized space.
                  </p>
                </div>
                <a
                  href="/franchise"
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-full bg-slate-900 text-white text-sm font-semibold shadow-lg shadow-slate-900/10 hover:bg-slate-800 transition-colors whitespace-nowrap">
                  Open Franchise Page
                </a>
              </div>

              {/* Filters */}
              <div className="flex flex-col xl:flex-row gap-3 rounded-3xl border border-slate-200 bg-white/80 p-3 shadow-sm">
                <div className="flex-1">
                  <input
                    type="text"
                    value={franchiseQuery}
                    onChange={(e) => setFranchiseQuery(e.target.value)}
                    placeholder="Search by name, city, email, mobile..."
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/80 focus:border-orange-400 focus:outline-none focus:ring-4 focus:ring-orange-500/10 transition-all"
                  />
                </div>
                <select
                  value={franchiseStatusFilter}
                  onChange={(e) => setFranchiseStatusFilter(e.target.value)}
                  className="px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/80 focus:border-orange-400 focus:outline-none focus:ring-4 focus:ring-orange-500/10 transition-all"
                >
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="contacted">Contacted</option>
                </select>
                <select
                  value={franchiseCityFilter}
                  onChange={(e) => setFranchiseCityFilter(e.target.value)}
                  className="px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/80 focus:border-orange-400 focus:outline-none focus:ring-4 focus:ring-orange-500/10 transition-all"
                >
                  <option value="all">All Cities</option>
                  <option value="Lahore">Lahore</option>
                  <option value="Karachi">Karachi</option>
                  <option value="Islamabad">Islamabad</option>
                  <option value="Rawalpindi">Rawalpindi</option>
                  <option value="Faisalabad">Faisalabad</option>
                  <option value="Multan">Multan</option>
                  <option value="Peshawar">Peshawar</option>
                  <option value="Quetta">Quetta</option>
                </select>
              </div>

              {/* Error Message */}
              {franchiseLoadError && (
                <div className="bg-rose-50 border-2 border-rose-200 rounded-xl p-4">
                  <p className="text-sm text-rose-800 font-medium">{franchiseLoadError}</p>
                </div>
              )}

              {/* Applications List */}
              <div className="space-y-4">
                {franchiseApplications
                  .filter((app) => {
                    if (franchiseStatusFilter !== 'all' && app.status !== franchiseStatusFilter) return false;
                    if (franchiseCityFilter !== 'all' && app.franchiseCity !== franchiseCityFilter) return false;
                    if (franchiseQuery) {
                      const q = franchiseQuery.toLowerCase();
                      return (
                        app.fullName.toLowerCase().includes(q) ||
                        app.emailAddress.toLowerCase().includes(q) ||
                        app.mobileNumber.includes(q) ||
                        app.franchiseCity.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  })
                  .map((app) => (
                    <div key={app.id} className="group bg-white border border-slate-200 rounded-[1.75rem] p-6 shadow-sm hover:shadow-2xl hover:-translate-y-0.5 transition-all duration-300">
                      {/* Header */}
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
                        <div className="flex items-start gap-4">
                          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-orange-500 via-orange-500 to-rose-500 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-orange-500/15">
                            {app.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="text-lg font-black text-slate-900 tracking-tight">{app.fullName}</h3>
                            <p className="text-sm text-slate-600">Father: {app.fatherName}</p>
                            <p className="text-xs text-slate-500 mt-0.5">CNIC: {app.cnicNumber}</p>
                          </div>
                        </div>
                        <span className={`inline-flex items-center px-4 py-2 rounded-full text-[11px] font-black uppercase tracking-[0.25em] ${
                          app.status === 'pending' ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70' :
                          app.status === 'approved' ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70' :
                          app.status === 'rejected' ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70' :
                          'bg-sky-50 text-sky-700 ring-1 ring-sky-200/70'
                        }`}>
                          {app.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mb-4">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedFranchiseId((prev) =>
                              prev === app.id ? null : app.id
                            )
                          }
                          className="px-4 py-2.5 rounded-full bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors shadow-sm">
                          {expandedFranchiseId === app.id ? 'Hide Details' : 'View Details'}
                        </button>
                        <a
                          href={`tel:${app.mobileNumber}`}
                          className="px-4 py-2.5 bg-slate-100 text-slate-700 text-sm font-semibold rounded-full hover:bg-slate-200 transition-colors">
                          Call
                        </a>
                        <a
                          href={`mailto:${app.emailAddress}`}
                          className="px-4 py-2.5 bg-slate-100 text-slate-700 text-sm font-semibold rounded-full hover:bg-slate-200 transition-colors">
                          Email
                        </a>
                      </div>

                      {expandedFranchiseId === app.id && (
                        <div className="space-y-4 border-t border-slate-200 pt-5">
                          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-2">
                            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-blue-50 to-white p-4 shadow-sm">
                              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-600 mb-3">Contact</p>
                              <div className="space-y-2.5 text-sm">
                                <p><span className="font-semibold text-slate-700">Email:</span> {app.emailAddress}</p>
                                <p><span className="font-semibold text-slate-700">Mobile:</span> {app.mobileNumber}</p>
                                <p><span className="font-semibold text-slate-700">City:</span> {app.franchiseCity}</p>
                                <p><span className="font-semibold text-slate-700">Area:</span> {app.franchiseArea}</p>
                                <p><span className="font-semibold text-slate-700">Shop:</span> {app.shopAddress}</p>
                              </div>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm">
                              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-emerald-600 mb-3">Business</p>
                              <div className="space-y-2.5 text-sm">
                                <p><span className="font-semibold text-slate-700">Type:</span> {app.businessType}</p>
                                <p><span className="font-semibold text-slate-700">Experience:</span> {app.experienceYears} years</p>
                                <p><span className="font-semibold text-slate-700">Courier Experience:</span> {app.previousCourierExperience ? 'Yes' : 'No'}</p>
                                <p><span className="font-semibold text-slate-700">Budget:</span> PKR {app.investmentBudget?.toLocaleString()}</p>
                                <p><span className="font-semibold text-slate-700">Source:</span> {app.investmentSource || 'Not specified'}</p>
                              </div>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-violet-50 to-white p-4 shadow-sm">
                              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-violet-600 mb-3">Operations</p>
                              <div className="space-y-2.5 text-sm">
                                <p><span className="font-semibold text-slate-700">Staff:</span> {app.staffCount}</p>
                                <p><span className="font-semibold text-slate-700">Delivery Riders:</span> {app.deliveryRiders ? 'Available' : 'Not Available'}</p>
                                <p><span className="font-semibold text-slate-700">Vehicles:</span> {app.vehiclesAvailable || 'None'}</p>
                                <p><span className="font-semibold text-slate-700">Internet & Computer:</span> {app.internetComputer ? 'Available' : 'Not Available'}</p>
                              </div>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-orange-50 to-white p-4 shadow-sm">
                              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-orange-600 mb-3">Additional</p>
                              <div className="space-y-2.5 text-sm">
                                <p><span className="font-semibold text-slate-700">Why Join:</span> {app.whyFranchise || 'Not provided'}</p>
                                <p><span className="font-semibold text-slate-700">Start Date:</span> {app.startDate ? new Date(app.startDate).toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Not specified'}</p>
                                <p><span className="font-semibold text-slate-700">Signature:</span> {app.signature || 'Not provided'}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-100">
                        {app.status === 'pending' && (
                          <>
                            <button
                              onClick={async () => {
                                try {
                                  await updateFranchiseStatus(app.id, 'approved');
                                  alert('✅ Application approved successfully!');
                                } catch (error) {
                                  alert('❌ Failed to approve application');
                                }
                              }}
                              className="px-4 py-2 bg-emerald-500 text-white text-sm font-bold rounded-lg hover:bg-emerald-600 transition-all"
                            >
                              ✓ Approve
                            </button>
                            <button
                              onClick={async () => {
                                try {
                                  await updateFranchiseStatus(app.id, 'contacted');
                                  alert('✅ Marked as contacted!');
                                } catch (error) {
                                  alert('❌ Failed to update status');
                                }
                              }}
                              className="px-4 py-2 bg-blue-500 text-white text-sm font-bold rounded-lg hover:bg-blue-600 transition-all"
                            >
                              📞 Mark Contacted
                            </button>
                            <button
                              onClick={async () => {
                                if (confirm('Are you sure you want to reject this application?')) {
                                  try {
                                    await updateFranchiseStatus(app.id, 'rejected');
                                    alert('✅ Application rejected');
                                  } catch (error) {
                                    alert('❌ Failed to reject application');
                                  }
                                }
                              }}
                              className="px-4 py-2 bg-rose-500 text-white text-sm font-bold rounded-lg hover:bg-rose-600 transition-all"
                            >
                              ✕ Reject
                            </button>
                          </>
                        )}
                        <a
                          href={`tel:${app.mobileNumber}`}
                          className="px-4 py-2 bg-slate-100 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-200 transition-all"
                        >
                          📱 Call
                        </a>
                        <a
                          href={`mailto:${app.emailAddress}`}
                          className="px-4 py-2 bg-slate-100 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-200 transition-all"
                        >
                          📧 Email
                        </a>
                      </div>

                      {/* Timestamp */}
                      <div className="mt-4 pt-4 border-t border-slate-200">
                        <p className="text-xs text-slate-500">
                          Applied: {new Date(app.createdAt).toLocaleDateString('en-PK', { 
                            year: 'numeric', 
                            month: 'long', 
                            day: 'numeric' 
                          })}
                        </p>
                      </div>
                    </div>
                  ))}

                {franchiseApplications.filter((app) => {
                  if (franchiseStatusFilter !== 'all' && app.status !== franchiseStatusFilter) return false;
                  if (franchiseCityFilter !== 'all' && app.franchiseCity !== franchiseCityFilter) return false;
                  if (franchiseQuery) {
                    const q = franchiseQuery.toLowerCase();
                    return (
                      app.fullName.toLowerCase().includes(q) ||
                      app.emailAddress.toLowerCase().includes(q) ||
                      app.mobileNumber.includes(q) ||
                      app.franchiseCity.toLowerCase().includes(q)
                    );
                  }
                  return true;
                }).length === 0 && (
                  <div className="text-center py-16">
                    <Building2 className="h-16 w-16 text-slate-300 mx-auto mb-4" />
                    <p className="text-lg font-bold text-slate-600">No franchise applications found</p>
                    <p className="text-sm text-slate-500 mt-2">Applications will appear here when users submit the form</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
                    Booking Slip Center
                  </p>
                  <h2 className="text-3xl lg:text-4xl font-semibold text-slate-900 mt-2">
                    Booking Slips
                  </h2>
                  <p className="text-sm text-slate-500 mt-2">
                    Print or download courier slips for COD and Non COD shipments.
                  </p>
                </div>
                <div className="inline-flex rounded-full border border-slate-200 bg-white/80 p-1 shadow-sm">
                  <button
                    onClick={() => setSlipTab('cod')}
                    className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                      slipTab === 'cod'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}>
                    COD Slips ({bookingData.filter((booking) => isCodBookingVisible(booking)).length})
                  </button>
                  <button
                    onClick={() => setSlipTab('non-cod')}
                    className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                      slipTab === 'non-cod'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}>
                    Non COD Slips ({bookingData.filter((booking) => isNonCodBooking(booking)).length})
                  </button>
                </div>
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white/70 backdrop-blur p-4 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={slipQuery}
                      onChange={(e) => setSlipQuery(e.target.value)}
                      placeholder="Search slips by tracking, sender, receiver..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                    />
                  </div>
                </div>
              </section>

              {slipFiltered.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center text-slate-600">
                  No slips yet. New bookings will appear here.
                </div>
              )}

              <div className="grid gap-6">
                {filteredComplaints.map((complaint) => (
                  <div 
                    key={complaint.id}
                    className="group relative overflow-hidden rounded-[2.5rem] bg-white border border-slate-200 shadow-sm p-8 transition-all duration-500 hover:shadow-2xl hover:-translate-y-1"
                  >
                    <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="flex-1 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-rose-100 group-hover:text-rose-600 transition-colors duration-300">
                            <MessageSquare className="h-6 w-6" />
                          </div>
                          <div>
                            <p className="text-[10px] font-black uppercase tracking-[0.4em] text-rose-500">New Complaint</p>
                            <h3 className="text-xl font-black text-slate-900 tracking-tight">{complaint.subject}</h3>
                          </div>
                        </div>
                        
                        <div className="p-6 rounded-[1.5rem] bg-slate-50 border border-slate-100">
                          <p className="text-sm font-medium text-slate-700 leading-relaxed italic">"{complaint.message}"</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                              <Building2 className="h-4 w-4" />
                            </div>
                            <span className="text-sm font-black text-slate-800">{complaint.companyName}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                              <Mail className="h-4 w-4" />
                            </div>
                            <span className="text-sm font-bold text-slate-500">{complaint.email}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                              <Clock className="h-4 w-4" />
                            </div>
                            <span className="text-xs font-bold text-slate-400">{formatDate(complaint.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-row md:flex-col items-center gap-3">
                        <button
                          onClick={() => {
                            setActivePanel('cod');
                            setSelectedAccountId(complaint.accountId || null);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="flex-1 md:w-40 px-6 py-4 rounded-2xl bg-slate-900 text-white text-[11px] font-black uppercase tracking-[0.2em] shadow-lg shadow-slate-900/20 hover:bg-slate-800 transition-all active:scale-95">
                          View Merchant
                        </button>
                        <span className={`px-6 py-4 rounded-2xl text-[11px] font-black uppercase tracking-widest text-center min-w-[120px] ${
                          complaint.priority === 'high' ? 'bg-rose-100 text-rose-600' : 
                          complaint.priority === 'medium' ? 'bg-amber-100 text-amber-600' : 
                          'bg-emerald-100 text-emerald-600'
                        }`}>
                          {complaint.priority} Priority
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      </div>

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6">
            <h3 className="text-xl font-black text-slate-900">
              {confirmAction.title}
            </h3>
            {confirmAction.description && (
              <p className="text-sm text-slate-500 mt-2">
                {confirmAction.description}
              </p>
            )}
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50">
                Cancel
              </button>
              <button
                onClick={() => {
                  confirmAction.onConfirm();
                  setConfirmAction(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold">
                {confirmAction.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
