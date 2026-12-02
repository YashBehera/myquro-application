export const MAX_DELIVERY_RADIUS_KM = 10;
export const WARN_DISTANCE_THRESHOLD_KM = 10;
export const ABSOLUTE_MAX_CITY_RADIUS_KM = 45; // Intra-city maximum order radius

export const PLATFORM_FEE_RUPEES = 8;
export const SMALL_ORDER_FEE_RUPEES = 10;
export const SMALL_ORDER_THRESHOLD_RUPEES = 200;
export const FREE_DELIVERY_MIN_ORDER_RUPEES = 299;
export const FREE_DELIVERY_MAX_DISTANCE_KM = 2;
export const BASE_DELIVERY_FEE_RUPEES = 15;
export const MID_RANGE_BASE_FEE_RUPEES = 15;
export const MID_RANGE_KM_FEE_RUPEES = 7;
export const MID_RANGE_MAX_DISTANCE_KM = 6;
export const LONG_RANGE_BASE_FEE_RUPEES = 43;
export const LONG_RANGE_KM_FEE_RUPEES = 8;
export const MAX_DELIVERY_FEE_RUPEES = 95;
export const EXPRESS_DELIVERY_FEE_RUPEES = 19;

export interface OrderFeeBreakdown {
  deliveryFee: number;
  platformFee: number;
  smallOrderFee: number;
  expressFee: number;
}

/**
 * Computes transparent Stage-1 customer delivery, platform, small-order, and express fees (in whole INR)
 * aligned identically with the backend checkout calculation (FREE delivery only when food > ₹299 and distance <= 2 km;
 * ₹10 small-order fee applies when food < ₹200).
 */
export function calculateOrderFees(params: {
  itemTotalRupees: number;
  distanceKm?: number | null;
  deliveryType?: string | null;
}): OrderFeeBreakdown {
  const itemTotal = Math.max(0, Number(params.itemTotalRupees) || 0);
  const expressFee = params.deliveryType === 'express' ? EXPRESS_DELIVERY_FEE_RUPEES : 0;

  if (itemTotal <= 0) {
    return { deliveryFee: 0, platformFee: 0, smallOrderFee: 0, expressFee: 0 };
  }

  const smallOrderFee = itemTotal < SMALL_ORDER_THRESHOLD_RUPEES ? SMALL_ORDER_FEE_RUPEES : 0;

  const dist =
    typeof params.distanceKm === 'number' && Number.isFinite(params.distanceKm) && params.distanceKm >= 0
      ? params.distanceKm
      : null;

  let deliveryFee = 0;
  if (dist !== null && dist > FREE_DELIVERY_MAX_DISTANCE_KM) {
    if (dist <= MID_RANGE_MAX_DISTANCE_KM) {
      const midKm = Math.max(1, Math.ceil(dist - FREE_DELIVERY_MAX_DISTANCE_KM));
      deliveryFee = MID_RANGE_BASE_FEE_RUPEES + midKm * MID_RANGE_KM_FEE_RUPEES;
    } else {
      const longKm = Math.ceil(dist - MID_RANGE_MAX_DISTANCE_KM);
      deliveryFee = Math.min(
        MAX_DELIVERY_FEE_RUPEES,
        LONG_RANGE_BASE_FEE_RUPEES + longKm * LONG_RANGE_KM_FEE_RUPEES
      );
    }
  } else if (itemTotal <= FREE_DELIVERY_MIN_ORDER_RUPEES) {
    deliveryFee = BASE_DELIVERY_FEE_RUPEES;
  }

  return {
    deliveryFee,
    platformFee: PLATFORM_FEE_RUPEES,
    smallOrderFee,
    expressFee,
  };
}

export function isValidCoordPair(lat: any, lng: any): boolean {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
  if (nLat === 0 && nLng === 0) return false;
  if (Math.abs(nLat) > 90 || Math.abs(nLng) > 180) return false;
  return true;
}

export function computeHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function isKitchenOffline(restaurant: any): boolean {
  if (!restaurant) return false;
  if (restaurant.isOpen === false || restaurant.isClosed === true) return true;
  if (
    restaurant.restaurantStatus &&
    String(restaurant.restaurantStatus).toLowerCase() !== 'active'
  ) {
    return true;
  }
  const now = Date.now();
  if (restaurant.snoozedUntil) {
    const snoozeMs = new Date(restaurant.snoozedUntil).getTime();
    if (!Number.isNaN(snoozeMs) && snoozeMs > now) return true;
  }
  if (restaurant.autoPausedUntil) {
    const pauseMs = new Date(restaurant.autoPausedUntil).getTime();
    if (!Number.isNaN(pauseMs) && pauseMs > now) return true;
  }
  return false;
}

