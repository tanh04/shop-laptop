import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../services/db';

type VoucherRow = RowDataPacket & {
  code: string;
  expiry_date: string | null;
  quantity: number;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
};

export const validateVoucher = async (req: Request, res: Response) => {
  try {
    const { code, subtotal } = req.body as { code?: string; subtotal?: number };
    const safeCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    const safeSubtotal = Number(subtotal ?? 0);

    if (!safeCode) return res.status(400).json({ message: 'Vui lòng nhập mã voucher.' });
    if (!Number.isFinite(safeSubtotal) || safeSubtotal < 0) {
      return res.status(400).json({ message: 'Tổng tiền không hợp lệ.' });
    }

    const [rows] = await dbPool.query<VoucherRow[]>(
      'SELECT code, expiry_date, quantity, discount_type, discount_value FROM vouchers WHERE code = ? LIMIT 1',
      [safeCode]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Voucher không tồn tại.' });

    const v = rows[0];
    const qty = Number(v.quantity ?? 0);
    if (qty <= 0) return res.status(400).json({ message: 'Voucher đã hết lượt sử dụng.' });

    if (v.expiry_date) {
      const exp = new Date(String(v.expiry_date).slice(0, 10) + 'T23:59:59');
      if (exp.getTime() < Date.now()) {
        return res.status(400).json({ message: 'Voucher đã hết hạn.' });
      }
    }

    const type = v.discount_type === 'fixed' ? 'fixed' : 'percent';
    const value = Number(v.discount_value ?? 0);
    const discountAmount =
      type === 'percent'
        ? Math.max(0, Math.min(safeSubtotal, (safeSubtotal * Math.min(100, Math.max(0, value))) / 100))
        : Math.max(0, Math.min(safeSubtotal, value));

    return res.json({
      data: {
        code: v.code,
        discount_type: type,
        discount_value: value,
        discount_amount: Math.round(discountAmount)
      }
    });
  } catch (e) {
    console.error('validateVoucher:', e);
    return res.status(500).json({ message: 'Không thể kiểm tra voucher.' });
  }
};

