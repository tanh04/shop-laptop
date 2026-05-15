import crypto from 'crypto';
import { env } from '../config/dotenv';

const MOMO_CREATE_URL = 'https://test-payment.momo.vn/v2/gateway/api/create';

type CreatePaymentParams = {
  orderCode: string;
  amount: number;
  orderInfo: string;
  userEmail?: string;
  userName?: string;
  userPhone?: string;
};

function buildSignature(params: Record<string, string>, secretKey: string): string {
  const sortedKeys = Object.keys(params).sort();
  const raw = sortedKeys.map((k) => `${k}=${params[k]}`).join('&');
  return crypto.createHmac('sha256', secretKey).update(raw).digest('hex');
}

export async function createMoMoPayment(params: CreatePaymentParams): Promise<{ payUrl: string; requestId: string }> {
  const { orderCode, amount, orderInfo, userEmail, userName, userPhone } = params;

  if (!env.momoPartnerCode || !env.momoAccessKey || !env.momoSecretKey) {
    throw new Error('Thanh toán MoMo chưa được cấu hình. Vui lòng chọn thanh toán khi nhận hàng (COD).');
  }

  const requestId = `${orderCode}_${Date.now()}`;
  const extraData = '';
  const redirectUrl = env.momoRedirectUrl || `${env.frontendUrl}/checkout/return`;
  const ipnUrl = env.momoIpnUrl || `${env.appBaseUrl}/api/orders/momo-ipn`;
  const lang = 'vi';

  const requestType = 'payWithCC';

  const signParams: Record<string, string> = {
    accessKey: env.momoAccessKey,
    amount: String(amount),
    extraData,
    ipnUrl,
    orderId: orderCode,
    orderInfo,
    partnerCode: env.momoPartnerCode,
    redirectUrl,
    requestId,
    requestType
  };

  const signature = buildSignature(signParams, env.momoSecretKey);

  const userInfo = {
    name: userName ?? 'Khách hàng',
    phoneNumber: userPhone ?? '',
    email: userEmail || 'customer@shop.local'
  };

  const body: Record<string, unknown> = {
    partnerCode: env.momoPartnerCode,
    partnerName: env.momoPartnerName,
    storeId: env.momoStoreId,
    requestId,
    amount,
    orderId: orderCode,
    orderInfo,
    redirectUrl,
    ipnUrl,
    requestType,
    extraData,
    lang,
    signature,
    userInfo
  };

  const res = await fetch(MOMO_CREATE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  const data = (await res.json()) as {
    resultCode?: number;
    message?: string;
    payUrl?: string;
    requestId?: string;
  };

  if (data.resultCode !== 0 || !data.payUrl) {
    throw new Error(data.message || 'MoMo tạo link thanh toán thất bại.');
  }

  return { payUrl: data.payUrl, requestId: data.requestId || requestId };
}

export function verifyMoMoIpnSignature(params: Record<string, unknown>, secretKey: string): boolean {
  const signature = params.signature as string;
  if (!signature) return false;

  const keys = Object.keys(params)
    .filter((k) => k !== 'signature' && params[k] !== undefined && params[k] !== null)
    .sort();
  const raw = keys.map((k) => `${k}=${params[k]}`).join('&');
  const expected = crypto.createHmac('sha256', secretKey).update(raw).digest('hex');
  return expected === signature;
}