export function formatOfflineReopenMessage(restaurant: any): string {
  const now = Date.now();
  const resumeRaw = restaurant?.snoozedUntil || restaurant?.autoPausedUntil;
  if (resumeRaw) {
    const resumeDate = new Date(resumeRaw);
    if (!Number.isNaN(resumeDate.getTime()) && resumeDate.getTime() > now) {
      const timeStr = resumeDate.toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      const isSameDay = resumeDate.toDateString() === new Date(now).toDateString();
      return `Uh-oh! Outlet is not accepting orders at the moment. They should be back by ${timeStr}${isSameDay ? '' : ' tomorrow'}.`;
    }
  }
  return 'Uh-oh! Outlet is not accepting orders at the moment. They should be back soon.';
}

function cleanToken(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\b\d{5,7}\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
}

/**
 * Parses comma-separated segments from an address string and strips postal codes & country labels.
 * 100% dynamic without hardcoded state dictionaries or city aliases.
 */
export function extractAddressTokens(raw?: string | null): string[] {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => p.replace(/\b\d{6}\b/g, '').replace(/[^a-zA-Z0-9\s]/g, ' ').trim().toLowerCase())
    .filter(p => p.length > 0 && p !== 'india' && p !== 'bharat');
}

/**
 * Dynamically extract candidate city tokens from an address string and optional explicit city name.
 * Handles:
 * - Formal postal reverse-geocoded addresses: [..., Locality, District, State, PostalCode, Country]
 * - User-saved addresses: [HouseNo, Landmark, Area, City]
 * - Plain city names: "Bhubaneswar", "Cuttack"
 */
export function collectCityCandidates(address?: string | null, explicitCity?: string | null): Set<string> {
  const candidates = new Set<string>();
  if (explicitCity) {
    const c = cleanToken(explicitCity);
    if (c.length >= 3) candidates.add(c);
  }
  if (!address) return candidates;

  const rawSegments = String(address)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  if (rawSegments.length === 0) return candidates;
  if (rawSegments.length === 1) {
    const c = cleanToken(rawSegments[0]);
    if (c.length >= 3) candidates.add(c);
    return candidates;
  }

  const hasCountry = rawSegments.some(seg => /^(india|bharat)$/i.test(seg.trim()));
  const hasPin = rawSegments.some(seg => /\b\d{5,7}\b/.test(seg));

  const nonCountryOrPin = rawSegments.filter(seg => {
    const isPinOnly = /^\d{5,7}$/.test(seg.replace(/\s/g, ''));
    const isCountryOnly = /^(india|bharat)$/i.test(seg);
    return !isPinOnly && !isCountryOnly;
  });

  const cleaned = nonCountryOrPin
    .map(seg => seg.replace(/\b\d{5,7}\b/g, '').replace(/\s*\([^)]*\)/g, '').trim())
    .filter(Boolean);

  if (cleaned.length === 0) return candidates;

  if (hasCountry || hasPin) {
    // In [..., Locality, District, State]:
    // State is cleaned[cleaned.length - 1]
    // District / City is cleaned[cleaned.length - 2]
    // Locality / City is cleaned[cleaned.length - 3]
    if (cleaned.length >= 2) {
      const c1 = cleanToken(cleaned[cleaned.length - 2]);
      if (c1.length >= 3) candidates.add(c1);
    }
    if (cleaned.length >= 3) {
      const c2 = cleanToken(cleaned[cleaned.length - 3]);
      if (c2.length >= 3) candidates.add(c2);
    }
  } else {
    // User saved address [HouseNo, Landmark, Area, City]
    // The last segment is the City!
    const c1 = cleanToken(cleaned[cleaned.length - 1]);
    if (c1.length >= 3) candidates.add(c1);
  }

  return candidates;
}

/**
 * Determines whether user location string and restaurant city match dynamically.
 * Zero hardcoded lists, states, or city names: extracts structural locality segments
 * from reverse-geocoded addresses, saved addresses, and compares them directly.
 */
export function isSameCity(
  userAddressOrCity?: string | null,
  restaurantCity?: string | null,
  restaurantAddress?: string | null,
  userCityExplicit?: string | null
): boolean {
  if (!userAddressOrCity && !restaurantCity && !userCityExplicit) return true;

  const userCandidates = collectCityCandidates(userAddressOrCity, userCityExplicit);
  const restCandidates = collectCityCandidates(restaurantAddress, restaurantCity);

  if (userCandidates.size === 0 || restCandidates.size === 0) {
    return true; // Fallback if cannot extract
  }

  for (const uc of userCandidates) {
    for (const rc of restCandidates) {
      if (uc === rc) return true;
      if (uc.includes(rc) || rc.includes(uc)) return true;
      const uWords = uc.split(/\s+/).filter(w => w.length >= 3);
      const rWords = rc.split(/\s+/).filter(w => w.length >= 3);
      for (const uw of uWords) {
        if (rWords.includes(uw)) return true;
      }
    }
  }

  // Also check if any user city candidate appears in restaurant address words directly
  const restAddrClean = cleanToken(restaurantAddress || '');
  const restAddrWords = new Set(restAddrClean.split(/\s+/).filter(w => w.length >= 3));
  for (const uc of userCandidates) {
    const uWords = uc.split(/\s+/).filter(w => w.length >= 3);
    for (const uw of uWords) {
      if (restAddrWords.has(uw)) return true;
    }
  }

  return false;
}

