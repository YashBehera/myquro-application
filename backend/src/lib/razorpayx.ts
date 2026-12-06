/**
 * RazorpayX Payouts API helper for automated IMPS/NEFT bank transfers to riders.
 */

function getRazorpayXConfig() {
  const keyId = process.env.RAZORPAYX_KEY_ID || process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAYX_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || "";
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER || "";
  return { keyId: keyId.trim(), keySecret: keySecret.trim(), accountNumber: accountNumber.trim() };
}

export function isRazorpayXConfigured(): boolean {
  const { keyId, keySecret, accountNumber } = getRazorpayXConfig();
  return Boolean(keyId && keySecret && accountNumber);
}

async function rpxRequest<T>(path: string, body: Record<string, any>, idempotencyKey?: string): Promise<T> {
  const { keyId, keySecret } = getRazorpayXConfig();
  const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: authHeader,
  };
  if (idempotencyKey) {
    headers["X-Payout-Idempotency"] = idempotencyKey;
  }

  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.description || data?.message || `RazorpayX error (${res.status})`);
  }
  return data as T;
}

export async function createRiderBankPayout(params: {
  riderId: string;
  riderName: string;
  riderPhone: string;
  bankAccount: string;
  bankIfsc: string;
  bankHolderName: string;
  amountRupees: number;
  referenceId: string;
}): Promise<{
  payoutId: string;
  fundAccountId: string;
  status: string;
  utr: string | null;
}> {
  const { accountNumber } = getRazorpayXConfig();
  const amountPaise = Math.round(params.amountRupees * 100);

  const contact = await rpxRequest<{ id: string }>("/contacts", {
    name: params.bankHolderName || params.riderName || "Delivery Partner",
    contact: params.riderPhone || undefined,
    type: "vendor",
    reference_id: params.riderId,
  });

  const fundAccount = await rpxRequest<{ id: string }>("/fund_accounts", {
    contact_id: contact.id,
    account_type: "bank_account",
    bank_account: {
      name: params.bankHolderName || params.riderName || "Delivery Partner",
      ifsc: params.bankIfsc.toUpperCase().trim(),
      account_number: params.bankAccount.trim(),
    },
  });

  const payout = await rpxRequest<{ id: string; status: string; utr?: string | null }>(
    "/payouts",
    {
      account_number: accountNumber,
      fund_account_id: fundAccount.id,
      amount: amountPaise,
      currency: "INR",
      mode: "IMPS",
      purpose: "payout",
      queue_if_low_balance: true,
      reference_id: params.referenceId,
      narration: "MyQuro Rider Payout",
    },
    params.referenceId
  );

  return {
    payoutId: payout.id,
    fundAccountId: fundAccount.id,
    status: payout.status || "processing",
    utr: payout.utr || null,
  };
}
