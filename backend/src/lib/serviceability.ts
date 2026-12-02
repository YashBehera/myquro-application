import { haversineDistance, calculateSwiggyETA } from "./delivery-simulation.js";

export const MAX_DELIVERY_RADIUS_KM = Number(process.env.MAX_DELIVERY_RADIUS_KM || 45); // Allow intra-city delivery up to 45km
export const MAX_RIDER_PICKUP_RADIUS_KM = Number(process.env.MAX_RIDER_PICKUP_RADIUS_KM || 25);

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
 * Computes Stage-1 customer delivery, platform, small-order, and express fees (in whole INR)
 * across 0-12+ km trips: FREE delivery only when food > ₹299 and distance <= 2 km;
 * ₹10 small-order fee applies when food < ₹200.
 */
export function calculateOrderFees(params: {
  itemTotalRupees: number;
  distanceKm?: number | null;
  deliveryType?: string | null;
}): OrderFeeBreakdown {
  const itemTotal = Math.max(0, Number(params.itemTotalRupees) || 0);
  const expressFee = params.deliveryType === "express" ? EXPRESS_DELIVERY_FEE_RUPEES : 0;

  if (itemTotal <= 0) {
    return { deliveryFee: 0, platformFee: 0, smallOrderFee: 0, expressFee: 0 };
  }

  const smallOrderFee = itemTotal < SMALL_ORDER_THRESHOLD_RUPEES ? SMALL_ORDER_FEE_RUPEES : 0;

  const dist =
    typeof params.distanceKm === "number" && Number.isFinite(params.distanceKm) && params.distanceKm >= 0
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

export function isValidCoordinatePair(lat: unknown, lng: unknown): boolean {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
  if (Math.abs(nLat) > 90 || Math.abs(nLng) > 180) return false;
  if (Math.abs(nLat) < 0.001 && Math.abs(nLng) < 0.001) return false;
  return true;
}

export function parseDeliveryCoordinates(
  notes: unknown,
  explicitLat?: unknown,
  explicitLng?: unknown
): { latitude: number | null; longitude: number | null; address?: string } {
  let address: string | undefined;
  let lat: number | null = isValidCoordinatePair(explicitLat, explicitLng) ? Number(explicitLat) : null;
  let lng: number | null = isValidCoordinatePair(explicitLat, explicitLng) ? Number(explicitLng) : null;

  if (typeof notes === "string" && notes.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(notes);
      address = parsed.address || parsed.mapAddress || parsed.deliveryAddress || undefined;
      if (lat === null && isValidCoordinatePair(parsed.latitude, parsed.longitude)) {
        lat = Number(parsed.latitude);
        lng = Number(parsed.longitude);
      }
    } catch {
      // Ignore non-JSON notes
    }
  }

  return { latitude: lat, longitude: lng, address };
}

function cleanToken(s: string): string {
  return String(s || "")
    .toLowerCase()
    .replace(/\b\d{5,7}\b/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
}

/**
 * Parses comma-separated segments from an address string and strips postal codes & country labels.
 * 100% dynamic without hardcoded state dictionaries or city aliases.
 */
export function extractAddressTokens(raw?: string | null): string[] {
  if (!raw) return [];
  return String(raw)
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.replace(/\b\d{6}\b/g, "").replace(/[^a-zA-Z0-9\s]/g, " ").trim().toLowerCase())
    .filter((p) => p.length > 0 && p !== "india" && p !== "bharat");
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
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawSegments.length === 0) return candidates;
  if (rawSegments.length === 1) {
    const c = cleanToken(rawSegments[0]);
    if (c.length >= 3) candidates.add(c);
    return candidates;
  }

  const hasCountry = rawSegments.some((seg) => /^(india|bharat)$/i.test(seg.trim()));
  const hasPin = rawSegments.some((seg) => /\b\d{5,7}\b/.test(seg));

  const nonCountryOrPin = rawSegments.filter((seg) => {
    const isPinOnly = /^\d{5,7}$/.test(seg.replace(/\s/g, ""));
    const isCountryOnly = /^(india|bharat)$/i.test(seg);
    return !isPinOnly && !isCountryOnly;
  });

  const cleaned = nonCountryOrPin
    .map((seg) => seg.replace(/\b\d{5,7}\b/g, "").replace(/\s*\([^)]*\)/g, "").trim())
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
      const uWords = uc.split(/\s+/).filter((w) => w.length >= 3);
      const rWords = rc.split(/\s+/).filter((w) => w.length >= 3);
      for (const uw of uWords) {
        if (rWords.includes(uw)) return true;
      }
    }
  }

  // Also check if any user city candidate appears in restaurant address words directly
  const restAddrClean = cleanToken(restaurantAddress || "");
  const restAddrWords = new Set(restAddrClean.split(/\s+/).filter((w) => w.length >= 3));
  for (const uc of userCandidates) {
    const uWords = uc.split(/\s+/).filter((w) => w.length >= 3);
    for (const uw of uWords) {
      if (restAddrWords.has(uw)) return true;
    }
  }

  return false;
}

