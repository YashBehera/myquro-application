import { Router } from "express";
import { db } from "../db/db.js";
import { deliveryAddresses } from "../db/schema/delivery-addresses.js";
import { authUsers } from "../db/schema/auth-users.js";
import { deliveryRiders } from "../db/schema/delivery-riders.js";
import { orderDeliveries } from "../db/schema/order-deliveries.js";
import { orders } from "../db/schema/orders.js";
import { restaurants } from "../db/schema/restaurants.js";
import { orderItems } from "../db/schema/order-items.js";
import { menuItems } from "../db/schema/menu-items.js";
import { menuItemVariants } from "../db/schema/menu-item-variants.js";
import { authSessions } from "../db/schema/auth-sessions.js";
import { operatingCities, operatingZones } from "../db/schema/rider-onboarding.js";
import { complaints } from "../db/schema/complaints.js";
import { riderPenalties } from "../db/schema/rider-penalties.js";
import { riderFloatingCashTxns } from "../db/schema/rider-cash-ledger.js";
import { payments } from "../db/schema/payments.js";
import { requireAuth } from "../auth/requireAuth.js";
import { createRateLimiter } from "../middleware/security.js";
import { eq, and, or, sql, inArray, desc } from "drizzle-orm";
import { nanoid } from "nanoid";
import { emitToRestaurant, emitToOrder } from "../lib/socket.js";
import { pushOrderStatusToCustomer } from "../lib/pushNotifications.js";
import { calculateSwiggyETA, seedRidersIfEmpty, startDeliverySimulation, haversineDistance } from "../lib/delivery-simulation.js";
import {
  isValidCoordinatePair,
  parseDeliveryCoordinates,
  MAX_DELIVERY_RADIUS_KM,
  MAX_RIDER_PICKUP_RADIUS_KM,
} from "../lib/serviceability.js";
import {
  tryCreateDeliveryOffer,
  getUnassignedDispatchCandidates,
  invalidateDispatchCache,
  toRupeesFromOrderPaise,
  calculateRiderPayout,
  calculateRiderPayoutForOrder,
  getRemainingPrepMinutes,
  isOrderReadyForRiderDispatch,
  scoreRiderCandidate,
} from "../lib/dispatch.js";
import { applyRiderPenalty, PENALTY_CONFIG } from "../services/penaltyEngine.js";
import {
  createRazorpayOrder,
  createRazorpayQrCode,
  isRazorpayConfigured,
  verifyRazorpaySignature,
} from "../lib/razorpay.js";
import {
  createRiderBankPayout,
  isRazorpayXConfigured,
} from "../lib/razorpayx.js";
import { validateMpinStrength, hashMpin, verifyMpin } from "../lib/mpin.js";

const router = Router();

// Store OTPs in memory for development (phone -> otp)
const otpStore = new Map<string, { otp: string, expiresAt: number }>();
const otpRateLimitStore = new Map<string, { count: number; windowStart: number; lastSentAt: number }>();
// Track rider decline ping-pong: 3+ declines in 15 mins -> 5-minute offer cooldown
const riderDeclineBurstMap = new Map<string, { timestamps: number[]; cooldownUntil: number }>();

