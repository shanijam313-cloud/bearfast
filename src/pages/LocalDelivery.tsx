import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Package2, Truck, Phone, User2, LocateFixed } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { addBooking } from '../utils/bookingStore';
import { canonicalizeServiceCity } from '../utils/serviceCities';
import { auth } from '../lib/firebase';
import { signInAnonymously } from 'firebase/auth';

type Point = { lat: number; lng: number };
type CityPoint = Point & { label: string };
type DeliveryType = 'LOCAL' | 'INTERCITY';

declare global {
  interface Window {
    google?: any;
    initLocalDeliveryMap?: () => void;
  }
}

const defaultPoint: Point = { lat: 24.8607, lng: 67.0011 };
const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

const toFixedKm = (value: number) => Number(value.toFixed(2));

const CITY_PREFIX_MAP: Record<string, string> = {
  islamabad: 'ISB',
  rawalpindi: 'RWP',
  lahore: 'LHE',
  karachi: 'KHI',
  multan: 'MLT',
  peshawar: 'PWR',
  swabi: 'SWB',
  bannu: 'BNU'
};

const CITY_FALLBACK_POINTS: Record<string, CityPoint> = {
  islamabad: { lat: 33.6844, lng: 73.0479, label: 'Islamabad' },
  rawalpindi: { lat: 33.5651, lng: 73.0169, label: 'Rawalpindi' },
  lahore: { lat: 31.5204, lng: 74.3587, label: 'Lahore' },
  karachi: { lat: 24.8607, lng: 67.0011, label: 'Karachi' },
  multan: { lat: 30.1575, lng: 71.5249, label: 'Multan' },
  peshawar: { lat: 34.0151, lng: 71.5249, label: 'Peshawar' },
  swabi: { lat: 34.1167, lng: 72.4667, label: 'Swabi' },
  bannu: { lat: 32.9862, lng: 70.6048, label: 'Bannu' }
};

const canonicalCity = (value: string) => value.trim().toLowerCase().replace(/\s+/g, '-');

const resolveParcelCodePrefix = (city: string) => {
  const normalized = canonicalCity(city);
  return CITY_PREFIX_MAP[normalized] || 'LDC';
};

const generateLocalParcelCode = (city: string) => {
  const prefix = resolveParcelCodePrefix(city);
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, '0');
  return `${prefix}-${timestamp}${random}`;
};

const normalizePlaceText = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\bpeshaw+w?wr?\b/g, 'peshawar')
    .replace(/\bpeshawer\b/g, 'peshawar')
    .replace(/\bpeshwer\b/g, 'peshawar')
    .replace(/\bhyatabad\b/g, 'hayatabad')
    .replace(/\bsaddar\b/g, 'sadar')
    .replace(/\bmuree\b/g, 'murree')
    .replace(/\brwp\b/g, 'rawalpindi')
    .replace(/\bisb\b/g, 'islamabad')
    .replace(/\blhr\b/g, 'lahore')
    .replace(/\bkhi\b/g, 'karachi');

const CITY_ALIASES: Array<[string, RegExp]> = [
  ['islamabad', /\b(islamabad|isb)\b/i],
  ['rawalpindi', /\b(rawalpindi|rwp)\b/i],
  ['lahore', /\b(lahore|lhr)\b/i],
  ['karachi', /\b(karachi|khi)\b/i],
  ['peshawar', /\b(peshawar|peshawer|peshwer)\b/i],
  ['multan', /\bmultan\b/i],
  ['swabi', /\b(swabi|sawabi)\b/i],
  ['bannu', /\bbannu\b/i]
];

const AREA_ALIASES: Array<[string, RegExp]> = [
  ['karachi', /\b(gulshan[- ]?e[- ]?iqbal|korangi|saddar|sadar|clifton|defence|dha|north nazimabad|nazimabad|landhi|lyari|malir|scheme 33|johar|gulistan[- ]?e[- ]?jauhar|pechs|tariq road|shah faisal|orangi town|surjani town|baldia town|liaquatabad|bahadurabad|bahadurabad)\b/i],
  ['islamabad', /\b(f[- ]?10|f[- ]?11|f[- ]?6|f[- ]?7|f[- ]?8|g[- ]?10|g[- ]?11|g[- ]?6|g[- ]?7|g[- ]?8|g[- ]?9|blue area|bahria town|dha islamabad|e[- ]?11|b[- ]?17|mpchs|i[- ]?\d{1,2}|d[- ]?\d{1,2}|e[- ]?\d{1,2})\b/i],
  ['peshawar', /\b(hayatabad|hyatabad|university town|saddar peshawar|sadar peshawar|tehkal|warsak road|kohat road|ring road peshawar|phase 1|phase 2|phase 3|phase 4|board bazaar|cantt)\b/i],
  ['rawalpindi', /\b(saddar rawalpindi|sadar rawalpindi|murree road|muree road|committee chowk|bahria town rawalpindi|satellite town|chaklala|commercial market|6th road|peshawar road|westridge|mohanpura)\b/i],
  ['lahore', /\b(dha lahore|gulberg|model town|johar town|bahria town lahore|township|faisal town|cantt|cantt lahore|wapda town|ichhra|garden town|valencia|mozang|shadman|allama iqbal town)\b/i],
  ['multan', /\b(dha multan|gulgasht|model town multan|chowk kumharanwala|bosan road|cantt multan|shershah|jail road multan|vehari road|mumtazabad|new multan)\b/i],
  ['swabi', /\b(topi|tordher|tor dher|zaida|mansehra road swabi|sawabi|swabi city|shewa adda|kalu khan|charbagh|maini|marghuz)\b/i],
  ['bannu', /\b(saddar bannu|sadar bannu|ghoriwala|bannu city|kakki|miryan|domel|mandan|jani khel)\b/i]
];