export interface ServiceabilityCheckResult {
  serviceable: boolean;
  code?:
    | "RESTAURANT_INACTIVE"
    | "RESTAURANT_CLOSED"
    | "RESTAURANT_SNOOZED"
    | "RESTAURANT_PAUSED"
    | "MISSING_CUSTOMER_LOCATION"
    | "MISSING_RESTAURANT_LOCATION"
    | "DIFFERENT_CITY"
    | "OUT_OF_DELIVERY_RANGE";
  reason?: string;
  distanceKm?: number;
  maxRadiusKm: number;
  estimatedDeliveryMinutes?: number;
}

/**
 * Validates whether a restaurant can accept a delivery (or dine-in) order right now,
 * enforcing live open/snooze/pause state and maximum delivery radius.
 */
export function checkRestaurantServiceability(
  restaurant: {
    restaurantName?: string | null;
    city?: string | null;
    restaurantAddress?: string | null;
    restaurant_address?: string | null;
    address?: string | null;
    restaurantStatus?: string | null;
    isOpen?: boolean | null;
    snoozedUntil?: Date | string | null;
    snoozeReason?: string | null;
    autoPausedUntil?: Date | string | null;
    latitude?: number | null;
    longitude?: number | null;
    defaultPrepTimeMinutes?: number | null;
    isBusyMode?: boolean | null;
  },
  customerLat?: unknown,
  customerLng?: unknown,
  options: { isDelivery?: boolean; maxRadiusKm?: number; customerAddress?: string | null } = {}
): ServiceabilityCheckResult {
  const maxRadiusKm = options.maxRadiusKm ?? MAX_DELIVERY_RADIUS_KM;
  const isDelivery = options.isDelivery !== false;
  const name = restaurant.restaurantName || "Restaurant";
  const now = Date.now();

  if (restaurant.restaurantStatus && restaurant.restaurantStatus !== "active") {
    return {
      serviceable: false,
      code: "RESTAURANT_INACTIVE",
      reason: `${name} is not active on the platform right now.`,
      maxRadiusKm,
    };
  }

  if (restaurant.autoPausedUntil && new Date(restaurant.autoPausedUntil).getTime() > now) {
    const mins = Math.ceil((new Date(restaurant.autoPausedUntil).getTime() - now) / 60000);
    return {
      serviceable: false,
      code: "RESTAURANT_PAUSED",
      reason: `${name} is temporarily paused due to high order volume or kitchen SLA. Resuming in ${mins} mins.`,
      maxRadiusKm,
    };
  }

  if (restaurant.snoozedUntil && new Date(restaurant.snoozedUntil).getTime() > now) {
    const mins = Math.ceil((new Date(restaurant.snoozedUntil).getTime() - now) / 60000);
    return {
      serviceable: false,
      code: "RESTAURANT_SNOOZED",
      reason: `${name} has temporarily snoozed incoming orders (${restaurant.snoozeReason || "Kitchen break"}). Try again in ${mins} mins.`,
      maxRadiusKm,
    };
  }

  if (restaurant.isOpen === false) {
    return {
      serviceable: false,
      code: "RESTAURANT_CLOSED",
      reason: `${name} is currently closed and not accepting online orders.`,
      maxRadiusKm,
    };
  }

  if (!isDelivery) {
    return { serviceable: true, maxRadiusKm };
  }

  // Same-city check: Restaurant and delivery address have to be from the same city!
  const restAddress = restaurant.restaurantAddress || restaurant.restaurant_address || restaurant.address;
  if (options.customerAddress && !isSameCity(options.customerAddress, restaurant.city, restAddress)) {
    const restCity = restaurant.city ? ` in ${restaurant.city.trim()}` : "";
    return {
      serviceable: false,
      code: "DIFFERENT_CITY",
      reason: `${name} is located${restCity}. Orders are only delivered within the same city.`,
      maxRadiusKm,
    };
  }

  if (!isValidCoordinatePair(restaurant.latitude, restaurant.longitude)) {
    return {
      serviceable: false,
      code: "MISSING_RESTAURANT_LOCATION",
      reason: `${name} does not have verified GPS coordinates configured for delivery.`,
      maxRadiusKm,
    };
  }

  if (!isValidCoordinatePair(customerLat, customerLng)) {
    return {
      serviceable: false,
      code: "MISSING_CUSTOMER_LOCATION",
      reason: "Please select a valid delivery address with GPS coordinates before placing a delivery order.",
      maxRadiusKm,
    };
  }

  const distKm = Number(
    haversineDistance(
      Number(restaurant.latitude),
      Number(restaurant.longitude),
      Number(customerLat),
      Number(customerLng)
    ).toFixed(2)
  );

  if (distKm > maxRadiusKm) {
    const restCity = restaurant.city ? ` (${restaurant.city})` : "";
    return {
      serviceable: false,
      code: "OUT_OF_DELIVERY_RANGE",
      distanceKm: distKm,
      maxRadiusKm,
      reason: `${name}${restCity} is ${distKm.toFixed(1)} km away from your delivery location and does not deliver beyond ${maxRadiusKm} km. Please choose a nearby restaurant or switch your delivery address.`,
    };
  }

  const baseEta = calculateSwiggyETA(
    Number(restaurant.latitude),
    Number(restaurant.longitude),
    Number(customerLat),
    Number(customerLng),
    1
  );
  const busyBuffer = restaurant.isBusyMode ? 15 : 0;

  return {
    serviceable: true,
    distanceKm: distKm,
    maxRadiusKm,
    estimatedDeliveryMinutes: Math.max(15, baseEta + busyBuffer),
  };
}