export interface ClientServiceabilityResult {
  isServiceable: boolean;
  distanceKm: number | null;
  estimatedDeliveryMinutes: number | null;
  code?:
    | 'RESTAURANT_CLOSED'
    | 'RESTAURANT_INACTIVE'
    | 'RESTAURANT_SNOOZED'
    | 'RESTAURANT_PAUSED'
    | 'RESTAURANT_COORDS_MISSING'
    | 'MISSING_DELIVERY_LOCATION'
    | 'DIFFERENT_CITY'
    | 'OUT_OF_DELIVERY_RANGE';
  reason?: string;
  isFarAway?: boolean; // When distance > 10km but within the same city
}

export function checkCustomerServiceability(
  restaurant: any,
  customerLat?: any,
  customerLng?: any,
  maxRadiusKm: number = ABSOLUTE_MAX_CITY_RADIUS_KM,
  customerAddressOrCity?: string | null,
  customerCityExplicit?: string | null
): ClientServiceabilityResult {
  if (!restaurant) {
    return {
      isServiceable: false,
      distanceKm: null,
      estimatedDeliveryMinutes: null,
      code: 'RESTAURANT_CLOSED',
      reason: 'Restaurant details unavailable',
    };
  }

  const now = Date.now();

  if (restaurant.isOpen === false || restaurant.isClosed === true) {
    return {
      isServiceable: false,
      distanceKm: null,
      estimatedDeliveryMinutes: null,
      code: 'RESTAURANT_CLOSED',
      reason: restaurant.closedReason || formatOfflineReopenMessage(restaurant),
    };
  }

  if (
    restaurant.restaurantStatus &&
    String(restaurant.restaurantStatus).toLowerCase() !== 'active'
  ) {
    return {
      isServiceable: false,
      distanceKm: null,
      estimatedDeliveryMinutes: null,
      code: 'RESTAURANT_INACTIVE',
      reason: formatOfflineReopenMessage(restaurant),
    };
  }

  if (restaurant.snoozedUntil) {
    const snoozeMs = new Date(restaurant.snoozedUntil).getTime();
    if (!Number.isNaN(snoozeMs) && snoozeMs > now) {
      return {
        isServiceable: false,
        distanceKm: null,
        estimatedDeliveryMinutes: null,
        code: 'RESTAURANT_SNOOZED',
        reason: formatOfflineReopenMessage(restaurant),
      };
    }
  }

  if (restaurant.autoPausedUntil) {
    const pauseMs = new Date(restaurant.autoPausedUntil).getTime();
    if (!Number.isNaN(pauseMs) && pauseMs > now) {
      return {
        isServiceable: false,
        distanceKm: null,
        estimatedDeliveryMinutes: null,
        code: 'RESTAURANT_PAUSED',
        reason: formatOfflineReopenMessage(restaurant),
      };
    }
  }

  if (!isValidCoordPair(restaurant.latitude, restaurant.longitude)) {
    return {
      isServiceable: false,
      distanceKm: null,
      estimatedDeliveryMinutes: null,
      code: 'RESTAURANT_COORDS_MISSING',
      reason: 'Restaurant delivery coordinates are missing',
    };
  }

  if (!isValidCoordPair(customerLat, customerLng)) {
    return {
      isServiceable: false,
      distanceKm: null,
      estimatedDeliveryMinutes: null,
      code: 'MISSING_DELIVERY_LOCATION',
      reason: 'Select a delivery address with GPS location to verify serviceability',
    };
  }

  const distanceKm = computeHaversineKm(
    Number(restaurant.latitude),
    Number(restaurant.longitude),
    Number(customerLat),
    Number(customerLng)
  );

  // 1. Strict Same-City Validation
  // If user has an address or city label, ensure it matches the restaurant's city!
  // Also, if distance > 45km, they are guaranteed to be in a different city.
  const sameCity = isSameCity(customerAddressOrCity, restaurant.city, restaurant.address, customerCityExplicit);
  if (!sameCity || distanceKm > ABSOLUTE_MAX_CITY_RADIUS_KM) {
    const restCity = restaurant.city ? ` in ${restaurant.city.trim()}` : '';
    return {
      isServiceable: false,
      distanceKm,
      estimatedDeliveryMinutes: null,
      code: 'DIFFERENT_CITY',
      reason: `${restaurant.name || 'This restaurant'} is located${restCity} (${distanceKm.toFixed(1)} km away). We can only deliver within the same city.`,
    };
  }

  const estimatedDeliveryMinutes = Math.max(15, Math.min(90, Math.round(14 + distanceKm * 3.5)));
  const isFarAway = distanceKm > WARN_DISTANCE_THRESHOLD_KM;

  return {
    isServiceable: true,
    distanceKm,
    estimatedDeliveryMinutes,
    isFarAway,
  };
}