const AREA_CITY_RULES: Array<[string, RegExp]> = [
  ...AREA_ALIASES
];

const AREA_QUALITY_RULES: Array<[string, RegExp]> = [
  ['swabi', /\b(swabi|topi|zaida|tordher|tordar|lahor|kalu khan|gadoon amazai|shewa adda|maneri bala|maneri payan|panjpir|karnal sher killi|marghuz|yar hussain|chota lahor|ismaila|dobian|kotha|gohati|adina|dagi|shagai|turlandi|jhanda|baja|bamkhel|sudher|kaddi|maini|zaida adda|gar munara|shah mansoor|gadoon industrial estate|tarbela dam|swabi-mardan road|swabi-topi road|topi interchange)\b/i],
  ['karachi', /\b(saddar|clifton|dha|gulshan[- ]?e[- ]?iqbal|gulistan[- ]?e[- ]?jauhar|nazimabad|north nazimabad|korangi|landhi|malir|shah faisal colony|liaquatabad|orangi town|pechs|tariq road|north karachi|federal b area|gulberg town|keamari|lyari|scheme 33|surjani town|baldia town)\b/i],
  ['islamabad', /\b(f[- ]?6|f[- ]?7|f[- ]?8|f[- ]?10|f[- ]?11|g[- ]?6|g[- ]?7|g[- ]?8|g[- ]?9|g[- ]?10|g[- ]?11|g[- ]?13|g[- ]?14|i[- ]?8|i[- ]?9|i[- ]?10|h[- ]?8|h[- ]?9|blue area|bahria town|dha islamabad|e[- ]?11|b[- ]?17|mpchs)\b/i],
  ['rawalpindi', /\b(saddar|raja bazaar|murree road|committee chowk|6th road|satellite town|chaklala|westridge|adyala road|peshawar road|bahria town|dha rawalpindi)\b/i],
  ['lahore', /\b(gulberg|model town|johar town|faisal town|township|dha|bahria town|wapda town|valencia|iqbal town|garden town|shadman|cantt|sabzazar|mozang)\b/i],
  ['peshawar', /\b(hayatabad|university town|tehkal|saddar|gulbahar|dabgari gardens|warsak road|kohat road|ring road|board bazaar)\b/i],
  ['multan', /\b(gulgasht|model town|bosan road|cantt|shah rukn[- ]?e[- ]?alam colony|new multan|mumtazabad|vehari road|chowk kumharanwala)\b/i],
  ['bannu', /\b(saddar|cantt|kakki|miryan|domel|ghoriwala|jani khel|mandan|bakakhel)\b/i]
];

const KARACHI_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bgulshan[- ]?e[- ]?iqbal\b/i, { lat: 24.9206, lng: 67.0963 }],
  [/\bkorangi\b/i, { lat: 24.8285, lng: 67.1076 }],
  [/\bsaddar\b/i, { lat: 24.8541, lng: 67.0313 }],
  [/\bclifton\b/i, { lat: 24.8138, lng: 67.0309 }],
  [/\bdefence\b/i, { lat: 24.8020, lng: 67.0480 }],
  [/\bdha\b/i, { lat: 24.8020, lng: 67.0480 }],
  [/\bnorth nazimabad\b/i, { lat: 24.9303, lng: 67.0368 }],
  [/\bnazimabad\b/i, { lat: 24.9208, lng: 67.0214 }],
  [/\blandhi\b/i, { lat: 24.8416, lng: 67.1998 }],
  [/\blyari\b/i, { lat: 24.8625, lng: 66.9930 }],
  [/\bmalir\b/i, { lat: 24.8733, lng: 67.1877 }],
  [/\bscheme 33\b/i, { lat: 24.9351, lng: 67.1667 }],
  [/\bjohar\b/i, { lat: 24.9148, lng: 67.1260 }],
  [/\bgulistan[- ]?e[- ]?jauhar\b/i, { lat: 24.9112, lng: 67.1212 }],
  [/\bnorth karachi\b/i, { lat: 24.9720, lng: 67.0570 }],
  [/\bbahria town karachi\b/i, { lat: 24.7954, lng: 67.1055 }],
  [/\bpechs\b/i, { lat: 24.8701, lng: 67.0603 }],
  [/\bshahrah[- ]?e[- ]?faisal\b/i, { lat: 24.8680, lng: 67.1000 }]
];

const ISLAMABAD_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bf[- ]?10\b/i, { lat: 33.7066, lng: 73.0124 }],
  [/\bg[- ]?11\b/i, { lat: 33.7098, lng: 73.0403 }],
  [/\bf[- ]?11\b/i, { lat: 33.6912, lng: 73.0078 }],
  [/\bg[- ]?10\b/i, { lat: 33.6946, lng: 73.0357 }],
  [/\bblue area\b/i, { lat: 33.7108, lng: 73.0640 }],
  [/\bbahria town\b/i, { lat: 33.5318, lng: 73.1453 }],
  [/\bf[- ]?6\b/i, { lat: 33.7203, lng: 73.0558 }],
  [/\bf[- ]?7\b/i, { lat: 33.7170, lng: 73.0363 }],
  [/\bf[- ]?8\b/i, { lat: 33.7105, lng: 73.0210 }],
  [/\bg[- ]?9\b/i, { lat: 33.7039, lng: 73.0105 }],
  [/\bsector g\b/i, { lat: 33.7039, lng: 73.0105 }],
  [/\bi[- ]?\d{1,2}\b/i, { lat: 33.6844, lng: 73.0479 }],
  [/\bd[- ]?\d{1,2}\b/i, { lat: 33.6844, lng: 73.0479 }],
  [/\be[- ]?\d{1,2}\b/i, { lat: 33.6844, lng: 73.0479 }]
];

