import crypto from "node:crypto";

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
}

export function getRazorpayCredentials(): RazorpayCredentials | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

export function isRazorpayConfigured(): boolean {
  return getRazorpayCredentials() !== null;
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
}> {
  const creds = getRazorpayCredentials();
  if (!creds) {
    throw new Error("Razorpay API credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.");
  }

  const amountPaise = Math.round(Number(params.amountPaise) || 0);
  if (amountPaise < 100) {
    throw new Error("Razorpay order amount must be at least ₹1 (100 paise).");
  }

  const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");
  const resp = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: params.receipt.slice(0, 40),
      notes: params.notes || {},
    }),
  });

  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.id) {
    const desc = data?.error?.description || data?.error?.reason || `Razorpay API HTTP ${resp.status}`;
    throw new Error(desc);
  }

  return {
    keyId: creds.keyId,
    orderId: String(data.id),
    amountPaise: Number(data.amount || amountPaise),
    currency: "INR",
  };
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const creds = getRazorpayCredentials();
  if (!creds) return false;
  if (!params.orderId || !params.paymentId || !params.signature) return false;

  const expected = crypto
    .createHmac("sha256", creds.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(params.signature).trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  signature: string
): boolean {
  const secret =
    process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ||
    getRazorpayCredentials()?.keySecret ||
    "";
  if (!secret || !signature || !rawBody) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(signature).trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function refundRazorpayPayment(
  paymentId: string,
  amountPaise?: number,
  notes?: Record<string, string>
): Promise<{ refundId: string; status: string; amountPaise: number }> {
  const creds = getRazorpayCredentials();
  if (!creds) {
    throw new Error("Razorpay credentials not configured");
  }
  const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");
  const body: any = { notes: notes || {} };
  if (amountPaise && amountPaise > 0) {
    body.amount = Math.round(amountPaise);
  }
  const resp = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }
  );
  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.id) {
    const desc =
      data?.error?.description ||
      data?.error?.reason ||
      `Razorpay refund HTTP ${resp.status}`;
    throw new Error(desc);
  }
  return {
    refundId: String(data.id),
    status: String(data.status || "processed"),
    amountPaise: Number(data.amount || amountPaise || 0),
  };
}

export async function createRazorpayQrCode(params: {
  name: string;
  paymentAmountPaise: number;
  description?: string;
  notes?: Record<string, string>;
  closeByEpochSec?: number;
}): Promise<{ qrId: string; imageUrl: string; status: string }> {
  const creds = getRazorpayCredentials();
  if (!creds) {
    throw new Error("Razorpay credentials not configured");
  }
  const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");
  const resp = await fetch("https://api.razorpay.com/v1/payments/qr_codes", {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type: "upi_qr",
      name: params.name.slice(0, 80),
      usage: "single_use",
      fixed_amount: true,
      payment_amount: Math.round(params.paymentAmountPaise),
      description: (params.description || "MyQuro COD Door UPI Payment").slice(0, 255),
      close_by: params.closeByEpochSec || Math.floor(Date.now() / 1000) + 15 * 60,
      notes: params.notes || {},
    }),
  });
  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.id) {
    const desc =
      data?.error?.description ||
      data?.error?.reason ||
      `Razorpay QR HTTP ${resp.status}`;
    throw new Error(desc);
  }
  return {
    qrId: String(data.id),
    imageUrl: String(data.image_url || ""),
    status: String(data.status || "active"),
  };
}