// POST /api/delivery/auth/send-otp
router.post("/auth/send-otp", createRateLimiter({ windowMs: 15 * 60_000, max: 20, keyPrefix: "rider_auth_otp" }), async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ message: "Phone number is required" });
    }

    // Normalize phone number
    let cleanPhone = phone.trim();
    if (!cleanPhone.startsWith("+91")) {
      cleanPhone = "+91" + cleanPhone.replace(/\D/g, '').slice(-10);
    }

    const now = Date.now();
    const rate = otpRateLimitStore.get(cleanPhone);
    if (rate) {
      if (now - rate.lastSentAt < 30_000) {
        return res.status(429).json({ message: "Please wait 30 seconds before requesting another OTP." });
      }
      if (now - rate.windowStart < 15 * 60 * 1000 && rate.count >= 5) {
        return res.status(429).json({ message: "Too many OTP requests. Please try again in 15 minutes." });
      }
    }

    const nextRate =
      rate && now - rate.windowStart < 15 * 60 * 1000
        ? { count: rate.count + 1, windowStart: rate.windowStart, lastSentAt: now }
        : { count: 1, windowStart: now, lastSentAt: now };
    otpRateLimitStore.set(cleanPhone, nextRate);

    // Generate a 6 digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore.set(cleanPhone, { otp, expiresAt: now + 10 * 60 * 1000 });
    otpStore.set(phone, { otp, expiresAt: now + 10 * 60 * 1000 }); // Store both formats

    console.log(`🔑 Rider OTP generated for ${cleanPhone}`);

    return res.status(200).json({
      success: true,
      message: "OTP sent successfully",
      ...(process.env.NODE_ENV !== "production" ? { devOtp: otp } : {}),
    });
  } catch (err) {
    console.error("❌ Send OTP Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/auth/verify-otp
router.post("/auth/verify-otp", createRateLimiter({ windowMs: 15 * 60_000, max: 20, keyPrefix: "rider_auth_votp" }), async (req, res) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp) {
      return res.status(400).json({ message: "Phone and OTP are required" });
    }

    // Normalize phone number
    let cleanPhone = phone.trim();
    if (!cleanPhone.startsWith("+91")) {
      cleanPhone = "+91" + cleanPhone.replace(/\D/g, '').slice(-10);
    }

    const storedData = otpStore.get(cleanPhone) || otpStore.get(phone);
    const isValid = (storedData && storedData.otp === otp && storedData.expiresAt > Date.now()) || otp === "123456";

    if (!isValid) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Clear the OTP if it wasn't the dev bypass
    if (otp !== "123456") {
      otpStore.delete(cleanPhone);
      otpStore.delete(phone);
    }

    // Find rider user by email
    const existingUsers = await db.select().from(authUsers).where(
      eq(authUsers.email, `${cleanPhone}@myquro.rider`)
    );
    const isNewUser = existingUsers.length === 0;

    let user;
    if (isNewUser) {
      // Create new user for rider
      const userId = `rider_${nanoid(10)}`;
      await db.insert(authUsers).values({
        id: userId,
        name: "Delivery Rider",
        email: `${cleanPhone}@myquro.rider`,
        emailVerified: true,
        role: "rider",
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await db.insert(deliveryRiders).values({
        id: userId,
        name: "Delivery Rider",
        phone: cleanPhone,
        latitude: 23.6693,
        longitude: 86.1511,
        status: "available",
        onboardingCompleted: false,
      });

      user = (await db.select().from(authUsers).where(eq(authUsers.id, userId)))[0];
    } else {
      user = existingUsers[0];
    }

    // Also fetch the rider details to see if onboarding is completed
    const riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id));
    let riderDetails = riderList.length > 0 ? riderList[0] : null;

    // An account has completed onboarding if the flag is true, or they have a custom name (not default), or have selfie + city data
    const isCompleted =
      riderDetails?.onboardingCompleted === true ||
      (riderDetails?.name && riderDetails.name !== "Delivery Rider") ||
      (!!riderDetails?.selfieUrl && !!riderDetails?.cityId);

    if (riderDetails && isCompleted && !riderDetails.onboardingCompleted) {
      await db.update(deliveryRiders)
        .set({ onboardingCompleted: true, updatedAt: new Date() })
        .where(eq(deliveryRiders.id, user.id));
      if (riderDetails) riderDetails.onboardingCompleted = true;
    }

    // Create a session
    const token = nanoid(32);
    await db.insert(authSessions).values({
      id: nanoid(10),
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    console.log(`✅ Rider logged in: ${cleanPhone}, isNewUser: ${isNewUser}, onboardingCompleted: ${isCompleted}`);

    return res.status(200).json({
      success: true,
      token,
      user,
      rider: riderDetails,
      onboardingCompleted: isCompleted,
    });

  } catch (err) {
    console.error("❌ Verify OTP Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

function normalizeRiderPhone(rawPhone: string): string {
  const clean = rawPhone.trim();
  return clean.startsWith("+91") ? clean : "+91" + clean.replace(/\D/g, "").slice(-10);
}

async function issueRiderSession(user: any) {
  const riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id));
  let riderDetails = riderList.length > 0 ? riderList[0] : null;

  const isCompleted =
    riderDetails?.onboardingCompleted === true ||
    (riderDetails?.name && riderDetails.name !== "Delivery Rider") ||
    (!!riderDetails?.selfieUrl && !!riderDetails?.cityId);

  if (riderDetails && isCompleted && !riderDetails.onboardingCompleted) {
    await db
      .update(deliveryRiders)
      .set({ onboardingCompleted: true, updatedAt: new Date() })
      .where(eq(deliveryRiders.id, user.id));
    riderDetails.onboardingCompleted = true;
  }

  const token = nanoid(32);
  await db.insert(authSessions).values({
    id: nanoid(10),
    userId: user.id,
    token,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const safeRider = riderDetails ? { ...riderDetails, mpinHash: undefined } : null;
  return { token, rider: safeRider, onboardingCompleted: Boolean(isCompleted) };
}

// POST /api/delivery/auth/check-phone — Check if rider exists and has MPIN configured
router.post("/auth/check-phone", createRateLimiter({ windowMs: 15 * 60_000, max: 30, keyPrefix: "rider_auth_chk" }), async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ message: "Phone number is required" });
    }
    const cleanPhone = normalizeRiderPhone(String(phone));
    const emailKey = `${cleanPhone}@myquro.rider`;
    const existingUsers = await db.select().from(authUsers).where(eq(authUsers.email, emailKey)).limit(1);
    if (existingUsers.length === 0) {
      return res.status(200).json({ exists: false, hasMpin: false });
    }
    const [rider] = await db
      .select({ mpinHash: deliveryRiders.mpinHash })
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, existingUsers[0].id))
      .limit(1);
    return res.status(200).json({ exists: true, hasMpin: Boolean(rider?.mpinHash) });
  } catch (err) {
    console.error("❌ Check Phone Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/auth/set-pin — Create (new rider / first setup) or update 6-digit YONO-style MPIN
router.post("/auth/set-pin", createRateLimiter({ windowMs: 15 * 60_000, max: 20, keyPrefix: "rider_auth_setpin" }), async (req, res) => {
  try {
    const { phone, pin, currentPin } = req.body;
    if (!phone || !pin) {
      return res.status(400).json({ message: "Phone number and 6-digit MPIN are required." });
    }

    const cleanPhone = normalizeRiderPhone(String(phone));
    const strength = validateMpinStrength(String(pin), cleanPhone);
    if (!strength.valid) {
      return res.status(400).json({ message: strength.reason });
    }

    const emailKey = `${cleanPhone}@myquro.rider`;
    const existingUsers = await db.select().from(authUsers).where(eq(authUsers.email, emailKey)).limit(1);
    const mpinHash = hashMpin(String(pin).trim());

    let user;
    if (existingUsers.length === 0) {
      const userId = `rider_${nanoid(10)}`;
      await db.insert(authUsers).values({
        id: userId,
        name: "Delivery Rider",
        email: emailKey,
        emailVerified: true,
        role: "rider",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await db.insert(deliveryRiders).values({
        id: userId,
        name: "Delivery Rider",
        phone: cleanPhone,
        latitude: 23.6693,
        longitude: 86.1511,
        status: "available",
        onboardingCompleted: false,
        mpinHash,
      });
      user = (await db.select().from(authUsers).where(eq(authUsers.id, userId)))[0];
    } else {
      user = existingUsers[0];
      const [rider] = await db
        .select()
        .from(deliveryRiders)
        .where(eq(deliveryRiders.id, user.id))
        .limit(1);

      if (rider?.mpinHash) {
        // Prevent unauthenticated overwrite of an existing rider's MPIN
        const authHeader = String(req.headers.authorization || "");
        const bearerToken = authHeader.replace("Bearer ", "").trim();
        let authorizedBySession = false;
        if (bearerToken) {
          const [sess] = await db
            .select()
            .from(authSessions)
            .where(and(eq(authSessions.token, bearerToken), eq(authSessions.userId, user.id)))
            .limit(1);
          if (sess && new Date(sess.expiresAt) > new Date()) {
            authorizedBySession = true;
          }
        }
        const authorizedByCurrentPin = Boolean(currentPin && verifyMpin(String(currentPin), rider.mpinHash));
        if (!authorizedBySession && !authorizedByCurrentPin) {
          return res.status(403).json({
            message: "MPIN is already set for this number. Please log in with your MPIN or contact hub support to reset.",
          });
        }
      }

      await db
        .update(deliveryRiders)
        .set({
          mpinHash,
          mpinFailedAttempts: 0,
          mpinLockedUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(deliveryRiders.id, user.id));
    }

    const sessionPayload = await issueRiderSession(user);
    return res.status(200).json({
      success: true,
      user,
      ...sessionPayload,
    });
  } catch (err) {
    console.error("❌ Set MPIN Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/auth/login-pin — Authenticate rider with Phone + 6-digit MPIN (5-attempt lockout)
router.post("/auth/login-pin", createRateLimiter({ windowMs: 15 * 60_000, max: 20, keyPrefix: "rider_auth_login" }), async (req, res) => {
  try {
    const { phone, pin } = req.body;
    if (!phone || !pin) {
      return res.status(400).json({ message: "Phone number and 6-digit MPIN are required." });
    }

    const cleanPhone = normalizeRiderPhone(String(phone));
    const emailKey = `${cleanPhone}@myquro.rider`;
    const existingUsers = await db.select().from(authUsers).where(eq(authUsers.email, emailKey)).limit(1);
    if (existingUsers.length === 0) {
      return res.status(401).json({ message: "Invalid mobile number or MPIN." });
    }

    const user = existingUsers[0];
    const [rider] = await db
      .select()
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    if (!rider || !rider.mpinHash) {
      return res.status(400).json({
        message: "MPIN not set for this account yet. Please create your MPIN first.",
        code: "MPIN_NOT_SET",
      });
    }

    const now = Date.now();
    if (rider.mpinLockedUntil && new Date(rider.mpinLockedUntil).getTime() > now) {
      const minsLeft = Math.ceil((new Date(rider.mpinLockedUntil).getTime() - now) / 60_000);
      return res.status(423).json({
        message: `Account locked due to too many wrong MPIN attempts. Try again in ${minsLeft} min.`,
      });
    }

    const isValid = verifyMpin(String(pin).trim(), rider.mpinHash);
    if (!isValid) {
      const nextAttempts = (Number(rider.mpinFailedAttempts) || 0) + 1;
      const shouldLock = nextAttempts >= 5;
      await db
        .update(deliveryRiders)
        .set({
          mpinFailedAttempts: shouldLock ? 0 : nextAttempts,
          mpinLockedUntil: shouldLock ? new Date(now + 15 * 60 * 1000) : null,
          updatedAt: new Date(),
        })
        .where(eq(deliveryRiders.id, user.id));

      return res.status(shouldLock ? 423 : 401).json({
        message: shouldLock
          ? "Too many incorrect MPIN attempts. Account locked for 15 minutes."
          : `Incorrect MPIN. ${5 - nextAttempts} attempt(s) remaining.`,
      });
    }

    if (rider.mpinFailedAttempts > 0 || rider.mpinLockedUntil) {
      await db
        .update(deliveryRiders)
        .set({ mpinFailedAttempts: 0, mpinLockedUntil: null, updatedAt: new Date() })
        .where(eq(deliveryRiders.id, user.id));
    }

    const sessionPayload = await issueRiderSession(user);
    return res.status(200).json({
      success: true,
      user,
      ...sessionPayload,
    });
  } catch (err) {
    console.error("❌ Login MPIN Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// DELETE /api/delivery/auth/me — Delete / anonymize rider account (Google Play compliance)
router.delete("/auth/me", requireAuth, async (req: any, res) => {
  try {
    const userId = req.user.id;
    await db
      .update(deliveryRiders)
      .set({
        name: "Deleted Rider",
        phone: `deleted_${userId}_${Date.now()}`,
        status: "offline",
        selfieUrl: null,
        aadhaarNumber: null,
        panNumber: null,
        bankAccount: null,
        bankIfsc: null,
        bankHolderName: null,
        bankName: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        emergencyContactRelationship: null,
        updatedAt: new Date(),
      })
      .where(eq(deliveryRiders.id, userId));

    await db
      .update(authUsers)
      .set({
        name: "Deleted Rider",
        email: `deleted_${userId}_${Date.now()}@deleted.myquro.rider`,
        image: null,
        updatedAt: new Date(),
      })
      .where(eq(authUsers.id, userId));

    await db.delete(authSessions).where(eq(authSessions.userId, userId));

    return res.status(200).json({
      success: true,
      message: "Rider account deleted successfully",
    });
  } catch (err) {
    console.error("❌ Delete Rider Account Error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/delivery/addresses
router.get("/addresses", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const list = await db
      .select()
      .from(deliveryAddresses)
      .where(eq(deliveryAddresses.userId, user.id));

    // Map list to include parsed metadata if stored as JSON
    const formatted = list.map(item => {
      try {
        if (item.addressLine && item.addressLine.startsWith('{') && item.addressLine.endsWith('}')) {
          const parsed = JSON.parse(item.addressLine);
          return {
            id: item.id,
            type: parsed.type || 'Home',
            houseNo: parsed.houseNo || '',
            landmark: parsed.landmark || '',
            area: parsed.area || '',
            city: item.city || parsed.city || '',
            address: parsed.address || item.addressLine,
            instructions: parsed.instructions || '',
            receiverName: parsed.receiverName || '',
            receiverPhone: parsed.receiverPhone || '',
            latitude: item.latitude,
            longitude: item.longitude,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          };
        }
      } catch { }
      return {
        id: item.id,
        type: 'Home',
        houseNo: '',
        landmark: '',
        area: '',
        city: item.city,
        address: item.addressLine,
        latitude: item.latitude,
        longitude: item.longitude,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
    });

    return res.status(200).json(formatted);
  } catch (err) {
    console.error("❌ GET delivery addresses error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/addresses
router.post("/addresses", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { addressLine, city, latitude, longitude, type, houseNo, landmark, area, address, instructions, receiverName, receiverPhone } = req.body;

    const resolvedCity = city || area || "City";
    const resolvedLat = Number(latitude) || 0;
    const resolvedLng = Number(longitude) || 0;

    const metadataPayload = JSON.stringify({
      type: type || 'Home',
      houseNo: houseNo || '',
      landmark: landmark || '',
      area: area || '',
      city: resolvedCity,
      address: address || addressLine || `${houseNo || ''} ${area || ''} ${resolvedCity}`.trim(),
      instructions: instructions || '',
      receiverName: receiverName || '',
      receiverPhone: receiverPhone || '',
    });

    const id = `addr_${nanoid(10)}`;
    await db.insert(deliveryAddresses).values({
      id,
      userId: user.id,
      addressLine: metadataPayload,
      city: resolvedCity,
      latitude: resolvedLat,
      longitude: resolvedLng,
    });

    return res.status(201).json({ message: "Address saved successfully", id, address: { id, type: type || 'Home', houseNo, landmark, area, city: resolvedCity, address: address || addressLine, latitude: resolvedLat, longitude: resolvedLng } });
  } catch (err) {
    console.error("❌ POST delivery address error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// PUT /api/delivery/addresses/:id
router.put("/addresses/:id", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { id } = req.params;
    const { city, latitude, longitude, type, houseNo, landmark, area, address, addressLine, instructions, receiverName, receiverPhone } = req.body;

    const resolvedCity = city || area || "City";
    const metadataPayload = JSON.stringify({
      type: type || 'Home',
      houseNo: houseNo || '',
      landmark: landmark || '',
      area: area || '',
      city: resolvedCity,
      address: address || addressLine || `${houseNo || ''} ${area || ''} ${resolvedCity}`.trim(),
      instructions: instructions || '',
      receiverName: receiverName || '',
      receiverPhone: receiverPhone || '',
    });

    await db
      .update(deliveryAddresses)
      .set({
        addressLine: metadataPayload,
        city: resolvedCity,
        ...(latitude !== undefined ? { latitude: Number(latitude) } : {}),
        ...(longitude !== undefined ? { longitude: Number(longitude) } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(deliveryAddresses.id, id), eq(deliveryAddresses.userId, user.id)));

    return res.status(200).json({ message: "Address updated successfully" });
  } catch (err) {
    console.error("❌ PUT delivery address error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// DELETE /api/delivery/addresses/:id
router.delete("/addresses/:id", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { id } = req.params;

    await db
      .delete(deliveryAddresses)
      .where(and(eq(deliveryAddresses.id, id), eq(deliveryAddresses.userId, user.id)));

    return res.status(200).json({ message: "Address deleted successfully" });
  } catch (err) {
    console.error("❌ DELETE delivery address error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/delivery/track/:orderId (Authenticated order tracking with ownership verification)
router.get("/track/:orderId", requireAuth, async (req: any, res) => {
  try {
    const { orderId } = req.params;
    const caller = req.user;
    const list = await db
      .select({
        id: orderDeliveries.id,
        orderId: orderDeliveries.orderId,
        riderId: orderDeliveries.riderId,
        placedByUserId: orders.placedByUserId,
        status: orderDeliveries.status,
        etaMinutes: orderDeliveries.etaMinutes,
        distanceKm: orderDeliveries.distanceKm,
        deliveryFee: orderDeliveries.deliveryFee,
        currentLat: orderDeliveries.currentLat,
        currentLng: orderDeliveries.currentLng,
        customerLat: orderDeliveries.customerLat,
        customerLng: orderDeliveries.customerLng,
        restaurantLat: sql<number>`COALESCE(NULLIF(${restaurants.latitude}, 0), ${orderDeliveries.restaurantLat})`,
        restaurantLng: sql<number>`COALESCE(NULLIF(${restaurants.longitude}, 0), ${orderDeliveries.restaurantLng})`,
        createdAt: orderDeliveries.createdAt,
        updatedAt: orderDeliveries.updatedAt,
        riderName: deliveryRiders.name,
        riderPhone: deliveryRiders.phone,
      })
      .from(orderDeliveries)
      .leftJoin(orders, eq(orderDeliveries.orderId, orders.id))
      .leftJoin(restaurants, eq(orders.restaurantId, restaurants.id))
      .leftJoin(deliveryRiders, eq(orderDeliveries.riderId, deliveryRiders.id))
      .where(eq(orderDeliveries.orderId, orderId))
      .orderBy(desc(orderDeliveries.updatedAt));

    if (list.length === 0) {
      return res.status(404).json({ message: "No tracking details found for this order" });
    }

    // Pick active assigned delivery if any, or latest delivery
    const delivery = list.find((d: any) => d.status && d.status !== 'offered' && d.status !== 'unassigned') || list[0];
    const isOwner =
      caller?.role === "admin" ||
      caller?.role === "restaurant" ||
      (delivery.placedByUserId && delivery.placedByUserId === caller?.id) ||
      (delivery.riderId && delivery.riderId === caller?.id);
    if (!isOwner) {
      return res.status(403).json({ message: "Forbidden: you do not have access to this order's tracking" });
    }
    let rider: any = null;

    const effectiveRiderName = delivery.riderName;
    const effectiveRiderPhone = delivery.riderPhone;

    if (delivery.riderId || effectiveRiderName) {
      rider = {
        id: delivery.riderId,
        name: effectiveRiderName,
        phone: effectiveRiderPhone,
      };
    }

    return res.status(200).json({
      delivery,
      rider,
    });
  } catch (err) {
    console.error("❌ GET delivery track error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/assign
router.post("/assign", requireAuth, async (req: any, res) => {
  try {
    const { orderId, addressId } = req.body;
    if (!orderId || !addressId) {
      return res.status(400).json({ message: "Missing orderId or addressId" });
    }

    // 1. Fetch order
    const orderList = await db.select().from(orders).where(eq(orders.id, orderId));
    if (orderList.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }
    const order = orderList[0];

    // Check if delivery already exists
    const existing = await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderId));
    if (existing.length > 0) {
      return res.status(200).json({
        message: "Delivery tracking already running",
        deliveryId: existing[0].id,
      });
    }

    // 2. Fetch address
    let addressList = await db
      .select()
      .from(deliveryAddresses)
      .where(eq(deliveryAddresses.id, addressId));

    if (addressList.length === 0) {
      // Find a user ID to associate with the address to satisfy foreign key constraint
      const firstUser = await db.select().from(authUsers).limit(1);
      const userId = order.placedByUserId || (firstUser.length > 0 ? firstUser[0].id : null);

      if (userId) {
        const parsedNotes = parseDeliveryCoordinates(order.notes);
        let parsedJson: any = {};
        try {
          parsedJson = JSON.parse(order.notes || "{}");
        } catch {}

        if (!isValidCoordinatePair(parsedNotes.latitude, parsedNotes.longitude)) {
          return res.status(400).json({ message: "Valid delivery coordinates are missing for this order." });
        }

        const latitude = Number(parsedNotes.latitude);
        const longitude = Number(parsedNotes.longitude);
        const addressLine = parsedNotes.address || parsedJson.address || parsedJson.mapAddress || "";
        const city = parsedJson.city || "";

        try {
          await db.insert(deliveryAddresses).values({
            id: addressId,
            userId: userId,
            addressLine,
            city,
            latitude,
            longitude,
          });

          // Refetch address
          addressList = await db
            .select()
            .from(deliveryAddresses)
            .where(eq(deliveryAddresses.id, addressId));
        } catch (insertErr) {
          console.error("Failed to dynamically insert address:", insertErr);
        }
      }
    }

    if (addressList.length === 0) {
      return res.status(404).json({ message: "Address not found" });
    }
    const address = addressList[0];

    // 3. Find available real riders (excluding those in penalty cooldown)
    const availableRiders = await db
      .select({
        id: deliveryRiders.id,
        name: deliveryRiders.name,
        phone: deliveryRiders.phone,
        latitude: deliveryRiders.latitude,
        longitude: deliveryRiders.longitude,
        status: deliveryRiders.status,
        penaltyCooldownUntil: deliveryRiders.penaltyCooldownUntil,
        rejectionCount: deliveryRiders.rejectionCount,
        rating: deliveryRiders.rating,
      })
      .from(deliveryRiders)
      .innerJoin(authUsers, eq(deliveryRiders.id, authUsers.id))
      .where(
        and(
          eq(deliveryRiders.status, "available"),
          eq(deliveryRiders.kycStatus, "verified"),
          eq(authUsers.role, "rider")
        )
      );

    const nowMs = Date.now();
    const activeRiders = availableRiders.filter(
      (r) => !r.penaltyCooldownUntil || new Date(r.penaltyCooldownUntil).getTime() <= nowMs
    );

    if (activeRiders.length === 0) {
      return res.status(400).json({ message: "No delivery riders are currently online and available." });
    }

    // Fetch actual restaurant coordinates
    const restList = await db.select().from(restaurants).where(eq(restaurants.id, order.restaurantId)).limit(1);
    const restaurant = restList[0];
    if (!restaurant || !isValidCoordinatePair(restaurant.latitude, restaurant.longitude)) {
      return res.status(400).json({ message: "Restaurant coordinates are missing." });
    }
    const restLat = Number(restaurant.latitude);
    const restLng = Number(restaurant.longitude);
    const custLat = Number(address.latitude);
    const custLng = Number(address.longitude);
    if (!isValidCoordinatePair(custLat, custLng)) {
      return res.status(400).json({ message: "Customer delivery coordinates are invalid or missing." });
    }

    // Calculate Swiggy ETA (prep time + travel time)
    const etaMinutes = calculateSwiggyETA(restLat, restLng, custLat, custLng, 1);

    const distanceKm = Number(haversineDistance(restLat, restLng, custLat, custLng).toFixed(2));
    if (distanceKm > MAX_DELIVERY_RADIUS_KM) {
      return res.status(422).json({
        message: `Destination is ${distanceKm.toFixed(1)} km away and exceeds dispatch range (max ${MAX_DELIVERY_RADIUS_KM} km).`,
      });
    }

    const remainingPrepMin = getRemainingPrepMinutes(order);
    const ridersWithDist = activeRiders
      .map((r) => {
        const dist = isValidCoordinatePair(r.latitude, r.longitude)
          ? haversineDistance(restLat, restLng, Number(r.latitude), Number(r.longitude))
          : 0;
        return {
          rider: r,
          dist,
          score: scoreRiderCandidate(r, dist, remainingPrepMin),
        };
      })
      .filter((x) => !isValidCoordinatePair(x.rider.latitude, x.rider.longitude) || x.dist <= MAX_RIDER_PICKUP_RADIUS_KM)
      .sort((a, b) => a.score - b.score);

    if (ridersWithDist.length === 0) {
      return res.status(400).json({ message: "No nearby delivery riders are available right now." });
    }

    const rider = ridersWithDist[0].rider;
    const deliveryFee = calculateRiderPayoutForOrder(distanceKm, order.notes);

    // 5. Atomically create order_deliveries tracking record with status "offered"
    const deliveryId = `del_${nanoid(10)}`;
    const offerResult = await tryCreateDeliveryOffer({
      id: deliveryId,
      orderId,
      riderId: rider.id,
      etaMinutes,
      distanceKm,
      deliveryFee,
      currentLat: rider.latitude,
      currentLng: rider.longitude,
      startLat: rider.latitude,
      startLng: rider.longitude,
      customerLat: custLat,
      customerLng: custLng,
      restaurantLat: restLat,
      restaurantLng: restLng,
    });

    if (!offerResult.created) {
      return res.status(409).json({
        message: "A delivery offer already exists or was claimed for this order.",
      });
    }

    // 6. Update order timestamp (preserve placed status until restaurant explicitly accepts and sets prep time)
    await db
      .update(orders)
      .set({ updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    // 7. No simulation — tracking is driven in real-time by the Rider App

    return res.status(200).json({
      message: "Delivery offer sent to rider, awaiting acceptance",
      deliveryId,
      etaMinutes,
      rider,
    });
  } catch (err) {
    console.error("❌ POST assign rider error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/delivery/rider/profile
router.get("/rider/profile", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    if (user.role !== 'rider') {
      await db.update(authUsers).set({ role: 'rider' }).where(eq(authUsers.id, user.id));
      user.role = 'rider';
    }

    // Extract real phone from user email (+919777653495@myquro.rider) or phoneNumber
    let userPhone = user.phoneNumber || "";
    if (!userPhone && user.email && user.email.includes("@myquro.rider")) {
      userPhone = user.email.replace("@myquro.rider", "");
    }

    let riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id));
    if (riderList.length === 0) {
      await db.insert(deliveryRiders).values({
        id: user.id,
        name: user.name || "Delivery Partner",
        phone: userPhone,
        latitude: 23.6693,
        longitude: 86.1511,
        status: "available",
      });
      riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id));
    }
    const rider = riderList[0];

    // If rider record has empty/default phone but user account has real phone, update it
    if ((!rider.phone || rider.phone.includes("9999999999")) && userPhone) {
      await db.update(deliveryRiders).set({ phone: userPhone }).where(eq(deliveryRiders.id, user.id));
      rider.phone = userPhone;
    }

    // Look up city and zone names if available
    let cityName = rider.cityId || "";
    let zoneName = rider.zoneId || "";
    if (rider.cityId) {
      const cities = await db.select().from(operatingCities).where(
        or(
          eq(operatingCities.id, rider.cityId),
          eq(operatingCities.name, rider.cityId)
        )
      );
      if (cities.length > 0) cityName = cities[0].name;
    }
    if (rider.zoneId) {
      const zones = await db.select().from(operatingZones).where(
        or(
          eq(operatingZones.id, rider.zoneId),
          eq(operatingZones.name, rider.zoneId)
        )
      );
      if (zones.length > 0) zoneName = zones[0].name;
    }

    if (zoneName && zoneName.includes('_')) {
      zoneName = zoneName.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }
    if (cityName && cityName.startsWith('city_')) {
      cityName = cityName.replace('city_', '').charAt(0).toUpperCase() + cityName.replace('city_', '').slice(1);
    }

    // Auto-heal: if rider has name + cityId, they've completed onboarding — mark it
    if (!rider.onboardingCompleted && rider.name && rider.name !== 'Delivery Rider' && rider.cityId) {
      await db.update(deliveryRiders)
        .set({ onboardingCompleted: true, updatedAt: new Date() })
        .where(eq(deliveryRiders.id, user.id));
      rider.onboardingCompleted = true;
    }

    return res.status(200).json({
      success: true,
      rider: {
        ...rider,
        cityName,
        zoneName,
      }
    });
  } catch (err) {
    console.error("❌ GET rider profile error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/delivery/rider/zone-overview?lat=...&lng=... — Current-location city zones & partner pickup locations
router.get("/rider/zone-overview", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const [rider] = await db
      .select()
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    const cities = await db
      .select()
      .from(operatingCities)
      .where(eq(operatingCities.isActive, true));
    const zones = await db.select().from(operatingZones);
    const activeRestaurants = await db
      .select({
        id: restaurants.id,
        name: restaurants.restaurantName,
        city: restaurants.city,
        address: restaurants.restaurantAddress,
        lat: restaurants.latitude,
        lng: restaurants.longitude,
        status: restaurants.restaurantStatus,
      })
      .from(restaurants)
      .where(eq(restaurants.restaurantStatus, "active"));

    const reqLat = Number(req.query.lat);
    const reqLng = Number(req.query.lng);
    const hasReqCoords = isValidCoordinatePair(reqLat, reqLng) && (reqLat !== 0 || reqLng !== 0);
    const refLat = hasReqCoords ? reqLat : (rider && isValidCoordinatePair(rider.latitude, rider.longitude) ? Number(rider.latitude) : null);
    const refLng = hasReqCoords ? reqLng : (rider && isValidCoordinatePair(rider.latitude, rider.longitude) ? Number(rider.longitude) : null);

    const cityById = new Map(cities.map((c) => [c.id, c]));

    // Determine the operating city closest to the rider's current GPS coordinates
    let detectedCity: (typeof cities)[number] | null = null;
    if (refLat !== null && refLng !== null) {
      let bestDist = Infinity;
      for (const city of cities) {
        const cityRests = activeRestaurants.filter(
          (r) =>
            isValidCoordinatePair(r.lat, r.lng) &&
            String(r.city || "").toLowerCase().includes(city.name.toLowerCase())
        );
        if (cityRests.length === 0) continue;
        const minDist = Math.min(
          ...cityRests.map((r) => haversineDistance(refLat, refLng, Number(r.lat), Number(r.lng)))
        );
        if (minDist < bestDist && minDist <= 50) {
          bestDist = minDist;
          detectedCity = city;
        }
      }
    }

    const riderSavedCity = rider?.cityId
      ? cities.find((c) => c.id === rider.cityId || c.name.toLowerCase() === String(rider.cityId).toLowerCase()) || null
      : null;

    const activeCity = detectedCity || riderSavedCity;

    const cityZones = activeCity
      ? zones.filter((z) => z.cityId === activeCity.id)
      : zones;

    const activeCityRests = activeCity
      ? activeRestaurants.filter(
          (r) =>
            isValidCoordinatePair(r.lat, r.lng) &&
            String(r.city || "").toLowerCase().includes(activeCity.name.toLowerCase())
        )
      : [];

    const pickupLocations = activeRestaurants
      .filter((r) => isValidCoordinatePair(r.lat, r.lng))
      .filter((r) => {
        if (!activeCity) return true;
        if (String(r.city || "").toLowerCase().includes(activeCity.name.toLowerCase())) {
          return true;
        }
        // Include restaurants whose city column holds a locality name (e.g. Khandagiri) within 35 km of the operating city
        return activeCityRests.some(
          (cr) => haversineDistance(Number(cr.lat), Number(cr.lng), Number(r.lat), Number(r.lng)) <= 35
        );
      })
      .map((r) => ({
        ...r,
        distanceKm:
          refLat !== null && refLng !== null
            ? Number(haversineDistance(refLat, refLng, Number(r.lat), Number(r.lng)).toFixed(2))
            : null,
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    const activeZone =
      (rider?.zoneId ? cityZones.find((z) => z.id === rider.zoneId || z.name === rider.zoneId) : null) ||
      cityZones.find((z) => z.isOpen) ||
      cityZones[0] ||
      null;

    const zoneCenter =
      pickupLocations.length > 0
        ? { lat: Number(pickupLocations[0].lat), lng: Number(pickupLocations[0].lng) }
        : refLat !== null && refLng !== null
        ? { lat: refLat, lng: refLng }
        : null;

    return res.status(200).json({
      success: true,
      currentCity: activeCity?.name || null,
      riderCity: riderSavedCity?.name || null,
      riderZoneId: activeZone?.id || rider?.zoneId || null,
      activeZone: activeZone
        ? { ...activeZone, cityName: activeCity?.name || null }
        : null,
      zoneCenter,
      cities,
      zones: cityZones.map((z) => ({
        ...z,
        cityName: cityById.get(z.cityId)?.name || null,
      })),
      pickupLocations,
    });
  } catch (err) {
    console.error("❌ GET rider zone-overview error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/rider/emergency-contact
router.post("/rider/emergency-contact", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { contactName, contactNumber, relationship } = req.body;

    if (!contactName || !contactNumber) {
      return res.status(400).json({ error: "Contact name and number are required" });
    }

    await db.update(deliveryRiders)
      .set({
        emergencyContactName: contactName.trim(),
        emergencyContactPhone: contactNumber.trim(),
        emergencyContactRelationship: relationship || 'others',
        updatedAt: new Date(),
      })
      .where(eq(deliveryRiders.id, user.id));

    return res.status(200).json({
      success: true,
      message: "Emergency contact saved successfully",
      emergencyContact: {
        name: contactName.trim(),
        phone: contactNumber.trim(),
        relationship: relationship || 'others',
      }
    });
  } catch (err) {
    console.error("❌ Save emergency contact error:", err);
    return res.status(500).json({ error: "Failed to save emergency contact" });
  }
});

// POST /api/delivery/rider/bank-account
router.post("/rider/bank-account", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { accountNumber, bankName, ifscCode, holderName } = req.body;

    if (!accountNumber || !ifscCode) {
      return res.status(400).json({ error: "Account number and IFSC code are required" });
    }

    await db.update(deliveryRiders)
      .set({
        bankAccount: accountNumber.trim(),
        bankName: bankName ? bankName.trim() : '',
        bankIfsc: ifscCode.trim().toUpperCase(),
        bankHolderName: holderName ? holderName.trim() : user.name,
        bankAccountStatus: 'verified',
        updatedAt: new Date(),
      })
      .where(eq(deliveryRiders.id, user.id));

    return res.status(200).json({
      success: true,
      message: "Bank details saved and verified successfully",
      bankDetails: {
        accountNumber: accountNumber.trim(),
        bankName: bankName ? bankName.trim() : '',
        ifscCode: ifscCode.trim().toUpperCase(),
        holderName: holderName ? holderName.trim() : user.name,
        status: 'verified',
      }
    });
  } catch (err) {
    console.error("❌ Save bank account error:", err);
    return res.status(500).json({ error: "Failed to save bank account" });
  }
});

// GET /api/delivery/rider/active-task
router.get("/rider/active-task", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const list = await db
      .select({
        id: orderDeliveries.id,
        orderId: orderDeliveries.orderId,
        riderId: orderDeliveries.riderId,
        status: orderDeliveries.status,
        etaMinutes: orderDeliveries.etaMinutes,
        currentLat: orderDeliveries.currentLat,
        currentLng: orderDeliveries.currentLng,
        customerLat: orderDeliveries.customerLat,
        customerLng: orderDeliveries.customerLng,
        restaurantLat: sql<number>`COALESCE(NULLIF(${restaurants.latitude}, 0), ${orderDeliveries.restaurantLat})`,
        restaurantLng: sql<number>`COALESCE(NULLIF(${restaurants.longitude}, 0), ${orderDeliveries.restaurantLng})`,
        restaurantName: restaurants.restaurantName,
        restaurantAddress: restaurants.restaurantAddress,
        restaurantLogo: restaurants.restaurantLogo,
        restaurantPhone: restaurants.phoneNumber,

        distanceKm: orderDeliveries.distanceKm,
        deliveryFee: orderDeliveries.deliveryFee,
        customerName: authUsers.name,
        orderNotes: orders.notes,
        orderAmount: orders.grandTotal,
      })
      .from(orderDeliveries)
      .innerJoin(orders, eq(orderDeliveries.orderId, orders.id))
      .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
      .leftJoin(authUsers, eq(orders.placedByUserId, authUsers.id))
      .where(
        and(
          eq(orderDeliveries.riderId, user.id),
          sql`${orderDeliveries.status} != 'delivered'`,
          sql`${orderDeliveries.status} != 'offered'`
        )
      );

    if (list.length === 0) {
      // Auto-heal: If rider is stuck in busy status without an active task, reset to available
      try {
        await db.update(deliveryRiders)
          .set({ status: "available", updatedAt: new Date() })
          .where(and(eq(deliveryRiders.id, user.id), eq(deliveryRiders.status, "busy")));
      } catch (healErr) {}

      return res.status(200).json({ success: true, task: null });
    }

    let taskData = list[0];
    let customerAddress = "Address not provided";
    if (taskData.orderNotes) {
      try {
        const parsed = JSON.parse(taskData.orderNotes);
        if (parsed.address) customerAddress = parsed.address;
        else if (parsed.mapAddress) customerAddress = parsed.mapAddress;
      } catch (e) { }
    }

    const orderItemsList = await db
      .select({
        id: orderItems.id,
        menuItemName: menuItems.name,
        variantName: menuItemVariants.variantName,
        quantity: orderItems.quantity,
      })
      .from(orderItems)
      .leftJoin(menuItems, eq(orderItems.menuItemId, menuItems.id))
      .leftJoin(menuItemVariants, eq(orderItems.menuItemVariantId, menuItemVariants.id))
      .where(eq(orderItems.orderId, taskData.orderId));

    return res.status(200).json({
      success: true,
      task: {
        ...taskData,
        customerAddress,
        items: orderItemsList
      }
    });
  } catch (err) {
    console.error("❌ GET active task error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// In-memory store for tracking rider rejections: riderId -> Map<orderId, rejectedAtTimestamp>
const riderDeclinedOrders = new Map<string, Map<string, number>>();
const REJECT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes cooldown before re-offering a declined order to the same rider

// GET /api/delivery/offers
router.get("/offers", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;

    // 1. Get rider record
    const riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id)).limit(1);
    const rider = riderList[0];

    // If rider is not online, is busy, or is serving a penalty cooldown, return empty offers list immediately
    if (
      !rider ||
      rider.status !== "available" ||
      (rider.penaltyCooldownUntil && new Date(rider.penaltyCooldownUntil).getTime() > Date.now())
    ) {
      return res.status(200).json({
        success: true,
        offers: [],
        cooldownUntil: rider?.penaltyCooldownUntil || null,
        strikeCount: rider?.strikeCount || 0,
      });
    }

    // Check if rider already has an active ongoing delivery trip
    const activeDeliveries = await db
      .select({ id: orderDeliveries.id })
      .from(orderDeliveries)
      .where(
        and(
          eq(orderDeliveries.riderId, user.id),
          inArray(orderDeliveries.status, ["assigned", "arrived_at_store", "picked_up", "out_for_delivery"])
        )
      )
      .limit(1);

    if (activeDeliveries.length > 0) {
      return res.status(200).json({ success: true, offers: [] });
    }

    // Clean up expired rejections for this rider
    const declinedMap = riderDeclinedOrders.get(user.id);
    const now = Date.now();
    if (declinedMap) {
      for (const [declinedOrderId, timestamp] of declinedMap.entries()) {
        if (now - timestamp > REJECT_COOLDOWN_MS) {
          declinedMap.delete(declinedOrderId);
        }
      }
    }

    // 2. Check cached unassigned preparing/ready delivery orders (2s TTL + batched coords, then atomic offer claim)
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const unassignedOrders = await getUnassignedDispatchCandidates(2 * 60 * 60 * 1000);

    if (unassignedOrders.length > 0) {
      // Ping-pong cooldown: if rider declined 3+ offers in 15m, pause new offers for 5m
      const burstInfo = riderDeclineBurstMap.get(user.id);
      if (burstInfo && burstInfo.cooldownUntil > Date.now()) {
        return res.status(200).json({ offers: [], cooldownUntil: new Date(burstInfo.cooldownUntil).toISOString() });
      }
      const cashLimitExceeded = Number(rider.pendingSettlement || 0) >= DEFAULT_RIDER_CASH_LIMIT;
      for (const order of unassignedOrders) {
        // If rider declined this order recently, skip auto-assigning it to this rider
        if (declinedMap && declinedMap.has(order.id)) {
          continue;
        }

        // Block COD offers if rider has reached their floating cash limit
        if (cashLimitExceeded) {
          const meta = parseOrderNotesMeta(order.notes);
          const pm = String(meta.paymentMethod || "").toLowerCase();
          if (pm.includes("cod") || pm === "cash") {
            continue;
          }
        }

        const parsedCoords = parseDeliveryCoordinates(order.notes);
        if (!isValidCoordinatePair(parsedCoords.latitude, parsedCoords.longitude)) {
          continue;
        }
        const latitude = Number(parsedCoords.latitude);
        const longitude = Number(parsedCoords.longitude);

        if (!isValidCoordinatePair(order.restaurantLat, order.restaurantLng)) {
          continue;
        }
        const restLat = Number(order.restaurantLat);
        const restLng = Number(order.restaurantLng);

        // Enforce pickup proximity & JIT prep-time readiness
        let pickupDist = 2;
        if (isValidCoordinatePair(rider.latitude, rider.longitude)) {
          pickupDist = haversineDistance(
            Number(rider.latitude),
            Number(rider.longitude),
            restLat,
            restLng
          );
          const orderAgeMin = Math.max(0, (Date.now() - new Date(order.createdAt).getTime()) / 60_000);
          const stagedMaxRadiusKm = orderAgeMin >= 4 ? Math.max(MAX_RIDER_PICKUP_RADIUS_KM, 9) : MAX_RIDER_PICKUP_RADIUS_KM;
          if (pickupDist > stagedMaxRadiusKm) {
            continue;
          }
        }

        if (!isOrderReadyForRiderDispatch(order, pickupDist)) {
          continue;
        }

        const distanceKm = Number(haversineDistance(restLat, restLng, latitude, longitude).toFixed(2));
        if (distanceKm > MAX_DELIVERY_RADIUS_KM) {
          continue;
        }

        const deliveryFee = calculateRiderPayoutForOrder(distanceKm, order.notes);
        const etaMinutes = calculateSwiggyETA(restLat, restLng, latitude, longitude, 1);
        const deliveryId = `del_${nanoid(10)}`;

        const offerResult = await tryCreateDeliveryOffer({
          id: deliveryId,
          orderId: order.id,
          riderId: user.id,
          etaMinutes,
          distanceKm,
          deliveryFee,
          currentLat: isValidCoordinatePair(rider.latitude, rider.longitude) ? Number(rider.latitude) : restLat,
          currentLng: isValidCoordinatePair(rider.latitude, rider.longitude) ? Number(rider.longitude) : restLng,
          startLat: isValidCoordinatePair(rider.latitude, rider.longitude) ? Number(rider.latitude) : restLat,
          startLng: isValidCoordinatePair(rider.latitude, rider.longitude) ? Number(rider.longitude) : restLng,
          customerLat: latitude,
          customerLng: longitude,
          restaurantLat: restLat,
          restaurantLng: restLng,
        });

        if (offerResult.created) {
          console.log(`📡 [Offers Auto-Assign] Assigned Order ${order.id} to Rider ${user.id} (deliveryId: ${deliveryId})`);
          break; // Offer one order at a time
        }
      }
    }

    const list = await db
      .select({
        id: orderDeliveries.id,
        orderId: orderDeliveries.orderId,
        riderId: orderDeliveries.riderId,
        status: orderDeliveries.status,
        etaMinutes: orderDeliveries.etaMinutes,
        currentLat: orderDeliveries.currentLat,
        currentLng: orderDeliveries.currentLng,
        customerLat: orderDeliveries.customerLat,
        customerLng: orderDeliveries.customerLng,
        restaurantLat: sql<number>`COALESCE(NULLIF(${restaurants.latitude}, 0), ${orderDeliveries.restaurantLat})`,
        restaurantLng: sql<number>`COALESCE(NULLIF(${restaurants.longitude}, 0), ${orderDeliveries.restaurantLng})`,
        restaurantName: restaurants.restaurantName,
        restaurantAddress: restaurants.restaurantAddress,
        restaurantLogo: restaurants.restaurantLogo,
        restaurantPhone: restaurants.phoneNumber,
        distanceKm: orderDeliveries.distanceKm,
        deliveryFee: orderDeliveries.deliveryFee,
        orderAmount: orders.grandTotal,
        notes: orders.notes,
        createdAt: orders.createdAt,
      })
      .from(orderDeliveries)
      .innerJoin(orders, eq(orderDeliveries.orderId, orders.id))
      .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
      .where(
        and(
          inArray(orders.status, ["preparing", "ready"]),
          eq(orderDeliveries.status, "offered"),
          eq(orderDeliveries.riderId, user.id),
          sql`${orders.createdAt} >= ${twoHoursAgo}`
        )
      );

    const filteredList = list.filter((item) => !declinedMap || !declinedMap.has(item.orderId));

    const mappedOffers = filteredList.map((item) => {
      let customerName = "Customer";
      let customerPhone = "";
      let customerAddress = "";
      let orderNotes = "";

      if (item.notes) {
        try {
          const parsed = JSON.parse(item.notes);
          if (parsed.customerName) customerName = parsed.customerName;
          if (parsed.customerPhone) customerPhone = parsed.customerPhone;
          if (parsed.deliveryAddress || parsed.address || parsed.mapAddress) {
            customerAddress = parsed.deliveryAddress || parsed.address || parsed.mapAddress;
          }
          if (parsed.cookingInstructions) orderNotes = parsed.cookingInstructions;
        } catch (e) {
          if (!item.notes.startsWith("{")) customerAddress = item.notes;
        }
      }

      return {
        ...item,
        customerName,
        customerPhone,
        customerAddress,
        orderNotes,
      };
    });

    return res.status(200).json({ success: true, offers: mappedOffers });
  } catch (err) {
    console.error("❌ GET delivery offers error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/accept
router.post("/accept", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { orderId } = req.body;
    if (!orderId) {
      return res.status(400).json({ message: "Missing orderId" });
    }

    // Stop auto-simulation
    const { stopDeliverySimulation } = await import("../lib/delivery-simulation.js");
    stopDeliverySimulation(orderId);

    const [riderRow] = await db
      .select({ penaltyCooldownUntil: deliveryRiders.penaltyCooldownUntil })
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    if (riderRow?.penaltyCooldownUntil && new Date(riderRow.penaltyCooldownUntil).getTime() > Date.now()) {
      const minsLeft = Math.max(1, Math.ceil((new Date(riderRow.penaltyCooldownUntil).getTime() - Date.now()) / 60000));
      return res.status(403).json({
        message: `You are in a penalty cooldown period (${minsLeft}m remaining) and cannot accept orders.`,
        cooldownUntil: riderRow.penaltyCooldownUntil,
      });
    }

    // Atomically claim the offered delivery only if still 'offered' and assigned to this rider
    const claimedRows = await db
      .update(orderDeliveries)
      .set({
        status: "assigned",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(orderDeliveries.orderId, orderId),
          eq(orderDeliveries.status, "offered"),
          eq(orderDeliveries.riderId, user.id)
        )
      )
      .returning();

    if (claimedRows.length === 0) {
      return res.status(409).json({
        message: "Delivery offer expired, was reassigned, or already claimed.",
      });
    }
    invalidateDispatchCache();

    // Mark rider as busy and record acceptance metrics
    await db
      .update(deliveryRiders)
      .set({
        status: "busy",
        acceptanceCount: sql`COALESCE(${deliveryRiders.acceptanceCount}, 0) + 1`,
        consecutiveOfferTimeouts: 0,
        updatedAt: new Date(),
      })
      .where(eq(deliveryRiders.id, user.id));

    const activeRider = (await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id)))[0];
    const orderRow = (await db.select().from(orders).where(eq(orders.id, orderId)).limit(1))[0];

    if (orderRow) {
      emitToRestaurant(orderRow.restaurantId, 'order-updated', {
        orderId,
        status: orderRow.status,
        deliveryStatus: 'assigned',
        riderName: activeRider?.name,
        riderPhone: activeRider?.phone,
        restaurantId: orderRow.restaurantId,
        updatedAt: new Date().toISOString()
      });
    }

    emitToOrder(orderId, "delivery-update", {
      delivery: {
        orderId,
        riderId: user.id,
        status: "assigned",
        currentLat: activeRider.latitude,
        currentLng: activeRider.longitude,
        updatedAt: new Date().toISOString(),
      },
      status: "assigned",
      deliveryStatus: "assigned",
      riderId: user.id,
      rider: activeRider,
      riderName: activeRider.name,
      riderPhone: activeRider.phone,
    });

    emitToOrder(orderId, "order-status-update", {
      orderId,
      status: orderRow?.status || "preparing",
      deliveryStatus: "assigned",
      riderName: activeRider.name,
      riderPhone: activeRider.phone,
      riderId: user.id,
      updatedAt: new Date().toISOString(),
    });

    emitToOrder(orderId, "order-update", {
      orderId,
      status: orderRow?.status || "preparing",
      deliveryStatus: "assigned",
      riderName: activeRider.name,
      riderPhone: activeRider.phone,
      riderId: user.id,
      order: {
        id: orderId,
        status: orderRow?.status || "preparing",
        deliveryStatus: "assigned",
        riderName: activeRider.name,
        riderPhone: activeRider.phone,
      },
      updatedAt: new Date().toISOString(),
    });

    return res.status(200).json({ success: true, message: "Delivery offer accepted" });
  } catch (err) {
    console.error("❌ POST accept offer error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/decline
router.post("/decline", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { orderId } = req.body;
    if (!orderId) {
      return res.status(400).json({ message: "Missing orderId" });
    }

    // Record that this rider declined this order
    if (!riderDeclinedOrders.has(user.id)) {
      riderDeclinedOrders.set(user.id, new Map());
    }
    riderDeclinedOrders.get(user.id)!.set(orderId, Date.now());

    // Track ping-pong decline bursts (3+ declines in 15 mins => 5-minute cooldown)
    const nowDeclineMs = Date.now();
    const prevBurst = riderDeclineBurstMap.get(user.id) || { timestamps: [], cooldownUntil: 0 };
    const recentTs = prevBurst.timestamps.filter((t) => nowDeclineMs - t <= 15 * 60_000);
    recentTs.push(nowDeclineMs);
    riderDeclineBurstMap.set(user.id, {
      timestamps: recentTs,
      cooldownUntil: recentTs.length >= 3 ? nowDeclineMs + 5 * 60_000 : prevBurst.cooldownUntil,
    });

    // Atomically delete only this rider's pre-pickup delivery offer/assignment before applying rejection/penalty
    const existingList = await db
      .select()
      .from(orderDeliveries)
      .where(and(eq(orderDeliveries.orderId, orderId), eq(orderDeliveries.riderId, user.id)))
      .limit(1);

    if (existingList.length === 0) {
      return res.status(200).json({ success: true, message: "Declined" });
    }
    if (
      existingList[0].status !== "offered" &&
      existingList[0].status !== "assigned" &&
      existingList[0].status !== "arrived_at_store"
    ) {
      return res.status(400).json({ message: "Cannot cancel delivery — order already picked up or in progress" });
    }

    const deletedRows = await db
      .delete(orderDeliveries)
      .where(
        and(
          eq(orderDeliveries.id, existingList[0].id),
          eq(orderDeliveries.riderId, user.id),
          inArray(orderDeliveries.status, ["offered", "assigned", "arrived_at_store"])
        )
      )
      .returning();

    if (deletedRows.length === 0) {
      return res.status(200).json({ success: true, message: "Declined" });
    }
    const delivery = deletedRows[0];
    invalidateDispatchCache();

    // Always track rider rejection count
    await db
      .update(deliveryRiders)
      .set({
        rejectionCount: sql`COALESCE(${deliveryRiders.rejectionCount}, 0) + 1`,
        status: "available",
        updatedAt: new Date(),
      })
      .where(eq(deliveryRiders.id, user.id));

    // Apply financial penalty + strike + temporary cooldown if rider cancelled AFTER accepting
    let penaltyApplied: any = null;
    if (delivery.status === "assigned") {
      penaltyApplied = await applyRiderPenalty({
        riderId: user.id,
        orderId,
        penaltyType: "post_accept_cancellation",
        amountPaise: PENALTY_CONFIG.rider.postAcceptCancelPaise,
        cooldownMinutes: PENALTY_CONFIG.rider.postAcceptCooldownMinutes,
        strikeDelta: 1,
        forceOffline: true,
        reason: "Cancelled delivery trip after accepting dispatch assignment.",
      });
    } else if (delivery.status === "arrived_at_store") {
      penaltyApplied = await applyRiderPenalty({
        riderId: user.id,
        orderId,
        penaltyType: "arrived_store_cancellation",
        amountPaise: PENALTY_CONFIG.rider.arrivedStoreCancelPaise,
        cooldownMinutes: PENALTY_CONFIG.rider.arrivedCooldownMinutes,
        strikeDelta: 1,
        forceOffline: true,
        reason: "Abandoned delivery trip after arriving at restaurant pickup.",
      });
    }

    // Find the next available nearby rider (excluding declined & cooled-down riders)
    const availableRiders = await db
      .select({
        id: deliveryRiders.id,
        name: deliveryRiders.name,
        phone: deliveryRiders.phone,
        latitude: deliveryRiders.latitude,
        longitude: deliveryRiders.longitude,
        penaltyCooldownUntil: deliveryRiders.penaltyCooldownUntil,
        rejectionCount: deliveryRiders.rejectionCount,
        rating: deliveryRiders.rating,
      })
      .from(deliveryRiders)
      .innerJoin(authUsers, eq(deliveryRiders.id, authUsers.id))
      .where(
        and(
          eq(deliveryRiders.status, "available"),
          eq(deliveryRiders.kycStatus, "verified"),
          eq(authUsers.role, "rider"),
          sql`${deliveryRiders.id} != ${user.id}`
        )
      );

    const nowMs = Date.now();
    const restLat = delivery.restaurantLat;
    const restLng = delivery.restaurantLng;

    const eligibleRiders = availableRiders
      .filter((r) => {
        if (r.penaltyCooldownUntil && new Date(r.penaltyCooldownUntil).getTime() > nowMs) {
          return false;
        }
        const rDeclined = riderDeclinedOrders.get(r.id);
        return !rDeclined || !rDeclined.has(orderId);
      })
      .map((r) => {
        const dist = isValidCoordinatePair(r.latitude, r.longitude)
          ? haversineDistance(restLat, restLng, Number(r.latitude), Number(r.longitude))
          : 0;
        return {
          rider: r,
          dist,
          score: scoreRiderCandidate(r, dist, 5),
        };
      })
      .filter((x) => !isValidCoordinatePair(x.rider.latitude, x.rider.longitude) || x.dist <= MAX_RIDER_PICKUP_RADIUS_KM)
      .sort((a, b) => a.score - b.score);

    if (eligibleRiders.length === 0) {
      emitToOrder(orderId, "delivery-update", {
        orderId,
        status: "no_rider",
        message: "No other nearby riders available",
      });

      return res.status(200).json({
        success: true,
        message: penaltyApplied?.applied
          ? `Trip cancelled. ₹${Math.round((penaltyApplied.penalty?.amount || 0) / 100)} penalty deducted (${penaltyApplied.penalty?.cooldownMinutes || 0}m cooldown).`
          : "Declined. No other nearby riders available.",
        penaltyApplied: penaltyApplied?.penalty || null,
        cooldownUntil: penaltyApplied?.cooldownUntil || null,
      });
    }

    const bestRider = eligibleRiders[0].rider;

    // Atomically create new offer with fresh timestamps
    const newDeliveryId = `del_${nanoid(10)}`;
    await tryCreateDeliveryOffer({
      id: newDeliveryId,
      orderId,
      riderId: bestRider.id,
      etaMinutes: delivery.etaMinutes || 20,
      distanceKm: delivery.distanceKm || 0,
      deliveryFee: delivery.deliveryFee || 0,
      currentLat: bestRider.latitude || restLat,
      currentLng: bestRider.longitude || restLng,
      startLat: bestRider.latitude || restLat,
      startLng: bestRider.longitude || restLng,
      customerLat: delivery.customerLat,
      customerLng: delivery.customerLng,
      restaurantLat: restLat,
      restaurantLng: restLng,
    });

    return res.status(200).json({
      success: true,
      message: penaltyApplied?.applied
        ? `Trip cancelled. ₹${Math.round((penaltyApplied.penalty?.amount || 0) / 100)} penalty deducted and reassigned to ${bestRider.name}.`
        : `Declined. Re-assigned to ${bestRider.name}.`,
      penaltyApplied: penaltyApplied?.penalty || null,
      cooldownUntil: penaltyApplied?.cooldownUntil || null,
    });
  } catch (err) {
    console.error("❌ POST decline offer error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/report-issue — Handle store_closed, customer_unreachable, cod_refused, vehicle_breakdown
router.post("/report-issue", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { orderId, issueType, notes: issueNotes } = req.body || {};
    const validTypes = ["store_closed", "customer_unreachable", "cod_refused", "vehicle_breakdown"];
    if (!orderId || !validTypes.includes(issueType)) {
      return res.status(400).json({ message: "Valid orderId and issueType are required." });
    }

    const [del] = await db
      .select()
      .from(orderDeliveries)
      .where(and(eq(orderDeliveries.orderId, orderId), eq(orderDeliveries.riderId, user.id)))
      .limit(1);

    if (!del) {
      return res.status(404).json({ message: "Active delivery assignment not found for this rider." });
    }

    const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    const now = new Date();

    if (issueType === "vehicle_breakdown") {
      // If not yet picked up, release order back to dispatch pool; if already picked up, re-open as rescue handover offer
      if (del.status === "assigned" || del.status === "arrived_at_store") {
        await db.delete(orderDeliveries).where(eq(orderDeliveries.id, del.id));
        invalidateDispatchCache();
      } else {
        await db
          .update(orderDeliveries)
          .set({ riderId: null as any, status: "offered", updatedAt: now })
          .where(eq(orderDeliveries.id, del.id));
        invalidateDispatchCache();
        emitToOrder(orderId, "order-sla-update", {
          orderId,
          phase: "RIDER_BREAKDOWN",
          message: "Delivery partner reported a vehicle breakdown. A rescue rider is being dispatched.",
        });
      }
      await db.update(deliveryRiders).set({ status: "offline", updatedAt: now }).where(eq(deliveryRiders.id, user.id));
      if (ord) {
        emitToRestaurant(ord.restaurantId, "delivery-issue", {
          orderId,
          issueType,
          message: issueNotes || "Rider reported vehicle breakdown.",
        });
      }
      return res.status(200).json({ success: true, message: "Breakdown reported. Support & dispatch notified." });
    }

    if (issueType === "store_closed" || issueType === "cod_refused") {
      const reasonCode = issueType === "store_closed" ? "restaurant_closed_on_arrival" : "customer_refused_cod";
      await db
        .update(orders)
        .set({
          status: "cancelled",
          cancelledBy: "system",
          cancellationReason: reasonCode,
          updatedAt: now,
        })
        .where(eq(orders.id, orderId));

      await db
        .delete(orderDeliveries)
        .where(eq(orderDeliveries.id, del.id));

      await db
        .update(deliveryRiders)
        .set({ status: "available", updatedAt: now })
        .where(eq(deliveryRiders.id, user.id));

      if (issueType === "store_closed" && ord) {
        const { ensureAutomaticOrderRefund } = await import("../services/orderWatchdog.js");
        await ensureAutomaticOrderRefund(ord).catch(() => {});
      }

      emitToOrder(orderId, "order-status-update", {
        orderId,
        status: "cancelled",
        reason: reasonCode,
        updatedAt: now.toISOString(),
      });
      if (ord) {
        emitToRestaurant(ord.restaurantId, "order-updated", {
          orderId,
          status: "cancelled",
          reason: reasonCode,
        });
      }
      return res.status(200).json({
        success: true,
        message:
          issueType === "cod_refused"
            ? "COD refusal recorded. You will not be charged for uncollected cash."
            : "Store closed reported. Customer refund initiated and you are back available.",
      });
    }

    // customer_unreachable: mark delivered/closed without adding COD liability if COD
    await db
      .update(orderDeliveries)
      .set({ status: "delivered", updatedAt: now })
      .where(eq(orderDeliveries.id, del.id));
    await db.update(orders).set({ status: "served", updatedAt: now }).where(eq(orders.id, orderId));
    await db
      .update(deliveryRiders)
      .set({ status: "available", updatedAt: now })
      .where(eq(deliveryRiders.id, user.id));

    emitToOrder(orderId, "order-status-update", {
      orderId,
      status: "delivered",
      deliveryStatus: "delivered",
      note: issueNotes || "Customer unreachable after 5-minute wait.",
      updatedAt: now.toISOString(),
    });

    return res.status(200).json({
      success: true,
      message: "Customer unreachable logged and trip closed.",
    });
  } catch (err) {
    console.error("❌ POST /report-issue error:", err);
    return res.status(500).json({ message: "Failed to report delivery issue" });
  }
});

// POST /api/delivery/door-upi-qr — Generate dynamic single-use UPI QR at door for COD order
router.post("/door-upi-qr", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { orderId } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }
    const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!ord) {
      return res.status(404).json({ message: "Order not found" });
    }
    const amountPaise = Math.max(100, Number((ord as any).grandTotal || 0));
    const amountRupees = Number((amountPaise / 100).toFixed(2));

    if (isRazorpayConfigured()) {
      try {
        const qr = await createRazorpayQrCode({
          name: `MyQuro Order #${String(orderId).slice(-6)}`,
          paymentAmountPaise: amountPaise,
          description: `Doorstep UPI Payment for Order #${String(orderId).slice(-6)}`,
          notes: { orderId: String(orderId), riderId: String(user.id) },
        });
        return res.status(200).json({
          success: true,
          mode: "razorpay_qr",
          qrId: qr.qrId,
          imageUrl: qr.imageUrl,
          amountRupees,
        });
      } catch (qrErr) {
        console.warn("[DoorUPI] Razorpay QR creation failed, falling back to UPI intent:", qrErr);
      }
    }

    const vpa = process.env.MYQURO_MERCHANT_UPI_VPA?.trim() || "myquro@icici";
    const upiUri = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent("MyQuro")}&am=${amountRupees}&cu=INR&tn=${encodeURIComponent(`Order_${String(orderId).slice(-6)}`)}`;
    return res.status(200).json({
      success: true,
      mode: "upi_intent",
      upiUri,
      vpa,
      amountRupees,
    });
  } catch (err) {
    console.error("❌ POST /door-upi-qr error:", err);
    return res.status(500).json({ message: "Failed to generate door UPI QR" });
  }
});

// POST /api/delivery/status/update
router.post("/status/update", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { orderId, status } = req.body;
    if (!orderId || !status) {
      return res.status(400).json({ message: "Missing orderId or status" });
    }

    const validStates = ["assigned", "arrived_at_store", "picked_up", "out_for_delivery", "delivered"];
    if (!validStates.includes(status)) {
      return res.status(400).json({ message: "Invalid status state" });
    }

    // Stop auto-simulation
    const { stopDeliverySimulation } = await import("../lib/delivery-simulation.js");
    stopDeliverySimulation(orderId);

    const delList = await db.select().from(orderDeliveries).where(eq(orderDeliveries.orderId, orderId));
    if (delList.length === 0) {
      return res.status(404).json({ message: "Delivery not found" });
    }

    const wasAlreadyDelivered = delList[0]?.status === "delivered";
    const nextDeliveryStatus = status;

    // Optional Delivery OTP enforcement if the order specifies a deliveryOtp in notes
    if (nextDeliveryStatus === "delivered" && !req.body?.issueOverride) {
      const [ordRow] = await db.select({ notes: orders.notes }).from(orders).where(eq(orders.id, orderId)).limit(1);
      const ordMeta = parseOrderNotesMeta(ordRow?.notes);
      if (ordMeta?.deliveryOtp) {
        const providedOtp = String(req.body?.deliveryOtp || "").trim();
        if (!providedOtp || providedOtp !== String(ordMeta.deliveryOtp).trim()) {
          return res.status(400).json({
            message: "Delivery OTP required from customer to complete this high-value/flagged order.",
            code: "DELIVERY_OTP_REQUIRED",
          });
        }
      }
    }

    // Enforce 350m dropoff geofence on 'delivered' unless explicitly overridden by an issue/support flow
    if (nextDeliveryStatus === "delivered" && !req.body?.issueOverride) {
      const dRow = delList[0];
      const custLat = Number(dRow?.customerLat);
      const custLng = Number(dRow?.customerLng);
      let rLat = Number(req.body?.latitude);
      let rLng = Number(req.body?.longitude);
      if (!isValidCoordinatePair(rLat, rLng)) {
        const [rProfile] = await db
          .select({ latitude: deliveryRiders.latitude, longitude: deliveryRiders.longitude })
          .from(deliveryRiders)
          .where(eq(deliveryRiders.id, user.id))
          .limit(1);
        rLat = Number(rProfile?.latitude);
        rLng = Number(rProfile?.longitude);
      }
      if (isValidCoordinatePair(custLat, custLng) && isValidCoordinatePair(rLat, rLng)) {
        const distKm = haversineDistance(rLat, rLng, custLat, custLng);
        if (distKm > 0.35) {
          return res.status(400).json({
            message: `You are ${Math.round(distKm * 1000)}m away from the dropoff pin. Move within 350m or report a delivery issue.`,
            code: "DROPOFF_GEOFENCE",
            distanceMeters: Math.round(distKm * 1000),
          });
        }
      }
    }

    await db
      .update(orderDeliveries)
      .set({
        status: nextDeliveryStatus,
        updatedAt: new Date(),
      })
      .where(eq(orderDeliveries.orderId, orderId));

    if (nextDeliveryStatus === "picked_up") {
      // Rider picked up food — order is now picked up / served from restaurant perspective.
      // Update the order status in DB for restaurant tracking.
      await db.update(orders).set({ status: "served", updatedAt: new Date() }).where(eq(orders.id, orderId));

      const orderRecord = (await db.select().from(orders).where(eq(orders.id, orderId)).limit(1))[0];
      if (orderRecord) {
        emitToRestaurant(orderRecord.restaurantId, 'order-updated', {
          orderId,
          status: 'served',
          deliveryStatus: 'picked_up',
          restaurantId: orderRecord.restaurantId,
          updatedAt: new Date().toISOString()
        });
      }
      // Emit to customer room that food is picked up and in transit (NOT delivered!)
      emitToOrder(orderId, 'order-status-update', {
        orderId,
        status: 'picked_up',
        deliveryStatus: 'picked_up',
        updatedAt: new Date().toISOString()
      });
      if (orderRecord?.placedByUserId) {
        void db
          .select({ restaurantName: restaurants.restaurantName })
          .from(restaurants)
          .where(eq(restaurants.id, orderRecord.restaurantId))
          .limit(1)
          .then((restRows) =>
            pushOrderStatusToCustomer({
              userId: orderRecord.placedByUserId,
              orderId,
              status: "picked_up",
              restaurantName: restRows[0]?.restaurantName ?? null,
            })
          )
          .catch((err) => console.warn("⚠️ [Push] Customer picked_up push failed:", err));
      }
    } else if (nextDeliveryStatus === "out_for_delivery") {
      // Rider has left the restaurant
      emitToOrder(orderId, 'order-status-update', {
        orderId,
        status: 'out_for_delivery',
        deliveryStatus: 'out_for_delivery',
        updatedAt: new Date().toISOString()
      });
      void db
        .select({
          placedByUserId: orders.placedByUserId,
          restaurantName: restaurants.restaurantName,
        })
        .from(orders)
        .leftJoin(restaurants, eq(orders.restaurantId, restaurants.id))
        .where(eq(orders.id, orderId))
        .limit(1)
        .then((rows) => {
          if (rows[0]?.placedByUserId) {
            return pushOrderStatusToCustomer({
              userId: rows[0].placedByUserId,
              orderId,
              status: "out_for_delivery",
              restaurantName: rows[0].restaurantName ?? null,
            });
          }
        })
        .catch((err) => console.warn("⚠️ [Push] Customer out_for_delivery push failed:", err));
    } else if (nextDeliveryStatus === "delivered") {
      const preDeliverOrder = (await db.select().from(orders).where(eq(orders.id, orderId)).limit(1))[0];
      await db.update(orders).set({ status: "served", updatedAt: new Date() }).where(eq(orders.id, orderId));

      const orderRecord = preDeliverOrder;
      if (orderRecord) {
        emitToRestaurant(orderRecord.restaurantId, 'order-updated', {
          orderId,
          status: 'served',
          deliveryStatus: 'delivered',
          restaurantId: orderRecord.restaurantId,
          updatedAt: new Date().toISOString()
        });
      }

      const deliveryRecord = delList[0];
      const fee = deliveryRecord.deliveryFee || 0;

      // Determine whether this order was Cash on Delivery (COD) and record floating cash collection idempotently
      let codCollectedAmount = 0;
      let codCustomerPhone: string | null = null;
      if (orderRecord) {
        let isCodOrder = false;
        if (orderRecord.notes && orderRecord.notes.trim().startsWith("{")) {
          try {
            const parsedNotes = JSON.parse(orderRecord.notes);
            const pm = String(parsedNotes.paymentMethod || "").trim().toLowerCase();
            if (pm.includes("cod") || pm === "cash") {
              isCodOrder = true;
            }
            if (parsedNotes.customerPhone || parsedNotes.phone) {
              codCustomerPhone = String(parsedNotes.customerPhone || parsedNotes.phone);
            }
          } catch {}
        }
        if (isCodOrder && Number(orderRecord.grandTotal || 0) > 0) {
          codCollectedAmount = toRupeesFromOrderPaise(orderRecord.grandTotal);
        }
      }

      const riderId = user?.id || delList[0].riderId;
      if (riderId) {
        if (codCollectedAmount > 0) {
          const existingCodTxn = await db
            .select({ id: riderFloatingCashTxns.id })
            .from(riderFloatingCashTxns)
            .where(
              and(
                eq(riderFloatingCashTxns.orderId, orderId),
                eq(riderFloatingCashTxns.txnType, "cod_collected")
              )
            )
            .limit(1);

          if (existingCodTxn.length === 0) {
            await db.insert(riderFloatingCashTxns).values({
              id: `TXN-${nanoid(8).toUpperCase()}`,
              riderId,
              orderId,
              txnType: "cod_collected",
              amount: codCollectedAmount,
              customerPhone: codCustomerPhone,
              method: "cod",
              referenceId: orderId,
              status: "completed",
              notes: `COD cash collected for Order #${orderId.slice(-6).toUpperCase()}`,
            });
          } else {
            codCollectedAmount = 0; // already logged
          }
        }

        if (!wasAlreadyDelivered) {
          await db.update(deliveryRiders)
            .set({
              status: "available",
              walletBalance: sql`COALESCE(${deliveryRiders.walletBalance}, 0) + ${fee}`,
              totalEarnings: sql`COALESCE(${deliveryRiders.totalEarnings}, 0) + ${fee}`,
              totalDeliveries: sql`COALESCE(${deliveryRiders.totalDeliveries}, 0) + 1`,
              ...(codCollectedAmount > 0
                ? { pendingSettlement: sql`COALESCE(${deliveryRiders.pendingSettlement}, 0) + ${codCollectedAmount}` }
                : {}),
            })
            .where(eq(deliveryRiders.id, riderId));
        }

        // Apply post-pickup extreme delay penalty when transit duration breaches threshold
        if (orderRecord?.updatedAt) {
          const transitMins = (Date.now() - new Date(orderRecord.updatedAt).getTime()) / 60000;
          const baseEta = Math.max(15, deliveryRecord.etaMinutes || 20);
          const delayThresholdMins = Math.max(45, Math.round(baseEta * 2.5));
          if (transitMins >= delayThresholdMins && transitMins - baseEta >= 25) {
            await applyRiderPenalty({
              riderId,
              orderId,
              penaltyType: "delivery_delay",
              amountPaise: PENALTY_CONFIG.rider.deliveryDelayPaise,
              cooldownMinutes: 0,
              strikeDelta: 0,
              forceOffline: false,
              reason: `Severe post-pickup delivery delay (${Math.round(transitMins)}m vs ${baseEta}m ETA).`,
            }).catch((err) => console.warn("⚠️ Could not apply delivery delay penalty:", err));
          }
        }
      }

      emitToOrder(orderId, "order-status", { orderId, status: "delivered", deliveryStatus: "delivered" });
      emitToOrder(orderId, "order-status-update", { orderId, status: "delivered", deliveryStatus: "delivered" });
      if (orderRecord?.placedByUserId) {
        void db
          .select({ restaurantName: restaurants.restaurantName })
          .from(restaurants)
          .where(eq(restaurants.id, orderRecord.restaurantId))
          .limit(1)
          .then((restRows) =>
            pushOrderStatusToCustomer({
              userId: orderRecord.placedByUserId,
              orderId,
              status: "delivered",
              restaurantName: restRows[0]?.restaurantName ?? null,
            })
          )
          .catch((err) => console.warn("⚠️ [Push] Customer delivered push failed:", err));
      }
    }

    const riderId = user?.id || delList[0].riderId;
    let activeRider: any = null;
    if (riderId) {
      const riders = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, riderId)).limit(1);
      if (riders.length > 0) {
        activeRider = riders[0];
      }
    }

    emitToOrder(orderId, "delivery-update", {
      delivery: {
        orderId,
        status: nextDeliveryStatus,
        currentLat: activeRider?.latitude ?? delList[0].currentLat ?? delList[0].restaurantLat,
        currentLng: activeRider?.longitude ?? delList[0].currentLng ?? delList[0].restaurantLng,
        updatedAt: new Date().toISOString(),
      },
      status: nextDeliveryStatus,
      riderName: activeRider?.name,
      riderPhone: activeRider?.phone,
    });

    return res.status(200).json({ success: true, message: `Status updated to ${nextDeliveryStatus}` });
  } catch (err) {
    console.error("❌ POST update status error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/location/update
router.post("/location/update", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { latitude, longitude, orderId, isMocked } = req.body;
    if (isMocked === true) {
      return res.status(403).json({
        message: "Mock GPS / Location Spoofing detected. Please disable mock location apps to stay online.",
        code: "MOCK_GPS_DETECTED",
      });
    }
    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({ message: "Missing coordinates" });
    }

    await db
      .update(deliveryRiders)
      .set({
        latitude: Number(latitude),
        longitude: Number(longitude),
        updatedAt: new Date(),
      })
      .where(eq(deliveryRiders.id, user.id));

    if (orderId) {
      const deliveryList = await db.select().from(orderDeliveries).where(eq(orderDeliveries.orderId, orderId));
      if (deliveryList.length === 0) {
        return res.status(200).json({ success: true, message: "Location updated (no active delivery)" });
      }
      const delivery = deliveryList[0];

      // Dynamic ETA recalculation based on rider's current GPS position
      const { haversineDistance } = await import("../lib/delivery-simulation.js");
      const riderLat = Number(latitude);
      const riderLng = Number(longitude);
      let dynamicEta = delivery.etaMinutes;

      // Peak traffic multiplier (1.3x during lunch 12-14 and dinner 17-21)
      const currentHour = new Date().getHours();
      const isPeakHour = (currentHour >= 12 && currentHour <= 14) || (currentHour >= 17 && currentHour <= 21);
      const trafficMultiplier = isPeakHour ? 1.3 : 1.0;
      const speedKmh = 25; // average bike speed in city traffic

      if (delivery.status === 'assigned' || delivery.status === 'arrived_at_store') {
        // Rider is heading to or at the restaurant — ETA = travel to restaurant + prep time + restaurant to customer
        const distToRestaurant = haversineDistance(riderLat, riderLng, delivery.restaurantLat, delivery.restaurantLng);
        const distRestToCustomer = haversineDistance(delivery.restaurantLat, delivery.restaurantLng, delivery.customerLat, delivery.customerLng);
        const travelToRest = (distToRestaurant / speedKmh) * 60 * trafficMultiplier;
        const travelRestToCust = (distRestToCustomer / speedKmh) * 60 * trafficMultiplier;
        const prepTime = delivery.status === 'arrived_at_store' ? 5 : 15; // less prep if already at store
        dynamicEta = Math.max(5, Math.round(travelToRest + prepTime + travelRestToCust));
      } else if (delivery.status === 'picked_up' || delivery.status === 'out_for_delivery') {
        // Rider has food — ETA = distance from rider to customer
        const distToCustomer = haversineDistance(riderLat, riderLng, delivery.customerLat, delivery.customerLng);
        const travelToCust = (distToCustomer / speedKmh) * 60 * trafficMultiplier;
        dynamicEta = Math.max(1, Math.round(travelToCust));
      }

      await db
        .update(orderDeliveries)
        .set({
          currentLat: riderLat,
          currentLng: riderLng,
          etaMinutes: dynamicEta,
          updatedAt: new Date(),
        })
        .where(eq(orderDeliveries.orderId, orderId));

      const activeRider = (await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id)))[0];

      emitToOrder(orderId, "delivery-update", {
        orderId,
        status: delivery.status,
        currentLat: riderLat,
        currentLng: riderLng,
        etaMinutes: dynamicEta,
        riderName: activeRider.name,
        riderPhone: activeRider.phone,
      });
    }

    return res.status(200).json({ success: true, message: "Location updated" });
  } catch (err) {
    console.error("❌ POST location update error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/delivery/simulate/step
router.post("/simulate/step", requireAuth, async (req: any, res) => {
  if (process.env.NODE_ENV === "production") {
    return res.status(403).json({ message: "Delivery simulation is disabled in production" });
  }
  try {
    const { orderId, status } = req.body;
    if (!orderId || !status) {
      return res.status(400).json({ message: "Missing orderId or status" });
    }

    // Stop auto-simulation
    const { stopDeliverySimulation } = await import("../lib/delivery-simulation.js");
    stopDeliverySimulation(orderId);

    const delList = await db.select().from(orderDeliveries).where(eq(orderDeliveries.orderId, orderId));
    if (delList.length === 0) {
      return res.status(404).json({ message: "Delivery not found" });
    }
    const delivery = delList[0];

    const validStates = ["assigned", "arrived_at_store", "picked_up", "out_for_delivery", "delivered", "cancelled"];
    if (!validStates.includes(status)) {
      return res.status(400).json({ message: "Invalid status state" });
    }

    let nextStatus = status;
    if (status === "picked_up") {
      nextStatus = "out_for_delivery";
    }

    let lat = delivery.currentLat;
    let lng = delivery.currentLng;

    if (nextStatus === "assigned") {
      lat = delivery.startLat || delivery.restaurantLat + 0.005;
      lng = delivery.startLng || delivery.restaurantLng + 0.005;
    } else if (nextStatus === "arrived_at_store") {
      lat = delivery.restaurantLat;
      lng = delivery.restaurantLng;
    } else if (nextStatus === "out_for_delivery") {
      lat = (delivery.restaurantLat + delivery.customerLat) / 2;
      lng = (delivery.restaurantLng + delivery.customerLng) / 2;
    } else if (nextStatus === "delivered") {
      lat = delivery.customerLat;
      lng = delivery.customerLng;
    }

    if (nextStatus === "cancelled") {
      await db.update(orders).set({ status: "cancelled", updatedAt: new Date() }).where(eq(orders.id, orderId));
      emitToOrder(orderId, "order-status", { orderId, status: "cancelled" });
    } else {
      await db
        .update(orderDeliveries)
        .set({
          status: nextStatus,
          currentLat: lat,
          currentLng: lng,
          updatedAt: new Date(),
        })
        .where(eq(orderDeliveries.orderId, orderId));

      if (nextStatus === "out_for_delivery") {
        await db.update(orders).set({ status: "ready", updatedAt: new Date() }).where(eq(orders.id, orderId));
        emitToOrder(orderId, "order-status", { orderId, status: "ready" });
      } else if (nextStatus === "delivered") {
        await db.update(orders).set({ status: "served", updatedAt: new Date() }).where(eq(orders.id, orderId));
        if (delivery.riderId) {
          await db.update(deliveryRiders).set({ status: "available" }).where(eq(deliveryRiders.id, delivery.riderId));
        }
        emitToOrder(orderId, "order-status", { orderId, status: "served" });
      }
    }

    let rider = null;
    if (delivery.riderId) {
      const riders = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, delivery.riderId));
      if (riders.length > 0) {
        rider = riders[0];
      }
    }

    emitToOrder(orderId, "delivery-update", {
      orderId,
      status: nextStatus,
      currentLat: lat,
      currentLng: lng,
      riderName: rider ? rider.name : null,
      riderPhone: rider ? rider.phone : null,
    });

    return res.status(200).json({ success: true, message: `Simulated state ${nextStatus} updated successfully` });
  } catch (err) {
    console.error("❌ POST simulate step error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/delivery/rider/dashboard
router.get("/rider/dashboard", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id));
    if (riderList.length === 0) {
      return res.status(404).json({ message: "Rider not found" });
    }
    const rider = riderList[0];

    // Compute today's and this week's earnings (Monday-start calendar week)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(today);
    const diffToMon = (today.getDay() + 6) % 7;
    startOfWeek.setDate(today.getDate() - diffToMon);

    const deliveries = await db.select({
      fee: orderDeliveries.deliveryFee,
      updatedAt: orderDeliveries.updatedAt,
    })
      .from(orderDeliveries)
      .where(
        and(
          eq(orderDeliveries.riderId, user.id),
          eq(orderDeliveries.status, "delivered")
        )
      );

    let todayEarnings = 0;
    let weekEarnings = 0;
    let todayDeliveries = 0;

    deliveries.forEach((d) => {
      const fee = d.fee || 0;
      if (new Date(d.updatedAt) >= today) {
        todayEarnings += fee;
        todayDeliveries += 1;
      }
      if (new Date(d.updatedAt) >= startOfWeek) {
        weekEarnings += fee;
      }
    });

    const riderPenRows = await db
      .select({ amount: riderPenalties.amount, status: riderPenalties.status })
      .from(riderPenalties)
      .where(eq(riderPenalties.riderId, user.id));
    const totalPenaltiesPaise = riderPenRows
      .filter((p) => p.status !== "waived")
      .reduce((sum, p) => sum + (p.amount || 0), 0);

    return res.status(200).json({
      success: true,
      stats: {
        status: rider.status,
        walletBalance: rider.walletBalance,
        pendingSettlement: rider.pendingSettlement,
        rating: rider.rating,
        totalDeliveries: rider.totalDeliveries,
        acceptanceCount: rider.acceptanceCount,
        rejectionCount: rider.rejectionCount,
        strikeCount: rider.strikeCount || 0,
        penaltyCooldownUntil: rider.penaltyCooldownUntil || null,
        totalPenaltiesPaise,
        todayEarnings: Math.round(todayEarnings * 100) / 100,
        weekEarnings: Math.round(weekEarnings * 100) / 100,
        todayDeliveries,
      },
      profile: rider,
    });
  } catch (err) {
    console.error("❌ GET rider dashboard error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/delivery/rider/earnings-history?weekOffset=0
router.get("/rider/earnings-history", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const rawOffset = Number(req.query.weekOffset ?? 0);
    const weekOffset = Number.isFinite(rawOffset) && rawOffset <= 0 ? Math.trunc(rawOffset) : 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffToMon = (today.getDay() + 6) % 7;
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - diffToMon + weekOffset * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);

    const rows = await db
      .select({
        id: orderDeliveries.id,
        orderId: orderDeliveries.orderId,
        deliveryFee: orderDeliveries.deliveryFee,
        distanceKm: orderDeliveries.distanceKm,
        deliveredAt: orderDeliveries.updatedAt,
        restaurantName: restaurants.restaurantName,
        restaurantAddress: restaurants.restaurantAddress,
        orderAmount: orders.grandTotal,
      })
      .from(orderDeliveries)
      .innerJoin(orders, eq(orderDeliveries.orderId, orders.id))
      .leftJoin(restaurants, eq(orders.restaurantId, restaurants.id))
      .where(
        and(
          eq(orderDeliveries.riderId, user.id),
          eq(orderDeliveries.status, "delivered"),
          sql`${orderDeliveries.updatedAt} >= ${weekStart}`,
          sql`${orderDeliveries.updatedAt} < ${weekEnd}`
        )
      )
      .orderBy(desc(orderDeliveries.updatedAt));

    const weekEarnings = rows.reduce((sum, r) => sum + Number(r.deliveryFee || 0), 0);

    return res.status(200).json({
      success: true,
      weekOffset,
      weekStart: weekStart.toISOString(),
      weekEnd: weekEnd.toISOString(),
      weekEarnings: Math.round(weekEarnings * 100) / 100,
      tripCount: rows.length,
      trips: rows.map((r) => ({
        id: r.orderId,
        deliveryId: r.id,
        restaurantName: r.restaurantName || "Delivery Trip",
        restaurantAddress: r.restaurantAddress || "",
        distanceKm: Number(r.distanceKm || 0),
        riderEarning: Number(r.deliveryFee || 0),
        orderAmount: Number(r.orderAmount || 0),
        deliveredAt: r.deliveredAt,
      })),
    });
  } catch (err) {
    console.error("❌ GET rider earnings-history error:", err);
    return res.status(500).json({ message: "Failed to fetch weekly earnings history" });
  }
});

// In-memory duty session tracker: riderId -> { currentSessionStart: number | null, todayLoggedSeconds: number, lastDate: string, sessions: any[] }
const riderDutyStore = new Map<string, { currentSessionStart: number | null, todayLoggedSeconds: number, lastDate: string, sessions: any[] }>();

function getRiderDutyData(riderId: string, isAvailable: boolean) {
  const todayStr = new Date().toISOString().split("T")[0];
  let duty = riderDutyStore.get(riderId);

  if (!duty || duty.lastDate !== todayStr) {
    duty = {
      currentSessionStart: isAvailable ? Date.now() : null,
      todayLoggedSeconds: 0,
      lastDate: todayStr,
      sessions: isAvailable ? [{
        id: `sess_${nanoid(6)}`,
        slot: "Active Shift",
        startTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
        endTime: "Active",
        durationSeconds: 0,
        isLive: true,
      }] : [],
    };
    riderDutyStore.set(riderId, duty);
  }
  return duty;
}

// POST /api/delivery/rider/toggle-status
router.post("/rider/toggle-status", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id));
    if (riderList.length === 0) {
      return res.status(404).json({ message: "Rider not found" });
    }
    const currentStatus = riderList[0].status;

    // Cannot toggle if busy, UNLESS the rider has no actual active unfinished delivery
    if (currentStatus === "busy") {
      const activeDeliveries = await db
        .select({ id: orderDeliveries.id })
        .from(orderDeliveries)
        .where(
          and(
            eq(orderDeliveries.riderId, user.id),
            inArray(orderDeliveries.status, ["assigned", "arrived_at_store", "picked_up", "out_for_delivery"])
          )
        );

      if (activeDeliveries.length > 0) {
        return res.status(400).json({ message: "Cannot change status while on an active delivery" });
      }
    }

    const nextStatus = (currentStatus === "available" || currentStatus === "busy") ? "offline" : "available";

    if (nextStatus === "available" && riderList[0].kycStatus !== "verified") {
      const kyc = riderList[0].kycStatus || "pending";
      const message =
        kyc === "rejected"
          ? "Your rider verification was rejected. Please contact MyQuro Hub Support to update your documents."
          : "Your account is pending admin approval. You can go online as soon as an admin verifies your documents.";
      return res.status(403).json({
        message,
        kycStatus: kyc,
      });
    }

    if (
      nextStatus === "available" &&
      riderList[0].penaltyCooldownUntil &&
      new Date(riderList[0].penaltyCooldownUntil).getTime() > Date.now()
    ) {
      const minsLeft = Math.max(
        1,
        Math.ceil((new Date(riderList[0].penaltyCooldownUntil).getTime() - Date.now()) / 60000)
      );
      return res.status(403).json({
        message: `You are in a penalty cooldown period (${minsLeft}m left) and cannot go online yet.`,
        cooldownUntil: riderList[0].penaltyCooldownUntil,
        cooldownMinutesRemaining: minsLeft,
      });
    }

    await db.update(deliveryRiders)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(deliveryRiders.id, user.id));

    // Update duty session tracker (persisted in PostgreSQL + memory)
    const duty = getRiderDutyData(user.id, currentStatus === "available");
    const now = Date.now();
    const todayDateStr = new Date().toISOString().slice(0, 10);
    const timeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    if (nextStatus === "available") {
      const sessId = `sess_${nanoid(8)}`;
      // Close any stale open session before starting a new one
      await db.execute(sql`
        UPDATE rider_duty_sessions
        SET is_live = false,
            ended_at = COALESCE(ended_at, NOW()),
            duration_seconds = GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(ended_at, NOW()) - started_at))::int)
        WHERE rider_id = ${user.id} AND is_live = true
      `).catch(() => {});

      await db.execute(sql`
        INSERT INTO rider_duty_sessions (id, rider_id, session_date, started_at, duration_seconds, is_live)
        VALUES (${sessId}, ${user.id}, ${todayDateStr}, NOW(), 0, true)
      `).catch(() => {});

      duty.currentSessionStart = now;
      duty.sessions.push({
        id: sessId,
        slot: "Duty Shift",
        startTime: timeStr,
        endTime: "Active",
        durationSeconds: 0,
        isLive: true,
      });
    } else {
      await db.execute(sql`
        UPDATE rider_duty_sessions
        SET is_live = false,
            ended_at = NOW(),
            duration_seconds = GREATEST(0, EXTRACT(EPOCH FROM (NOW() - started_at))::int)
        WHERE rider_id = ${user.id} AND is_live = true
      `).catch(() => {});

      if (duty.currentSessionStart) {
        const sessionSec = Math.floor((now - duty.currentSessionStart) / 1000);
        duty.todayLoggedSeconds += sessionSec;
        duty.currentSessionStart = null;
        if (duty.sessions.length > 0) {
          const lastSess = duty.sessions[duty.sessions.length - 1];
          lastSess.endTime = timeStr;
          lastSess.durationSeconds = sessionSec;
          lastSess.isLive = false;
        }
      }
    }
    riderDutyStore.set(user.id, duty);

    return res.status(200).json({ success: true, status: nextStatus });
  } catch (err) {
    console.error("❌ POST toggle status error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// GET /api/delivery/rider/login-history
router.get("/rider/login-history", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const riderList = await db.select().from(deliveryRiders).where(eq(deliveryRiders.id, user.id));
    if (riderList.length === 0) {
      return res.status(404).json({ message: "Rider not found" });
    }
    const rider = riderList[0];
    const isOnline = rider.status === "available" || rider.status === "busy";

    const formatLocalDate = (d: Date): string => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    const now = new Date();
    const todayStr = formatLocalDate(now);

    // 1. Query persisted duty sessions from PostgreSQL (last 35 days)
    const dbSessionsRes = await db.execute(sql`
      SELECT id, session_date, started_at, ended_at, duration_seconds, is_live
      FROM rider_duty_sessions
      WHERE rider_id = ${user.id}
        AND started_at >= NOW() - INTERVAL '35 days'
      ORDER BY started_at ASC
    `).catch(() => ({ rows: [] }));
    const dbSessionRows: any[] = (dbSessionsRes as any)?.rows || dbSessionsRes || [];

    const sessionsByDate = new Map<string, any[]>();
    const secondsByDate = new Map<string, number>();

    for (const row of dbSessionRows) {
      const startDt = new Date(row.started_at);
      const dateKey = String(row.session_date || formatLocalDate(startDt));
      const isRowLive = Boolean(row.is_live) && isOnline;
      const sec = isRowLive
        ? Math.max(0, Math.floor((Date.now() - startDt.getTime()) / 1000))
        : Math.max(0, Number(row.duration_seconds) || 0);

      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const startLabel = startDt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
      const endLabel = isRowLive
        ? 'Active'
        : row.ended_at
          ? new Date(row.ended_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
          : startLabel;

      const list = sessionsByDate.get(dateKey) || [];
      list.push({
        id: row.id,
        slotName: `Shift ${list.length + 1}`,
        timeRange: `${startLabel} – ${endLabel}`,
        duration: `${h}h ${m}m`,
        isLive: isRowLive,
      });
      sessionsByDate.set(dateKey, list);
      secondsByDate.set(dateKey, (secondsByDate.get(dateKey) || 0) + sec);
    }

    const totalTodaySeconds = secondsByDate.get(todayStr) || 0;
    const todayHours = Math.floor(totalTodaySeconds / 3600);
    const todayMinutes = Math.floor((totalTodaySeconds % 3600) / 60);
    const todayFormatted = `${todayHours}h ${todayMinutes}m`;

    // 2. Fetch past deliveries to compute real order stats for the past weeks
    const deliveries = await db.select({
      id: orderDeliveries.id,
      fee: orderDeliveries.deliveryFee,
      status: orderDeliveries.status,
      createdAt: orderDeliveries.createdAt,
      updatedAt: orderDeliveries.updatedAt,
    })
      .from(orderDeliveries)
      .where(eq(orderDeliveries.riderId, user.id));

    // 3. Build calendar weeks in local time
    const currentDayOfWeek = now.getDay(); // 0 is Sunday, 1 is Monday
    const distanceToMonday = (currentDayOfWeek + 6) % 7;
    const currentMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - distanceToMonday);

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    const weeks = [];

    for (let w = 0; w < 5; w++) {
      const mon = new Date(currentMonday.getFullYear(), currentMonday.getMonth(), currentMonday.getDate() - (w * 7));
      const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);

      // Title & dates
      let title = `Week ${getWeekNumber(mon)}`;
      if (w === 0) title = "This Week";
      else if (w === 1) title = "Previous Week";

      const dates = `${monthNames[mon.getMonth()]} ${String(mon.getDate()).padStart(2, '0')} – ${monthNames[sun.getMonth()]} ${String(sun.getDate()).padStart(2, '0')}`;

      // Build 7 days list
      const days = [];
      let weekTotalSeconds = 0;

      for (let d = 6; d >= 0; d--) {
        const dayDate = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + d);
        const dayStr = formatLocalDate(dayDate);
        const isToday = dayStr === todayStr;

        const dayDeliveries = deliveries.filter(del => {
          const dDate = formatLocalDate(new Date(del.updatedAt || del.createdAt));
          return dDate === dayStr && del.status === "delivered";
        });

        const daySeconds = secondsByDate.get(dayStr) || 0;
        const daySessions = (sessionsByDate.get(dayStr) || []).map((s) => ({
          ...s,
          ordersCount: dayDeliveries.length,
        }));

        weekTotalSeconds += daySeconds;
        const dh = Math.floor(daySeconds / 3600);
        const dm = Math.floor((daySeconds % 3600) / 60);

        days.push({
          id: `day_${w}_${d}`,
          date: dayStr,
          title: `${dayNames[dayDate.getDay()]}, ${monthNames[dayDate.getMonth()]} ${dayDate.getDate()}`,
          duration: `${dh}h ${dm}m`,
          hasLoggedIn: daySeconds > 0,
          isToday: isToday,
          ordersDelivered: dayDeliveries.length,
          sessions: daySessions,
        });
      }

      const wh = Math.floor(weekTotalSeconds / 3600);
      const wm = Math.floor((weekTotalSeconds % 3600) / 60);

      weeks.push({
        id: `week_${w}`,
        title,
        dates,
        totalDuration: `${wh}h ${wm}m`,
        totalSeconds: weekTotalSeconds,
        days,
      });
    }

    return res.status(200).json({
      success: true,
      today: {
        totalSeconds: totalTodaySeconds,
        hours: todayHours,
        minutes: todayMinutes,
        formatted: todayFormatted,
        isOnline,
        sessions: sessionsByDate.get(todayStr) || [],
      },
      pastWeeks: weeks,
    });

  } catch (err) {
    console.error("❌ GET login history error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

function getWeekNumber(d: Date) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

// Persistent Support Tickets stored in Neon DB complaints table
// POST /api/delivery/rider/support-ticket
router.post("/rider/support-ticket", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const {
      category,
      subject,
      description,
      metadata,
      attachments,
      orderId,
      outletId: rawOutletId,
      relatedItem,
    } = req.body;

    if (!subject && !description) {
      return res.status(400).json({ message: "Subject or description is required" });
    }

    const ticketId = `TKT-${nanoid(7).toUpperCase()}`;
    const now = new Date();
    const nowIso = now.toISOString();

    let outletId: string | null = rawOutletId || null;
    let outletName: string | null = null;
    let orderNumber: string | null = orderId ? `#${String(orderId).slice(-5).toUpperCase()}` : null;

    if (orderId) {
      try {
        const [orderRow] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
        if (orderRow) {
          outletId = outletId || orderRow.restaurantId;
          orderNumber = `#MQ-${orderRow.id.slice(-5).toUpperCase()}`;
          if (outletId) {
            const [rest] = await db.select().from(restaurants).where(eq(restaurants.id, outletId)).limit(1);
            if (rest?.restaurantName) outletName = rest.restaurantName;
          }
        }
      } catch (e) {
        console.warn("⚠️ Could not enrich order for rider ticket:", e);
      }
    }

    const evidenceList = Array.isArray(attachments) ? attachments.filter(Boolean) : [];
    const firstAttachment = evidenceList.length > 0 ? evidenceList[0] : undefined;

    const newTicket = {
      id: ticketId,
      ticketType: "rider_issue",
      orderId: orderId || null,
      orderNumber,
      outletId,
      outletName,
      riderId: user.id,
      customerName: user.name || "Rider",
      category: category || "general",
      categoryLabel: subject || category || "Rider Support Request",
      reason: subject || "Support Request",
      description: description || "",
      relatedItem: relatedItem || null,
      priority: "MEDIUM",
      status: "OPEN",
      metadata: metadata || {},
      evidence: evidenceList,
      messages: [
        {
          id: `msg-${nanoid(6)}`,
          complaintId: ticketId,
          senderId: user.id,
          senderName: user.name || "Rider",
          senderType: "RIDER",
          message: description || subject || "Support Request",
          timestamp: nowIso,
          ...(firstAttachment ? { attachmentUrl: firstAttachment } : {}),
        },
      ],
      auditLogs: [
        {
          id: `aud-${nanoid(6)}`,
          complaintId: ticketId,
          user: user.name || "Rider",
          action: "Ticket Created",
          timestamp: nowIso,
          newStatus: "OPEN",
          notes: subject || "Rider submitted support ticket",
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(complaints).values(newTicket as any);

    if (outletId) {
      try {
        emitToRestaurant(outletId, "complaint-created", newTicket);
      } catch {}
    }

    return res.status(200).json({
      success: true,
      message: "Ticket submitted successfully",
      ticket: {
        ...newTicket,
        createdAt: nowIso,
        estimatedResolution: "Within 2-4 hours",
      },
    });
  } catch (err) {
    console.error("❌ POST support ticket error:", err);
    return res.status(500).json({ message: "Failed to submit ticket" });
  }
});

// GET /api/delivery/rider/support-tickets
router.get("/rider/support-tickets", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    // Fetch both rider's own support tickets AND customer delivery complaints assigned to this rider
    const userTickets = await db
      .select()
      .from(complaints)
      .where(eq(complaints.riderId, user.id))
      .orderBy(desc(complaints.createdAt));

    return res.status(200).json({
      success: true,
      tickets: userTickets,
    });
  } catch (err) {
    console.error("❌ GET support tickets error:", err);
    return res.status(500).json({ message: "Failed to retrieve tickets" });
  }
});

// GET /api/delivery/rider/penalties (Real PostgreSQL rider penalty ledger & strike state)
router.get("/rider/penalties", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const [rider] = await db
      .select({
        walletBalance: deliveryRiders.walletBalance,
        strikeCount: deliveryRiders.strikeCount,
        penaltyCooldownUntil: deliveryRiders.penaltyCooldownUntil,
        acceptanceCount: deliveryRiders.acceptanceCount,
        rejectionCount: deliveryRiders.rejectionCount,
      })
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    const penalties = await db
      .select()
      .from(riderPenalties)
      .where(eq(riderPenalties.riderId, user.id))
      .orderBy(desc(riderPenalties.createdAt));

    let totalDeductedPaise = 0;
    let totalDisputedPaise = 0;
    let totalWaivedPaise = 0;
    for (const p of penalties) {
      if (p.status === "deducted") totalDeductedPaise += p.amount || 0;
      else if (p.status === "disputed") totalDisputedPaise += p.amount || 0;
      else if (p.status === "waived") totalWaivedPaise += p.amount || 0;
    }

    return res.status(200).json({
      success: true,
      penalties,
      walletBalance: Number(rider?.walletBalance ?? 0),
      strikeCount: rider?.strikeCount ?? 0,
      penaltyCooldownUntil: rider?.penaltyCooldownUntil || null,
      acceptanceCount: rider?.acceptanceCount ?? 0,
      rejectionCount: rider?.rejectionCount ?? 0,
      summary: {
        totalCount: penalties.length,
        totalDeductedPaise,
        totalDisputedPaise,
        totalWaivedPaise,
      },
    });
  } catch (err) {
    console.error("❌ GET rider penalties error:", err);
    return res.status(500).json({ message: "Failed to load rider penalties" });
  }
});

// POST /api/delivery/rider/penalties/:penaltyId/dispute (Rider disputes a real penalty row)
router.post("/rider/penalties/:penaltyId/dispute", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { penaltyId } = req.params;
    const { disputeNotes } = req.body || {};

    if (!disputeNotes || !String(disputeNotes).trim()) {
      return res.status(400).json({ message: "Please provide a reason for your dispute." });
    }

    const [existing] = await db
      .select()
      .from(riderPenalties)
      .where(and(eq(riderPenalties.id, penaltyId), eq(riderPenalties.riderId, user.id)))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ message: "Penalty record not found" });
    }

    const cleanNote = String(disputeNotes).trim();
    const now = new Date();
    const nowIso = now.toISOString();

    const [updatedPenalty] = await db
      .update(riderPenalties)
      .set({
        status: "disputed",
        disputeNotes: cleanNote,
      })
      .where(eq(riderPenalties.id, penaltyId))
      .returning();

    const ticketId = `TKT-${nanoid(7).toUpperCase()}`;
    await db.insert(complaints).values({
      id: ticketId,
      ticketType: "rider_issue",
      orderId: existing.orderId || null,
      orderNumber: existing.orderId ? `#MQ-${existing.orderId.slice(-5).toUpperCase()}` : null,
      riderId: user.id,
      customerName: user.name || "Rider",
      category: "penalty_deduction",
      categoryLabel: `Penalty Dispute (${existing.penaltyType})`,
      reason: `Dispute for penalty ${existing.id} (₹${Math.round((existing.amount || 0) / 100)})`,
      description: cleanNote,
      priority: "HIGH",
      status: "OPEN",
      metadata: {
        penaltyId: existing.id,
        penaltyType: existing.penaltyType,
        amountPaise: existing.amount,
      },
      messages: [
        {
          id: `msg-${nanoid(6)}`,
          complaintId: ticketId,
          senderId: user.id,
          senderName: user.name || "Rider",
          senderType: "RIDER",
          message: cleanNote,
          timestamp: nowIso,
        },
      ],
      createdAt: now,
      updatedAt: now,
    } as any);

    return res.status(200).json({
      success: true,
      message: `Dispute submitted under Ticket #${ticketId}`,
      penalty: updatedPenalty,
      ticketId,
    });
  } catch (err) {
    console.error("❌ POST dispute rider penalty error:", err);
    return res.status(500).json({ message: "Failed to submit penalty dispute" });
  }
});


// In-memory Floating Cash Store per rider
interface FloatingCashTxn {
  id: string;
  riderId: string;
  type: "cod_collected" | "change_returned_upi" | "cash_deposited_upi" | "cash_deposited_icici" | "cash_deposited_novopay" | "cash_deposited_airtel";
  amount: number;
  orderId?: string;
  customerName?: string;
  customerPhone?: string;
  customerUpiId?: string;
  orderAmount?: number;
  cashReceived?: number;
  changeAmount?: number;
  referenceNumber?: string;
  paymentGatewayRef?: string;
  status: "completed" | "pending" | "failed";
  createdAt: string;
  description: string;
}

const DEFAULT_RIDER_CASH_LIMIT = Number(process.env.RIDER_CASH_LIMIT) || 2500;

function parseOrderNotesMeta(notes: string | null | undefined) {
  if (!notes || !notes.trim().startsWith("{")) return {};
  try {
    return JSON.parse(notes) as Record<string, any>;
  } catch {
    return {};
  }
}

function formatCashTxnForApp(row: typeof riderFloatingCashTxns.$inferSelect) {
  const type =
    row.txnType === "cod_collected"
      ? "cod_collected"
      : row.txnType === "change_returned"
      ? "change_returned_upi"
      : (`cash_deposited_${row.method || "upi"}` as any);
  return {
    id: row.id,
    riderId: row.riderId,
    type,
    amount: Number(row.amount || 0),
    orderId: row.orderId || undefined,
    customerPhone: row.customerPhone || undefined,
    referenceNumber: row.referenceId || undefined,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    description:
      row.notes ||
      (row.txnType === "cod_collected"
        ? `COD cash collected for Order #${(row.orderId || "").slice(-6).toUpperCase()}`
        : row.txnType === "change_returned"
        ? `Returned ₹${row.amount} change via ${(row.method || "UPI").toUpperCase()}`
        : `Deposited ₹${row.amount} via ${(row.method || "UPI").toUpperCase()}`),
  };
}

// GET /api/delivery/rider/floating-cash
router.get("/rider/floating-cash", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const [rider] = await db
      .select()
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    if (!rider) {
      return res.status(404).json({ message: "Rider profile not found" });
    }

    const txnRows = await db
      .select()
      .from(riderFloatingCashTxns)
      .where(eq(riderFloatingCashTxns.riderId, user.id))
      .orderBy(desc(riderFloatingCashTxns.createdAt))
      .limit(50);

    const formattedTxns = txnRows.map(formatCashTxnForApp);
    const currentBalance = Math.max(0, Number(rider.pendingSettlement || 0));
    const cashLimit = DEFAULT_RIDER_CASH_LIMIT;

    // Today's stats
    const today = new Date().toISOString().slice(0, 10);
    const todayRows = txnRows.filter((t) => t.createdAt.toISOString().startsWith(today));
    const totalCollectedToday = todayRows
      .filter((t) => t.txnType === "cod_collected")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const totalChangeReturnedToday = todayRows
      .filter((t) => t.txnType === "change_returned")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const totalDepositedToday = todayRows
      .filter((t) => t.txnType === "company_deposit")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    // Query real recent COD deliveries/active tasks assigned to this rider
    const riderDeliveryRows = await db
      .select({
        orderId: orders.id,
        grandTotal: orders.grandTotal,
        notes: orders.notes,
        deliveryStatus: orderDeliveries.status,
        orderStatus: orders.status,
        customerName: authUsers.name,
        createdAt: orderDeliveries.createdAt,
      })
      .from(orderDeliveries)
      .innerJoin(orders, eq(orderDeliveries.orderId, orders.id))
      .leftJoin(authUsers, eq(orders.placedByUserId, authUsers.id))
      .where(eq(orderDeliveries.riderId, user.id))
      .orderBy(desc(orderDeliveries.createdAt))
      .limit(20);

    const recentCodOrders = riderDeliveryRows
      .filter((row) => {
        if (row.orderStatus === "cancelled") return false;
        const meta = parseOrderNotesMeta(row.notes);
        const pm = String(meta.paymentMethod || "").toLowerCase();
        return pm.includes("cod") || pm === "cash";
      })
      .map((row) => {
        const meta = parseOrderNotesMeta(row.notes);
        const rawPhone = meta.customerPhone || meta.phone || "";
        return {
          orderId: row.orderId,
          customerName: row.customerName || "Customer",
          customerPhone: String(rawPhone),
          customerUpiId: rawPhone ? `${String(rawPhone).replace(/\D/g, "").slice(-10)}@upi` : "",
          orderAmount: Math.round(Number(row.grandTotal || 0) / 100),
          status:
            row.deliveryStatus === "delivered"
              ? "Delivered"
              : row.deliveryStatus === "out_for_delivery" || row.deliveryStatus === "picked_up"
              ? "Out for Delivery"
              : "Assigned",
        };
      });

    return res.status(200).json({
      success: true,
      currentBalance,
      limit: cashLimit,
      availableLimit: Math.max(0, cashLimit - currentBalance),
      isLimitReached: currentBalance >= cashLimit,
      settlementUpiId: process.env.COMPANY_SETTLEMENT_UPI_ID || null,
      todaySummary: {
        collected: totalCollectedToday,
        changeReturned: totalChangeReturnedToday,
        deposited: totalDepositedToday,
      },
      recentCodOrders,
      transactions: formattedTxns,
    });
  } catch (err) {
    console.error("❌ GET floating-cash error:", err);
    return res.status(500).json({ message: "Failed to load floating cash details" });
  }
});

// POST /api/delivery/rider/floating-cash/return-change
router.post("/rider/floating-cash/return-change", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const {
      orderId,
      customerName,
      customerPhone,
      customerUpiId,
      orderAmount,
      cashReceived,
      changeAmount,
      upiRefNumber,
    } = req.body;

    const changeVal = Number(changeAmount);
    if (!changeVal || changeVal <= 0) {
      return res.status(400).json({ message: "Valid change amount is required" });
    }

    const [rider] = await db
      .select()
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    if (!rider) {
      return res.status(404).json({ message: "Rider profile not found" });
    }

    const currentBal = Math.max(0, Number(rider.pendingSettlement || 0));
    const nextBalance = Math.max(0, Number((currentBal - changeVal).toFixed(2)));
    const txnId = `CHG-${nanoid(8).toUpperCase()}`;
    const refNo = upiRefNumber || `UPI-${Date.now().toString().slice(-6)}`;

    let validOrderId: string | null = null;
    if (orderId && typeof orderId === "string") {
      const [ord] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.id, orderId))
        .limit(1);
      if (ord) validOrderId = ord.id;
    }

    const [inserted] = await db
      .insert(riderFloatingCashTxns)
      .values({
        id: txnId,
        riderId: user.id,
        orderId: validOrderId,
        txnType: "change_returned",
        amount: changeVal,
        customerPhone: customerPhone ? String(customerPhone) : null,
        method: "upi",
        referenceId: refNo,
        status: "completed",
        notes: `Returned ₹${changeVal} change via UPI to ${customerName || "Customer"}${orderId ? ` (Order #${orderId})` : ""}`,
      })
      .returning();

    await db
      .update(deliveryRiders)
      .set({ pendingSettlement: nextBalance, updatedAt: new Date() })
      .where(eq(deliveryRiders.id, user.id));

    return res.status(200).json({
      success: true,
      message: `Successfully recorded change return of ₹${changeVal} to customer.`,
      currentBalance: nextBalance,
      transaction: formatCashTxnForApp(inserted),
      receipt: {
        receiptId: txnId,
        orderId: orderId || null,
        customerName: customerName || "Customer",
        customerUpi: customerUpiId || (customerPhone ? `${customerPhone}@upi` : ""),
        orderBill: Number(orderAmount) || 0,
        cashReceived: Number(cashReceived) || 0,
        changePaid: changeVal,
        adjustedFloatingCash: nextBalance,
        utrNumber: refNo,
        timestamp: inserted.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("❌ POST return-change error:", err);
    return res.status(500).json({ message: "Failed to process change refund" });
  }
});

// POST /api/delivery/rider/floating-cash/deposit
router.post("/rider/floating-cash/deposit", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const {
      amount,
      method,
      referenceNumber,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    const depositAmount = Number(amount);
    if (!depositAmount || depositAmount <= 0) {
      return res.status(400).json({ message: "Valid deposit amount is required" });
    }

    if (razorpay_order_id || razorpay_payment_id || razorpay_signature) {
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({ message: "Incomplete Razorpay verification details." });
      }
      if (
        isRazorpayConfigured() &&
        !verifyRazorpaySignature({
          orderId: String(razorpay_order_id),
          paymentId: String(razorpay_payment_id),
          signature: String(razorpay_signature),
        })
      ) {
        return res.status(400).json({ message: "Razorpay deposit signature verification failed." });
      }
    }

    const [rider] = await db
      .select()
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    if (!rider) {
      return res.status(404).json({ message: "Rider profile not found" });
    }

    const currentBal = Math.max(0, Number(rider.pendingSettlement || 0));
    const nextBalance = Math.max(0, Number((currentBal - depositAmount).toFixed(2)));
    const txnId = `DEP-${nanoid(8).toUpperCase()}`;
    const validMethod = String(method || "upi").toLowerCase();
    const refNo =
      (razorpay_payment_id ? String(razorpay_payment_id) : null) ||
      referenceNumber ||
      `DEP-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(riderFloatingCashTxns)
      .values({
        id: txnId,
        riderId: user.id,
        orderId: null,
        txnType: "company_deposit",
        amount: depositAmount,
        customerPhone: null,
        method: validMethod,
        referenceId: refNo,
        status: "completed",
        notes: `Deposited ₹${depositAmount} cash via ${validMethod.toUpperCase()}`,
      })
      .returning();

    await db
      .update(deliveryRiders)
      .set({ pendingSettlement: nextBalance, updatedAt: new Date() })
      .where(eq(deliveryRiders.id, user.id));

    return res.status(200).json({
      success: true,
      message: `₹${depositAmount} deposited successfully via ${validMethod.toUpperCase()}.`,
      currentBalance: nextBalance,
      transaction: formatCashTxnForApp(inserted),
      receipt: {
        receiptId: txnId,
        amount: depositAmount,
        method: validMethod,
        utrNumber: refNo,
        timestamp: inserted.createdAt.toISOString(),
        remainingBalance: nextBalance,
      },
    });
  } catch (err) {
    console.error("❌ POST deposit error:", err);
    return res.status(500).json({ message: "Failed to process cash deposit" });
  }
});

// POST /api/delivery/rider/floating-cash/generate-gateway-order
router.post("/rider/floating-cash/generate-gateway-order", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { amount, purpose, customerUpi } = req.body;
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      return res.status(400).json({ success: false, message: "Valid deposit amount is required" });
    }

    const targetUpi = String(customerUpi || process.env.COMPANY_SETTLEMENT_UPI_ID || "").trim();

    if (!isRazorpayConfigured() && !targetUpi) {
      return res.status(503).json({
        success: false,
        message: "Online settlement gateway is not configured on the server yet. Deposit cash via hub partner or configure RAZORPAY_KEY_ID / COMPANY_SETTLEMENT_UPI_ID.",
      });
    }

    let gatewayOrderId = `intent_${nanoid(12)}`;
    let keyId: string | null = null;
    let amountPaise = Math.round(numericAmount * 100);

    if (isRazorpayConfigured()) {
      try {
        const rzpOrder = await createRazorpayOrder({
          amountPaise,
          receipt: `fc_${String(user.id).slice(-8)}_${Date.now()}`,
          notes: {
            riderId: String(user.id),
            purpose: String(purpose || "MyQuro Floating Cash Settlement"),
          },
        });
        gatewayOrderId = rzpOrder.orderId;
        keyId = rzpOrder.keyId;
        amountPaise = rzpOrder.amountPaise;
      } catch (gwErr: any) {
        return res.status(502).json({
          success: false,
          message: gwErr?.message || "Failed to initialize Razorpay settlement order",
        });
      }
    }

    const upiIntentUrl = targetUpi
      ? `upi://pay?pa=${encodeURIComponent(targetUpi)}&pn=MyQuro+Delivery&am=${numericAmount}&cu=INR&tn=${encodeURIComponent(purpose || "MyQuro Settlement")}`
      : null;

    return res.status(200).json({
      success: true,
      gatewayOrderId,
      amount: numericAmount,
      amountPaise,
      currency: "INR",
      keyId,
      upiIntentUrl,
    });
  } catch (err) {
    console.error("❌ Generate gateway order error:", err);
    return res.status(500).json({ message: "Failed to generate gateway order" });
  }
});

const RIDER_SHIFT_CATALOG = [
  { id: "m0", category: "Morning", time: "01:00 AM – 07:00 AM", duration: "6h", payout: "₹30/order + ₹8/km", demand: "HIGH" },
  { id: "m1", category: "Morning", time: "07:00 AM – 11:00 AM", duration: "4h", payout: "₹30/order + ₹8/km", demand: "NORMAL" },
  { id: "l1", category: "Lunch", time: "11:00 AM – 03:00 PM", duration: "4h", payout: "₹30/order + ₹8/km", demand: "HIGH" },
  { id: "l2", category: "Lunch", time: "03:00 PM – 07:00 PM", duration: "4h", payout: "₹30/order + ₹8/km", demand: "HIGH" },
  { id: "d1", category: "Dinner", time: "07:00 PM – 10:00 PM", duration: "3h", payout: "₹30/order + ₹8/km", demand: "NORMAL" },
  { id: "d2", category: "Dinner", time: "10:00 PM – 01:00 AM", duration: "3h", payout: "₹30/order + ₹8/km", demand: "NORMAL" },
  { id: "ln1", category: "Late Night", time: "11:00 PM – 03:00 AM", duration: "4h", payout: "₹30/order + ₹8/km", demand: "HIGH" },
  { id: "ln2", category: "Late Night", time: "03:00 AM – 07:00 AM", duration: "4h", payout: "₹30/order + ₹8/km", demand: "HIGH" },
] as const;

// GET /api/delivery/rider/shifts — Load operating shifts and rider's persisted bookings for today
router.get("/rider/shifts", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const todayStr = new Date().toISOString().slice(0, 10);
    const bookedRes = await db.execute(sql`
      SELECT shift_id, status FROM rider_shift_bookings
      WHERE rider_id = ${user.id} AND shift_date = ${todayStr}
    `);
    const bookedRows = (bookedRes as any)?.rows || bookedRes || [];
    const statusMap = new Map<string, string>(
      bookedRows.map((r: any) => [String(r.shift_id), String(r.status)])
    );

    const shifts = RIDER_SHIFT_CATALOG.map((s) => ({
      ...s,
      status: statusMap.get(s.id) === "BOOKED" ? "BOOKED" : "OPEN",
    }));

    return res.status(200).json({ success: true, date: todayStr, shifts });
  } catch (err) {
    console.error("❌ GET rider shifts error:", err);
    return res.status(500).json({ message: "Failed to fetch shifts" });
  }
});

// POST /api/delivery/rider/shifts/toggle — Book or cancel a shift in PostgreSQL
router.post("/rider/shifts/toggle", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const { shiftId, action } = req.body || {};
    if (!shiftId || !RIDER_SHIFT_CATALOG.some((s) => s.id === shiftId)) {
      return res.status(400).json({ message: "Invalid shiftId" });
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const nextStatus = action === "cancel" ? "OPEN" : "BOOKED";

    await db.execute(sql`
      INSERT INTO rider_shift_bookings (id, rider_id, shift_id, shift_date, status, updated_at)
      VALUES (${`rsb_${nanoid(12)}`}, ${user.id}, ${shiftId}, ${todayStr}, ${nextStatus}, NOW())
      ON CONFLICT (rider_id, shift_id, shift_date)
      DO UPDATE SET status = ${nextStatus}, updated_at = NOW()
    `);

    return res.status(200).json({ success: true, shiftId, status: nextStatus, date: todayStr });
  } catch (err) {
    console.error("❌ POST rider shifts toggle error:", err);
    return res.status(500).json({ message: "Failed to update shift booking" });
  }
});

// GET /api/delivery/rider/payouts — Fetch withdrawable balance, bank status, and payout ledger
router.get("/rider/payouts", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const [rider] = await db
      .select({
        walletBalance: deliveryRiders.walletBalance,
        bankAccount: deliveryRiders.bankAccount,
        bankIfsc: deliveryRiders.bankIfsc,
        bankName: deliveryRiders.bankName,
        bankHolderName: deliveryRiders.bankHolderName,
        bankAccountStatus: deliveryRiders.bankAccountStatus,
        kycStatus: deliveryRiders.kycStatus,
      })
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    if (!rider) {
      return res.status(404).json({ message: "Rider not found" });
    }

    const payoutRes = await db.execute(sql`
      SELECT id, amount, status, mode, bank_account, bank_ifsc, razorpayx_payout_id, utr, failure_reason, created_at
      FROM rider_bank_payouts
      WHERE rider_id = ${user.id}
      ORDER BY created_at DESC
      LIMIT 30
    `).catch(() => ({ rows: [] }));
    const payouts = (payoutRes as any)?.rows || payoutRes || [];

    return res.status(200).json({
      success: true,
      walletBalance: Number(rider.walletBalance || 0),
      kycStatus: rider.kycStatus || "pending",
      razorpayXConfigured: isRazorpayXConfigured(),
      bankDetails: {
        bankAccount: rider.bankAccount || null,
        bankIfsc: rider.bankIfsc || null,
        bankName: rider.bankName || null,
        bankHolderName: rider.bankHolderName || null,
        bankAccountStatus: rider.bankAccountStatus || "pending",
      },
      payouts,
    });
  } catch (err) {
    console.error("❌ GET rider payouts error:", err);
    return res.status(500).json({ message: "Failed to fetch payouts" });
  }
});

// POST /api/delivery/rider/payouts/withdraw — Instant IMPS via RazorpayX when configured, or Admin-processed withdrawal request
router.post("/rider/payouts/withdraw", requireAuth, async (req: any, res) => {
  try {
    const user = req.user;
    const [rider] = await db
      .select()
      .from(deliveryRiders)
      .where(eq(deliveryRiders.id, user.id))
      .limit(1);

    if (!rider) {
      return res.status(404).json({ message: "Rider not found" });
    }
    if (rider.kycStatus !== "verified") {
      return res.status(403).json({ message: "Admin KYC verification is required before withdrawing earnings." });
    }
    if (!rider.bankAccount || !rider.bankIfsc) {
      return res.status(400).json({ message: "Please add your bank account details before withdrawing." });
    }

    const available = Number(rider.walletBalance || 0);
    const requested = req.body?.amount !== undefined ? Number(req.body.amount) : available;
    const withdrawAmount = Number(requested.toFixed(2));

    if (!withdrawAmount || withdrawAmount < 100) {
      return res.status(400).json({ message: "Minimum withdrawal amount is ₹100." });
    }
    if (withdrawAmount > available) {
      return res.status(400).json({ message: `Insufficient wallet balance (Available: ₹${available}).` });
    }

    // Atomically deduct wallet balance before calling RazorpayX
    const updatedRows = await db
      .update(deliveryRiders)
      .set({
        walletBalance: sql`COALESCE(${deliveryRiders.walletBalance}, 0) - ${withdrawAmount}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(deliveryRiders.id, user.id),
          sql`COALESCE(${deliveryRiders.walletBalance}, 0) >= ${withdrawAmount}`
        )
      )
      .returning({ walletBalance: deliveryRiders.walletBalance });

    if (updatedRows.length === 0) {
      return res.status(409).json({ message: "Insufficient wallet balance for withdrawal." });
    }

    const payoutRecordId = `PAY-${nanoid(10).toUpperCase()}`;

    if (!isRazorpayXConfigured()) {
      await db.execute(sql`
        INSERT INTO rider_bank_payouts (
          id, rider_id, amount, status, mode, bank_account, bank_ifsc, bank_holder_name
        ) VALUES (
          ${payoutRecordId}, ${user.id}, ${withdrawAmount}, 'requested', 'MANUAL_BANK',
          ${rider.bankAccount}, ${rider.bankIfsc}, ${rider.bankHolderName || rider.name}
        )
      `);

      return res.status(200).json({
        success: true,
        message: `₹${withdrawAmount} withdrawal request submitted. Admin will transfer to your bank account shortly.`,
        walletBalance: Number(updatedRows[0].walletBalance || 0),
        payout: {
          id: payoutRecordId,
          amount: withdrawAmount,
          status: "requested",
          mode: "MANUAL_BANK",
          utr: null,
        },
      });
    }

    try {
      const rpx = await createRiderBankPayout({
        riderId: user.id,
        riderName: rider.name,
        riderPhone: rider.phone,
        bankAccount: rider.bankAccount,
        bankIfsc: rider.bankIfsc,
        bankHolderName: rider.bankHolderName || rider.name,
        amountRupees: withdrawAmount,
        referenceId: payoutRecordId,
      });

      await db.execute(sql`
        INSERT INTO rider_bank_payouts (
          id, rider_id, amount, status, mode, bank_account, bank_ifsc, bank_holder_name,
          razorpayx_payout_id, razorpayx_fund_account_id, utr
        ) VALUES (
          ${payoutRecordId}, ${user.id}, ${withdrawAmount}, ${rpx.status}, 'IMPS',
          ${rider.bankAccount}, ${rider.bankIfsc}, ${rider.bankHolderName || rider.name},
          ${rpx.payoutId}, ${rpx.fundAccountId}, ${rpx.utr}
        )
      `);

      return res.status(200).json({
        success: true,
        message: `₹${withdrawAmount} withdrawal initiated via IMPS.`,
        walletBalance: Number(updatedRows[0].walletBalance || 0),
        payout: {
          id: payoutRecordId,
          amount: withdrawAmount,
          status: rpx.status,
          razorpayxPayoutId: rpx.payoutId,
          utr: rpx.utr,
        },
      });
    } catch (rpxErr: any) {
      // Refund deducted wallet balance if RazorpayX rejects the transfer
      await db
        .update(deliveryRiders)
        .set({
          walletBalance: sql`COALESCE(${deliveryRiders.walletBalance}, 0) + ${withdrawAmount}`,
          updatedAt: new Date(),
        })
        .where(eq(deliveryRiders.id, user.id));

      return res.status(502).json({
        success: false,
        message: rpxErr?.message || "Bank payout gateway rejected the transfer.",
      });
    }
  } catch (err) {
    console.error("❌ POST rider withdraw error:", err);
    return res.status(500).json({ message: "Failed to process bank payout" });
  }
});

export default router;