const RAWALPINDI_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bsaddar rawalpindi\b/i, { lat: 33.6007, lng: 73.0679 }],
  [/\bmuree road\b/i, { lat: 33.6560, lng: 73.0970 }],
  [/\bcommittee chowk\b/i, { lat: 33.6024, lng: 73.0512 }],
  [/\bchaklala\b/i, { lat: 33.5951, lng: 73.0784 }],
  [/\b6th road\b/i, { lat: 33.6259, lng: 73.0674 }],
  [/\bsatellite town\b/i, { lat: 33.6305, lng: 73.0646 }],
  [/\bbahria town rawalpindi\b/i, { lat: 33.5219, lng: 73.1268 }],
  [/\bpeshawar road\b/i, { lat: 33.6238, lng: 73.0536 }]
];

const LAHORE_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bdha lahore\b/i, { lat: 31.4720, lng: 74.3940 }],
  [/\bgulberg\b/i, { lat: 31.5198, lng: 74.3500 }],
  [/\bmodel town\b/i, { lat: 31.4870, lng: 74.3196 }],
  [/\bjohar town\b/i, { lat: 31.4697, lng: 74.2728 }],
  [/\bfaisal town\b/i, { lat: 31.4980, lng: 74.2920 }],
  [/\bwapda town\b/i, { lat: 31.4487, lng: 74.2667 }],
  [/\btownship\b/i, { lat: 31.4876, lng: 74.3044 }],
  [/\bic hhra\b/i, { lat: 31.5489, lng: 74.3097 }],
  [/\bgarden town\b/i, { lat: 31.5007, lng: 74.3203 }],
  [/\bcantt\b/i, { lat: 31.5155, lng: 74.3927 }]
];

const PESHWAR_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bhayatabad\b/i, { lat: 34.0039, lng: 71.5018 }],
  [/\buniversity town\b/i, { lat: 34.0047, lng: 71.5497 }],
  [/\bsaddar peshawar\b/i, { lat: 34.0106, lng: 71.5720 }],
  [/\bwarsak road\b/i, { lat: 34.0319, lng: 71.5794 }],
  [/\bkohat road\b/i, { lat: 33.9894, lng: 71.5652 }],
  [/\bring road peshawar\b/i, { lat: 34.0084, lng: 71.6021 }],
  [/\bphase 1\b/i, { lat: 34.0010, lng: 71.5055 }],
  [/\bphase 2\b/i, { lat: 34.0060, lng: 71.5105 }],
  [/\bphase 3\b/i, { lat: 34.0110, lng: 71.5155 }],
  [/\bphase 4\b/i, { lat: 34.0160, lng: 71.5205 }],
  [/\btehkal\b/i, { lat: 34.0008, lng: 71.5534 }]
];

const MULTAN_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bdha multan\b/i, { lat: 30.2058, lng: 71.4682 }],
  [/\bgulgasht\b/i, { lat: 30.1812, lng: 71.4956 }],
  [/\bmodel town multan\b/i, { lat: 30.1658, lng: 71.5120 }],
  [/\bchowk kumharanwala\b/i, { lat: 30.1978, lng: 71.5084 }],
  [/\bbosan road\b/i, { lat: 30.1969, lng: 71.4809 }],
  [/\bcantt multan\b/i, { lat: 30.1820, lng: 71.5149 }],
  [/\bshershah\b/i, { lat: 30.1414, lng: 71.5034 }],
  [/\bjail road multan\b/i, { lat: 30.1898, lng: 71.4732 }]
];

const SWABI_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bswabi\b/i, { lat: 34.1167, lng: 72.4667 }],
  [/\btopi\b/i, { lat: 34.0607, lng: 72.6240 }],
  [/\btordher\b/i, { lat: 34.1238, lng: 72.3759 }],
  [/\btor dher\b/i, { lat: 34.1238, lng: 72.3759 }],
  [/\bzaida\b/i, { lat: 34.0467, lng: 72.4508 }]
];

const BANNU_AREA_ANCHORS: Array<[RegExp, Point]> = [
  [/\bbannu city\b/i, { lat: 32.9862, lng: 70.6048 }],
  [/\bsaddar bannu\b/i, { lat: 32.9867, lng: 70.6075 }],
  [/\bghoriwala\b/i, { lat: 32.9454, lng: 70.5976 }],
  [/\bkakki\b/i, { lat: 32.9030, lng: 70.5682 }],
  [/\bmiryan\b/i, { lat: 33.0458, lng: 70.6262 }],
  [/\bdomel\b/i, { lat: 33.0402, lng: 70.5860 }]
];

const detectCityFromText = (value: string) => {
  const normalized = normalizePlaceText(value);
  for (const [city, matcher] of CITY_ALIASES) {
    if (matcher.test(normalized)) return city;
  }
  return '';
};

