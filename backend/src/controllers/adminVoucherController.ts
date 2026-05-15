import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../services/db';

export const getAdminVouchers = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, code, expiry_date, quantity, discount_type, discount_value, created_at FROM vouchers ORDER BY id DESC'
    );
    const formatExpiryDate = (val: unknown): string => {
    if (val == null) return '';
    if (val instanceof Date) {
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, '0');
      const d = String(val.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    const s = String(val).trim();
    if (s.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    if (s.match(/^\d{4}-\d{1,2}-\d{1,2}/)) {
      const [y, m, d] = s.split(/[-/]/).map((n) => parseInt(n, 10));
      if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return s.slice(0, 10) || '';
  };
    const data = (rows || []).map((r) => ({
      id: r.id,
      code: r.code ?? '',
      expiry_date: formatExpiryDate(r.expiry_date),
      quantity: Number(r.quantity ?? 0),
      discount_type: r.discount_type ?? 'percent',
      discount_value: Number(r.discount_value ?? 0),
      created_at: r.created_at
    }));
    return res.json({ data });
  } catch (e) {
    console.error('getAdminVouchers:', e);
    return res.status(500).json({ message: 'Không thể tải danh sách voucher.' });
  }
};

export const createAdminVoucher = async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      code?: string;
      expiry_date?: string;
      quantity?: number;
      discount_type?: string;
      discount_value?: number;
    };
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const expiry_date = body.expiry_date || null;
    const quantity = Number(body.quantity);
    const discount_type = body.discount_type === 'fixed' ? 'fixed' : 'percent';
    const discount_value = Number(body.discount_value);

    if (!code) return res.status(400).json({ message: 'Vui lòng nhập code voucher.' });
    if (!Number.isFinite(quantity) || quantity < 1) return res.status(400).json({ message: 'Số lượng phải lớn hơn 0.' });
    if (!Number.isFinite(discount_value) || discount_value < 0) return res.status(400).json({ message: 'Giá trị giảm giá không hợp lệ.' });
    if (discount_type === 'percent' && discount_value > 100) return res.status(400).json({ message: 'Phần trăm giảm không được quá 100.' });
    if (expiry_date) {
      const today = new Date().toISOString().slice(0, 10);
      if (expiry_date < today) return res.status(400).json({ message: 'Ngày hết hạn phải lớn hơn hoặc bằng ngày hiện tại.' });
    }

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM vouchers WHERE code = ? LIMIT 1',
      [code]
    );
    if (existing.length > 0) return res.status(400).json({ message: 'Code voucher đã tồn tại.' });

    await dbPool.query(
      'INSERT INTO vouchers (code, expiry_date, quantity, discount_type, discount_value) VALUES (?, ?, ?, ?, ?)',
      [code, expiry_date || null, quantity, discount_type, discount_value]
    );
    return res.status(201).json({ message: 'Thêm voucher thành công.' });
  } catch (e) {
    console.error('createAdminVoucher:', e);
    return res.status(500).json({ message: 'Thêm voucher thất bại.' });
  }
};

export const updateAdminVoucher = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID voucher không hợp lệ.' });

    const body = req.body as {
      code?: string;
      expiry_date?: string;
      quantity?: number;
      discount_type?: string;
      discount_value?: number;
    };
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const expiry_date = body.expiry_date || null;
    const quantity = Number(body.quantity);
    const discount_type = body.discount_type === 'fixed' ? 'fixed' : 'percent';
    const discount_value = Number(body.discount_value);

    if (!code) return res.status(400).json({ message: 'Vui lòng nhập code voucher.' });
    if (!Number.isFinite(quantity) || quantity < 1) return res.status(400).json({ message: 'Số lượng phải lớn hơn 0.' });
    if (!Number.isFinite(discount_value) || discount_value < 0) return res.status(400).json({ message: 'Giá trị giảm giá không hợp lệ.' });
    if (discount_type === 'percent' && discount_value > 100) return res.status(400).json({ message: 'Phần trăm giảm không được quá 100.' });
    if (expiry_date) {
      const today = new Date().toISOString().slice(0, 10);
      if (expiry_date < today) return res.status(400).json({ message: 'Ngày hết hạn phải lớn hơn hoặc bằng ngày hiện tại.' });
    }

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM vouchers WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy voucher.' });

    const [duplicate] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM vouchers WHERE code = ? AND id != ? LIMIT 1',
      [code, id]
    );
    if (duplicate.length > 0) return res.status(400).json({ message: 'Code voucher đã tồn tại.' });

    await dbPool.query(
      'UPDATE vouchers SET code = ?, expiry_date = ?, quantity = ?, discount_type = ?, discount_value = ? WHERE id = ?',
      [code, expiry_date || null, quantity, discount_type, discount_value, id]
    );
    return res.json({ message: 'Cập nhật voucher thành công.' });
  } catch (e) {
    console.error('updateAdminVoucher:', e);
    return res.status(500).json({ message: 'Cập nhật voucher thất bại.' });
  }
};

export const deleteAdminVoucher = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID voucher không hợp lệ.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM vouchers WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy voucher.' });

    await dbPool.query('DELETE FROM vouchers WHERE id = ?', [id]);
    return res.json({ message: 'Xóa voucher thành công.' });
  } catch (e) {
    console.error('deleteAdminVoucher:', e);
    return res.status(500).json({ message: 'Xóa voucher thất bại.' });
  }
};
