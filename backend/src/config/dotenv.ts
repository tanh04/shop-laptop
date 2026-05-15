import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'backend', '.env') });

export const env = {
  port: Number(process.env.PORT ?? 5000),
  dbHost: process.env.DB_HOST ?? '127.0.0.1',
  dbPort: Number(process.env.DB_PORT ?? 3306),
  dbUser: process.env.DB_USER ?? 'root',
  dbPassword: process.env.DB_PASSWORD ?? '',
  dbName: process.env.DB_NAME ?? 'laptop_shop',
  jwtSecret: process.env.JWT_SECRET ?? 'change_me',
  appBaseUrl: process.env.APP_BASE_URL ?? 'http://localhost:5000',
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  mailHost: process.env.MAIL_HOST ?? '',
  mailPort: Number(process.env.MAIL_PORT ?? 587),
  mailUser: process.env.MAIL_USERNAME ?? '',
  mailPassword: process.env.MAIL_PASSWORD ?? '',
  mailFromAddress: process.env.MAIL_FROM_ADDRESS ?? '',
  mailFromName: process.env.MAIL_FROM_NAME ?? 'Shop Laptop',
  momoPartnerCode: process.env.MOMO_PARTNER_CODE ?? '',
  momoAccessKey: process.env.MOMO_ACCESS_KEY ?? '',
  momoSecretKey: process.env.MOMO_SECRET_KEY ?? '',
  momoStoreId: process.env.MOMO_STORE_ID ?? 'laptop_shop',
  momoPartnerName: process.env.MOMO_PARTNER_NAME ?? 'Shop Laptop',
  momoRedirectUrl: process.env.MOMO_REDIRECT_URL ?? '',
  momoIpnUrl: process.env.MOMO_IPN_URL ?? ''
};