const detectAreaCityFromText = (value: string) => {
  const normalized = normalizePlaceText(value);
  for (const [city, matcher] of AREA_QUALITY_RULES) {
    if (matcher.test(normalized)) return city;
  }
  for (const [city, matcher] of AREA_CITY_RULES) {
    if (matcher.test(normalized)) return city;
  }
  const compact = normalized.replace(/\s+/g, '');
  if (compact.includes('peshawar') || compact.includes('hyatabad') || compact.includes('hayatabad')) return 'peshawar';
  if (compact.includes('rawalpindi') || compact.includes('murreeroad')) return 'rawalpindi';
  if (compact.includes('islamabad') || compact.includes('bluearea')) return 'islamabad';
  if (compact.includes('lahore') || compact.includes('gulberg') || compact.includes('johartown')) return 'lahore';
  if (compact.includes('karachi') || compact.includes('gulshaneiqbal') || compact.includes('scheme33')) return 'karachi';
  if (compact.includes('multan') || compact.includes('bosanroad')) return 'multan';
  if (compact.includes('swabi') || compact.includes('topi') || compact.includes('zaida')) return 'swabi';
  if (compact.includes('bannu') || compact.includes('ghoriwala')) return 'bannu';
  return '';
};

const extractKnownCity = (value: string) => {
  const matched = detectCityFromText(value);
  return matched || '';
};

const findNearestCity = (point: Point) => {
  const cities = Object.entries(CITY_FALLBACK_POINTS);
  let best: { city: string; distance: number } | null = null;
  for (const [city, cityPoint] of cities) {
    const distance = Math.hypot(point.lat - cityPoint.lat, point.lng - cityPoint.lng);
    if (!best || distance < best.distance) best = { city, distance };
  }
  return best?.city || '';
};

const hashText = (value: string) =>
  value.split('').reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 100000, 7);

