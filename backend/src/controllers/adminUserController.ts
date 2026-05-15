import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../services/db';

export const getAdminUsers = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT id, name, email, phone, created_at, status, role
       FROM users
       WHERE role = 'customer'
       ORDER BY id DESC`
    );
    const data = (rows || []).map((r) => ({
      id: r.id,
      name: r.name ?? '',
      email: r.email ?? '',
      phone: r.phone ?? '',
      created_at: r.created_at,
      status: Number(r.status ?? 0),
      role: r.role ?? 'customer'
    }));
    return res.json({ data });
  } catch (e) {
    console.error('getAdminUsers:', e);
    return res.status(500).json({ message: 'Không thể tải danh sách người dùng.' });
  }
};

export const lockAdminUser = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID người dùng không hợp lệ.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, role FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    if (existing[0].role === 'admin') {
      return res.status(400).json({ message: 'Không thể khóa tài khoản admin.' });
    }

    await dbPool.query('UPDATE users SET status = 0 WHERE id = ?', [id]);
    return res.json({ message: 'Đã khóa tài khoản người dùng.', data: { status: 0 } });
  } catch (e) {
    console.error('lockAdminUser:', e);
    return res.status(500).json({ message: 'Khóa tài khoản thất bại.' });
  }
};

export const unlockAdminUser = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID người dùng không hợp lệ.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy người dùng.' });

    await dbPool.query('UPDATE users SET status = 1 WHERE id = ?', [id]);
    return res.json({ message: 'Đã mở khóa tài khoản.', data: { status: 1 } });
  } catch (e) {
    console.error('unlockAdminUser:', e);
    return res.status(500).json({ message: 'Mở khóa thất bại.' });
  }
};