const cityAnchorForPlace = (place: string) => {
  const normalized = normalizePlaceText(place);
  const knownCity = detectCityFromText(place);
  const areaCity = detectAreaCityFromText(place);
  const cityKey = knownCity || areaCity || extractKnownCity(place) || '';
  if (!cityKey) {
    const seed = hashText(normalized || place);
    return {
      lat: defaultPoint.lat + ((seed % 100) - 50) / 10000,
      lng: defaultPoint.lng + (((Math.floor(seed / 100) % 100) - 50) / 10000),
      label: place
    } satisfies CityPoint;
  }
  const cityPoint = CITY_FALLBACK_POINTS[cityKey] || defaultPoint;
  const anchorRules =
    cityKey === 'karachi'
      ? KARACHI_AREA_ANCHORS
      : cityKey === 'islamabad'
        ? ISLAMABAD_AREA_ANCHORS
        : cityKey === 'rawalpindi'
          ? RAWALPINDI_AREA_ANCHORS
          : cityKey === 'lahore'
            ? LAHORE_AREA_ANCHORS
            : cityKey === 'peshawar'
              ? PESHWAR_AREA_ANCHORS
              : cityKey === 'multan'
                ? MULTAN_AREA_ANCHORS
                : cityKey === 'swabi'
                  ? SWABI_AREA_ANCHORS
                  : cityKey === 'bannu'
                    ? BANNU_AREA_ANCHORS
                    : [];
  for (const [matcher, anchor] of anchorRules) {
    if (matcher.test(normalized)) {
      const seed = hashText(normalized || place);
      const jitterLat = ((seed % 40) - 20) / 10000;
      const jitterLng = (((Math.floor(seed / 40) % 40) - 20) / 10000);
      return {
        lat: anchor.lat + jitterLat,
        lng: anchor.lng + jitterLng,
        label: place
      } satisfies CityPoint;
    }
  }
  const restText = normalized
    .replace(/\b(islamabad|isb|rawalpindi|rwp|lahore|lhr|karachi|khi|peshawar|peshawer|peshwer|multan|swabi|bannu)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const seed = hashText(restText || normalized || place);
  const latOffset = ((seed % 900) - 450) / 12000;
  const lngOffset = (((Math.floor(seed / 900) % 900) - 450) / 12000);
  const sectorMatch = normalized.match(/\b([a-h])[- ]?(\d{1,2})\b/i);
  const sectorRow = sectorMatch ? sectorMatch[1].toUpperCase().charCodeAt(0) - 65 : 0;
  const sectorCol = sectorMatch ? Number(sectorMatch[2]) : 0;
  const sectorLatOffset = cityKey === 'islamabad' ? (4 - sectorCol) * 0.01 : 0;
  const sectorLngOffset = cityKey === 'islamabad' ? (sectorRow - 2) * 0.01 : 0;
  return {
    lat: cityPoint.lat + latOffset + sectorLatOffset,
    lng: cityPoint.lng + lngOffset + sectorLngOffset,
    label: place
  } satisfies CityPoint;
};

  const getFallbackCityPoint = (place: string) => {
  const cityKey = detectCityFromText(place) || detectAreaCityFromText(place);
  if (!cityKey) return null;
  return cityAnchorForPlace(place);
};

const loadGoogleMapsScript = () =>
  new Promise<void>((resolve, reject) => {
    if (window.google?.maps) {
      resolve();
      return;
    }
    if (!GOOGLE_MAPS_API_KEY) {
      reject(new Error('Missing Google Maps API key'));
      return;
    }

    const existing = document.getElementById('google-maps-js');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Maps script')), {
        once: true
      });
      return;
    }

    window.initLocalDeliveryMap = () => resolve();
    window.gm_authFailure = () => reject(new Error('Google Maps authentication failed'));

    const script = document.createElement('script');
    script.id = 'google-maps-js';
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&libraries=geometry&callback=initLocalDeliveryMap&loading=async&v=weekly`;
    script.onerror = () => reject(new Error('Failed to load Google Maps script'));
    document.head.appendChild(script);
  });

export function LocalDelivery() {
  const navigate = useNavigate();
  const location = useLocation();
  const isAccountantContext = location.pathname.startsWith('/accountant');
  const isManagerContext = location.pathname.startsWith('/manager');
  const initialCity = (() => {
    const state = location.state as
      | { defaultSenderCity?: string; portalCity?: string }
      | null
      | undefined;
    const fromState = state?.defaultSenderCity || state?.portalCity || '';
    if (fromState) return fromState;
    if (isAccountantContext || isManagerContext) {
      const email = (auth.currentUser?.email || '').trim().toLowerCase();
      const match = email.match(/^manager\.([a-z]+)@bearfast\.pk$/) || email.match(/^account(?:ant)?\.?([a-z]+)@bearfast\.pk$/);
      if (match?.[1]) {
        return match[1].charAt(0).toUpperCase() + match[1].slice(1);
      }
    }
    return '';
  })();
  const mapRef = useRef<any>(null);
  const pickupMarkerRef = useRef<any>(null);
  const deliveryMarkerRef = useRef<any>(null);
  const routeLineRef = useRef<any>(null);
  const mapNodeRef = useRef<HTMLDivElement | null>(null);
  const geocoderRef = useRef<any>(null);
  const distanceMatrixRef = useRef<any>(null);
  const activeTargetRef = useRef<'pickup' | 'delivery'>('pickup');
  const [activeTarget, setActiveTarget] = useState<'pickup' | 'delivery'>('pickup');
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [distanceKm, setDistanceKm] = useState(0);
  const [pickupCity, setPickupCity] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('LOCAL');
  const [formData, setFormData] = useState({
    senderName: '',
    senderPhone: '',
    pickupPlace: initialCity,
    receiverName: '',
    receiverPhone: '',
    deliveryPlace: initialCity,
    itemDetail: '',
    specialInstruction: '',
    referenceNo: '',
    orderId: '',
    pieces: '1',
    weightKg: '',
    parcelType: '',
    deliveryMode: 'normal' as 'normal' | 'same_day',
    codAmount: ''
  });
  const [pickupPoint, setPickupPoint] = useState<Point | null>(null);
  const [deliveryPoint, setDeliveryPoint] = useState<Point | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    activeTargetRef.current = activeTarget;
  }, [activeTarget]);

  useEffect(() => {
    let cancelled = false;
    void loadGoogleMapsScript()
      .then(() => {
        if (cancelled || !mapNodeRef.current || mapRef.current || !window.google?.maps) return;
        setMapError('');
        geocoderRef.current = new window.google.maps.Geocoder();
        distanceMatrixRef.current = new window.google.maps.DistanceMatrixService();
        const map = new window.google.maps.Map(mapNodeRef.current, {
          center: defaultPoint,
          zoom: 12,
          clickableIcons: false,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          zoomControl: true,
          gestureHandling: 'greedy'
        });
        mapRef.current = map;
        map.addListener('click', (event: any) => {
          const location = event.latLng;
          if (!location) return;
          const nextPoint = { lat: location.lat(), lng: location.lng() };
          if (activeTargetRef.current === 'pickup') {
            setPickupPoint(nextPoint);
            setActiveTarget('delivery');
          } else {
            setDeliveryPoint(nextPoint);
          }
        });
        setMapReady(true);
      })
      .catch((error: Error) => {
        const message =
          error.message === 'Google Maps authentication failed'
            ? 'Google Maps auth failed. Check that the key is valid and Maps JavaScript API is enabled.'
            : 'Google Maps could not be loaded. Check your API key or network access.';
        setMapError(message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !window.google?.maps) return;
    const map = mapRef.current;

    pickupMarkerRef.current?.setMap(null);
    deliveryMarkerRef.current?.setMap(null);
    routeLineRef.current?.setMap(null);

    if (pickupPoint) {
      pickupMarkerRef.current = new window.google.maps.Marker({
        map,
        position: pickupPoint,
        title: 'Pickup location'
      });
    }
    if (deliveryPoint) {
      deliveryMarkerRef.current = new window.google.maps.Marker({
        map,
        position: deliveryPoint,
        title: 'Delivery location'
      });
    }
    if (pickupPoint && deliveryPoint) {
      routeLineRef.current = new window.google.maps.Polyline({
        map,
        path: [pickupPoint, deliveryPoint],
        strokeColor: '#f97316',
        strokeOpacity: 0.9,
        strokeWeight: 4
      });
      const bounds = new window.google.maps.LatLngBounds();
      bounds.extend(pickupPoint);
      bounds.extend(deliveryPoint);
      map.fitBounds(bounds, 40);
    } else if (pickupPoint || deliveryPoint) {
      map.setCenter(pickupPoint || deliveryPoint || defaultPoint);
      map.setZoom(13);
    }
  }, [pickupPoint, deliveryPoint]);

  useEffect(() => {
    const reverseGeocode = async (point: Point | null, placeText: string, citySetter: (city: string) => void) => {
      if (!point) {
        citySetter('');
        return '';
      }
      let city = '';
      try {
        if (geocoderRef.current && window.google?.maps) {
          const result = await geocoderRef.current.geocode({ location: point });
          const components = result.results?.[0]?.address_components || [];
          const cityComponent = components.find((component: any) =>
            component.types?.includes('locality') ||
            component.types?.includes('administrative_area_level_2') ||
            component.types?.includes('administrative_area_level_3')
          );
          city = (cityComponent?.long_name || cityComponent?.short_name || '').toString().toLowerCase();
        }
      } catch {
        city = '';
      }
      const normalizedTextCity = detectCityFromText(placeText) || detectAreaCityFromText(placeText);
      const resolvedCity = normalizedTextCity || city;
      citySetter(resolvedCity);
      return resolvedCity;
    };

    const loadDistance = async () => {
      const origin = pickupPoint;
      const destination = deliveryPoint;
      if (!origin || !destination) {
        setDistanceKm(0);
        return;
      }
      setLoadingRoute(true);
      try {
        const [resolvedPickupCity, resolvedDeliveryCity] = await Promise.all([
          reverseGeocode(origin, formData.pickupPlace, setPickupCity),
          reverseGeocode(destination, formData.deliveryPlace, setDeliveryCity)
        ]);
        const nextType: DeliveryType =
          resolvedPickupCity && resolvedDeliveryCity && resolvedPickupCity === resolvedDeliveryCity ? 'LOCAL' : 'INTERCITY';
        setDeliveryType(nextType);

        if (window.google?.maps && distanceMatrixRef.current) {
          const result = await distanceMatrixRef.current.getDistanceMatrix({
            origins: [origin],
            destinations: [destination],
            travelMode: window.google.maps.TravelMode.DRIVING,
            unitSystem: window.google.maps.UnitSystem.METRIC
          });
          const meters = result?.rows?.[0]?.elements?.[0]?.distance?.value;
          if (typeof meters === 'number' && meters > 0) {
            setDistanceKm(toFixedKm(meters / 1000));
            return;
          }
        }
        const approx = Math.hypot(origin.lat - destination.lat, origin.lng - destination.lng) * 111;
        setDistanceKm(toFixedKm(approx));
      } catch {
        const approx = Math.hypot(origin.lat - destination.lat, origin.lng - destination.lng) * 111;
        setDistanceKm(toFixedKm(approx));
      } finally {
        setLoadingRoute(false);
      }
    };
    void loadDistance();
  }, [pickupPoint, deliveryPoint]);

  useEffect(() => {
    const resolvePlacePoint = async (placeName: string) => {
      const place = placeName.trim();
      if (!place) return null;
      const fallback = getFallbackCityPoint(place);
      setGeoLoading(true);
      try {
        await loadGoogleMapsScript();
      } catch {
        // fallback below
      } finally {
        setGeoLoading(false);
      }
      if (fallback) return fallback;
      if (place) return cityAnchorForPlace(place);
      return null;
    };

    let cancelled = false;
    const syncPlaces = async () => {
      const sender = await resolvePlacePoint(formData.pickupPlace);
      const receiver = await resolvePlacePoint(formData.deliveryPlace);
      if (cancelled) return;
      setPickupPoint(sender);
      setDeliveryPoint(receiver);
    };
    void syncPlaces();
    return () => {
      cancelled = true;
    };
  }, [formData.pickupPlace, formData.deliveryPlace]);

    const price = useMemo(() => {
    const sameCityBase = 250;
    const intercityBase = 600;
    const basePrice = deliveryType === 'LOCAL' ? sameCityBase : intercityBase;
    const extraKm = Math.max(0, distanceKm - (deliveryType === 'LOCAL' ? 3 : 50));
    const extraKmRate = deliveryType === 'LOCAL' ? 20 : 12;
    const extraKmCharges = extraKm * extraKmRate;
    const sameDayExtra = formData.deliveryMode === 'same_day' && deliveryType === 'LOCAL' ? 150 : 0;
    const intercitySurcharge = deliveryType === 'INTERCITY' ? 200 : 0;
    const total = Math.max(basePrice, basePrice + extraKmCharges + sameDayExtra + intercitySurcharge);
    return {
      basePrice,
      extraKmCharges: Math.round(extraKmCharges),
      sameDayExtra,
      intercitySurcharge,
      total: Math.round(total)
    };
  }, [distanceKm, formData.deliveryMode, deliveryType]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  useEffect(() => {
    if (!initialCity) return;
    setFormData((prev) => ({
      ...prev,
      pickupPlace: prev.pickupPlace || initialCity,
      deliveryPlace: prev.deliveryPlace || initialCity
    }));
  }, [initialCity]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError('');
    if (!formData.pickupPlace.trim() || !formData.deliveryPlace.trim()) {
      setBookingError('Pickup and delivery place names are required.');
      return;
    }
    if (!formData.senderName.trim() || !formData.receiverName.trim()) {
      setBookingError('Sender and receiver names are required.');
      return;
    }
    const weightKg = Number(formData.weightKg);
    if (!Number.isFinite(weightKg) || weightKg <= 0) {
      setBookingError('Weight must be greater than 0.');
      return;
    }
    const trackingId = `LD-${Date.now().toString(36).toUpperCase()}`;
    const parcelCity = pickupCity || formData.pickupPlace || 'Local Delivery';
    const parcelCode = generateLocalParcelCode(parcelCity);
    const nowIso = new Date().toISOString();
    setIsSubmitting(true);
    try {
      const currentUser =
        auth.currentUser && !auth.currentUser.isAnonymous
          ? auth.currentUser
          : (await signInAnonymously(auth)).user;

      await addBooking({
        trackingId,
        parcelCode,
        deliveryCode: `LD-${Math.floor(Math.random() * 900000 + 100000)}`,
        status: 'pending',
        statusHistory: [{ status: 'pending', at: nowIso }],
        userId: currentUser.uid,
        isCod: Number(formData.codAmount) > 0,
        createdByUid: currentUser.uid,
        createdByEmail: currentUser.email || null,
        createdByPortal: 'public',
        merchantId: null,
        merchantEmail: null,
        merchantName: null,
        merchantPlan: null,
        merchantCity: deliveryType === 'LOCAL' ? pickupCity || null : null,
        officeCity: pickupCity || 'Local Delivery',
        officeCityNormalized: canonicalizeServiceCity(pickupCity || ''),
        shippingCharge: price.total,
        bookingCategory: 'local_delivery',
        deliveryMode: formData.deliveryMode,
        distanceKm,
        basePrice: price.basePrice,
        extraKmCharges: price.extraKmCharges,
        totalPrice: price.total,
        pickupLat: pickupPoint?.lat ?? 0,
        pickupLng: pickupPoint?.lng ?? 0,
        deliveryLat: deliveryPoint?.lat ?? 0,
        deliveryLng: deliveryPoint?.lng ?? 0,
        senderName: formData.senderName.trim(),
        senderPhone: formData.senderPhone.trim(),
        senderCity: pickupCity || '',
        senderAddress: formData.pickupPlace.trim(),
        receiverName: formData.receiverName.trim(),
        receiverPhone: formData.receiverPhone.trim(),
        receiverWhatsapp: formData.receiverPhone.trim(),
        receiverCity: deliveryCity || '',
        receiverAddress: formData.deliveryPlace.trim(),
        itemDetail: formData.itemDetail.trim() || formData.parcelType.trim() || 'Local delivery parcel',
        specialInstruction: formData.specialInstruction.trim(),
        referenceNo: formData.referenceNo.trim(),
        orderId: formData.orderId.trim(),
        pieces: Number(formData.pieces) || 1,
        weightKg,
        serviceType: formData.deliveryMode,
        serviceTitle:
          deliveryType === 'INTERCITY'
            ? 'Intercity Delivery'
            : formData.deliveryMode === 'same_day'
              ? 'Same Day Local Delivery'
              : 'Normal Local Delivery',
        codAmount: formData.codAmount.trim(),
        outOfCity: deliveryType === 'INTERCITY',
        createdAt: nowIso
      });
      navigate(`/label?tracking=${encodeURIComponent(trackingId)}&autoDownload=1`);
    } catch (error) {
      console.error('[LocalDelivery] booking submit failed', error);
      setBookingError('Booking confirm nahi ho saki. Firebase permissions ya login check karein.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pt-20 pb-12 bg-gradient-to-b from-orange-50 via-white to-slate-50 min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50">
            <MapPin className="w-4 h-4 rotate-180" />
            Back
          </button>
          <p className="text-sm text-slate-500 hidden sm:block">Local Delivery booking form</p>
        </div>

        <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-6 items-start">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-slate-100 bg-gradient-to-r from-orange-500 to-orange-600 text-white">
              <p className="text-sm uppercase tracking-[0.25em] text-orange-100">Local Delivery</p>
              <h1 className="text-3xl sm:text-4xl font-extrabold mt-2">
                {isManagerContext || isAccountantContext ? 'Create Local Booking' : 'Same-city delivery booking'}
              </h1>
              <p className="mt-3 text-orange-50 max-w-2xl">
                Select pickup and delivery points on Google Maps. Distance and price update automatically.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-8">
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
                  <User2 className="w-5 h-5 text-orange-500" /> Sender Details
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <input name="senderName" value={formData.senderName} onChange={handleChange} placeholder="Sender Name" className="rounded-2xl border border-slate-200 px-4 py-3" />
                  <input name="senderPhone" value={formData.senderPhone} onChange={handleChange} placeholder="Phone Number" className="rounded-2xl border border-slate-200 px-4 py-3" />
                </div>
                <input name="pickupPlace" value={formData.pickupPlace} onChange={handleChange} placeholder="Pickup Area / Place *" className="w-full rounded-2xl border border-slate-200 px-4 py-3" />
                <button type="button" onClick={() => setActiveTarget('pickup')} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${activeTarget === 'pickup' ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  <MapPin className="w-4 h-4" /> Select pickup on map
                </button>
                <p className="text-xs text-slate-500">Type an area or place name, or tap the map to place the pickup point.</p>
              </section>

              <section className="space-y-4">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
                  <User2 className="w-5 h-5 text-orange-500" /> Receiver Details
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <input name="receiverName" value={formData.receiverName} onChange={handleChange} placeholder="Receiver Name" className="rounded-2xl border border-slate-200 px-4 py-3" />
                  <input name="receiverPhone" value={formData.receiverPhone} onChange={handleChange} placeholder="Phone Number" className="rounded-2xl border border-slate-200 px-4 py-3" />
                </div>
                <input name="deliveryPlace" value={formData.deliveryPlace} onChange={handleChange} placeholder="Delivery Area / Place *" className="w-full rounded-2xl border border-slate-200 px-4 py-3" />
                <button type="button" onClick={() => setActiveTarget('delivery')} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${activeTarget === 'delivery' ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  <MapPin className="w-4 h-4" /> Select delivery on map
                </button>
                <p className="text-xs text-slate-500">Type the area/place name, or tap the map to place the delivery point.</p>
              </section>

              <section className="grid sm:grid-cols-3 gap-4">
                <input name="weightKg" value={formData.weightKg} onChange={handleChange} placeholder="Weight (kg)" type="number" step="0.1" min="0" className="rounded-2xl border border-slate-200 px-4 py-3" />
                <input name="parcelType" value={formData.parcelType} onChange={handleChange} placeholder="Parcel Type (optional)" className="rounded-2xl border border-slate-200 px-4 py-3" />
                <select name="deliveryMode" value={formData.deliveryMode} onChange={handleChange} className="rounded-2xl border border-slate-200 px-4 py-3">
                  <option value="normal">Normal Delivery</option>
                  <option value="same_day">Same Day Delivery</option>
                </select>
              </section>

              <section className="space-y-4">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
                  <Package2 className="w-5 h-5 text-orange-500" />
                  Shipment Details
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <input name="itemDetail" value={formData.itemDetail} onChange={handleChange} placeholder="Item Detail *" className="rounded-2xl border border-slate-200 px-4 py-3" />
                  <input name="specialInstruction" value={formData.specialInstruction} onChange={handleChange} placeholder="Special Instruction" className="rounded-2xl border border-slate-200 px-4 py-3" />
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <input name="referenceNo" value={formData.referenceNo} onChange={handleChange} placeholder="Reference No." className="rounded-2xl border border-slate-200 px-4 py-3" />
                  <input name="orderId" value={formData.orderId} onChange={handleChange} placeholder="Order ID." className="rounded-2xl border border-slate-200 px-4 py-3" />
                  <input name="pieces" value={formData.pieces} onChange={handleChange} placeholder="No. of Pieces *" type="number" min="1" step="1" className="rounded-2xl border border-slate-200 px-4 py-3" />
                </div>
              </section>

              <section className="grid sm:grid-cols-2 gap-4">
                <input name="codAmount" value={formData.codAmount} onChange={handleChange} placeholder="COD Amount (optional)" type="number" min="0" className="rounded-2xl border border-slate-200 px-4 py-3" />
                <div className="rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
                  <Package2 className="w-4 h-4 inline mr-2" />
                  Same-city pricing starts at 250 PKR and adds only for distance above 3 KM.
                </div>
              </section>

              {bookingError && <div className="rounded-2xl bg-rose-50 text-rose-700 px-4 py-3 text-sm font-medium">{bookingError}</div>}

              <button type="submit" disabled={isSubmitting} className="w-full rounded-2xl bg-orange-500 text-white font-bold py-4 hover:bg-orange-600 transition-colors shadow-lg shadow-orange-200 disabled:opacity-60 disabled:cursor-not-allowed">
                {isSubmitting ? 'Saving...' : 'Confirm Local Delivery'}
              </button>
            </form>
          </div>

          <div className="space-y-6 lg:sticky lg:top-24">
            <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl">
              <div className="flex items-center gap-2 text-orange-300 font-semibold"><Truck className="w-5 h-5" /> Live Price</div>
              <div className="mt-5 grid gap-3 text-sm">
                <div className="flex justify-between"><span>Distance</span><span className="font-bold">{loadingRoute || geoLoading ? 'Calculating...' : `${distanceKm.toFixed(2)} KM`}</span></div>
                <div className="flex justify-between"><span>Pickup City</span><span className="font-bold">{pickupCity || 'Unknown'}</span></div>
                <div className="flex justify-between"><span>Delivery City</span><span className="font-bold">{deliveryCity || 'Unknown'}</span></div>
                <div className="flex justify-between"><span>Delivery Type</span><span className="font-bold">{deliveryType}</span></div>
                <div className="flex justify-between"><span>Base Price</span><span className="font-bold">250 PKR</span></div>
                <div className="flex justify-between"><span>Extra KM Charges</span><span className="font-bold">{price.extraKmCharges} PKR</span></div>
                <div className="flex justify-between"><span>Same Day Extra</span><span className="font-bold">{price.sameDayExtra} PKR</span></div>
                {deliveryType === 'INTERCITY' && (
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-amber-200 text-xs">
                    This is an intercity delivery
                  </div>
                )}
                <div className="border-t border-white/10 pt-3 flex justify-between text-lg"><span>Total</span><span className="font-extrabold text-orange-300">{price.total} PKR</span></div>
              </div>
            </div>

            <div className="rounded-3xl overflow-hidden border border-slate-200 bg-white shadow-xl">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Map</p>
                  <h2 className="font-bold text-slate-900">Tap to place pickup or delivery</h2>
                </div>
                <button type="button" onClick={() => mapRef.current?.setCenter(defaultPoint)} className="inline-flex items-center gap-2 text-sm font-semibold text-orange-600">
                  <LocateFixed className="w-4 h-4" /> Reset view
                </button>
              </div>
              <div className="px-4 pt-3 text-xs text-slate-500 flex flex-wrap gap-3">
                <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> Pickup: {pickupPoint ? 'selected' : 'pending'}</span>
                <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-slate-700" /> Delivery: {deliveryPoint ? 'selected' : 'pending'}</span>
                <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Place auto-route: {geoLoading ? 'loading' : 'ready'}</span>
              </div>
              <div ref={mapNodeRef} className="h-[320px] sm:h-[420px] w-full" />
              {!mapReady && !mapError && (
                <div className="px-4 py-3 text-sm text-slate-500 border-t border-slate-100">Loading Google Maps...</div>
              )}
              {mapError && (
                <div className="px-4 py-3 text-sm text-rose-700 bg-rose-50 border-t border-rose-100">
                  {mapError}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-lg text-sm text-slate-600">
              <div className="flex items-center gap-2 font-semibold text-slate-900 mb-2"><Phone className="w-4 h-4 text-orange-500" /> Captured coordinates</div>
              <p>Pickup: {pickupPoint ? `${pickupPoint.lat.toFixed(6)}, ${pickupPoint.lng.toFixed(6)}` : 'Not selected yet'}</p>
              <p className="mt-1">Delivery: {deliveryPoint ? `${deliveryPoint.lat.toFixed(6)}, ${deliveryPoint.lng.toFixed(6)}` : 'Not selected yet'}</p>
              <p className="mt-1">Pickup city: {pickupCity || 'Unknown'}</p>
              <p className="mt-1">Delivery city: {deliveryCity || 'Unknown'}</p>
              <p className="mt-1">Type: {deliveryType}</p>
              <p className="mt-1">Final price: {price.total} PKR</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
