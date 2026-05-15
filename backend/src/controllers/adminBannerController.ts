import { Request, Response } from 'express';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import path from 'path';
import { dbPool } from '../services/db';

interface RequestWithFile extends Request {
  file?: { filename?: string; originalname?: string };
}

// Bảng banners: id, title, image_url, link_url, position, sort_order, is_active, created_at
const TITLE_COL = 'title';

/** API public cho trang chủ: chỉ banner đang bật, position home-slider */
export const getPublicBanners = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT id, \`${TITLE_COL}\` AS title, image_url, link_url, position, sort_order FROM banners WHERE is_active = 1 AND position = 'home-slider' ORDER BY sort_order ASC, id ASC`
    );
    const data = (rows || []).map((r) => ({
      id: r.id,
      title: r.title ?? '',
      image_url: r.image_url ?? '',
      link_url: r.link_url ?? '',
      position: r.position ?? 'home-slider',
      sort_order: Number(r.sort_order ?? 0)
    }));
    return res.json({ data });
  } catch (e) {
    console.error('getPublicBanners:', e);
    return res.status(500).json({ message: 'Không thể tải banner.' });
  }
};

export const getAdminBannersList = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT id, \`${TITLE_COL}\` AS title, image_url, link_url, position, sort_order, is_active, created_at FROM banners ORDER BY sort_order ASC, id ASC`
    );
    const data = (rows || []).map((r) => ({
      id: r.id,
      title: r.title ?? '',
      image_url: r.image_url ?? '',
      link_url: r.link_url ?? '',
      position: r.position ?? 'home-slider',
      sort_order: Number(r.sort_order ?? 0),
      is_active: Number(r.is_active ?? 1),
      created_at: r.created_at
    }));
    return res.json({ data });
  } catch (e) {
    console.error('getAdminBannersList:', e);
    return res.status(500).json({ message: 'Không thể tải danh sách banner.' });
  }
};

export const createAdminBanner = async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      title?: string;
      image_url?: string;
      link_url?: string;
      position?: string;
      sort_order?: number;
      is_active?: number;
    };
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const image_url = typeof body.image_url === 'string' ? body.image_url.trim() : '';
    const link_url = typeof body.link_url === 'string' ? body.link_url.trim() : '';
    const position = typeof body.position === 'string' ? body.position.trim() || 'home-slider' : 'home-slider';
    const sort_order = Number(body.sort_order);
    const is_active = Number(body.is_active);
    const is_activeVal = is_active === 0 ? 0 : 1;

    if (!title) return res.status(400).json({ message: 'Vui lòng nhập tiêu đề banner.' });
    if (!image_url) return res.status(400).json({ message: 'Vui lòng nhập đường dẫn ảnh.' });

    await dbPool.query(
      `INSERT INTO banners (\`${TITLE_COL}\`, image_url, link_url, position, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)`,
      [title, image_url, link_url, position, Number.isFinite(sort_order) ? sort_order : 0, is_activeVal]
    );
    return res.status(201).json({ message: 'Thêm banner thành công.' });
  } catch (e) {
    console.error('createAdminBanner:', e);
    return res.status(500).json({ message: 'Thêm banner thất bại.' });
  }
};

export const updateAdminBanner = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const body = req.body as {
      title?: string;
      image_url?: string;
      link_url?: string;
      position?: string;
      sort_order?: number;
      is_active?: number;
    };
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const image_url = typeof body.image_url === 'string' ? body.image_url.trim() : '';
    const link_url = typeof body.link_url === 'string' ? body.link_url.trim() : '';
    const position = typeof body.position === 'string' ? body.position.trim() || 'home-slider' : 'home-slider';
    const sort_order = Number(body.sort_order);
    const is_active = Number(body.is_active);
    const is_activeVal = is_active === 0 ? 0 : 1;

    if (!title) return res.status(400).json({ message: 'Vui lòng nhập tiêu đề banner.' });
    if (!image_url) return res.status(400).json({ message: 'Vui lòng nhập đường dẫn ảnh.' });

    const [result] = await dbPool.query<ResultSetHeader>(
      `UPDATE banners SET \`${TITLE_COL}\` = ?, image_url = ?, link_url = ?, position = ?, sort_order = ?, is_active = ? WHERE id = ?`,
      [title, image_url, link_url, position, Number.isFinite(sort_order) ? sort_order : 0, is_activeVal, id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Không tìm thấy banner.' });
    return res.json({ message: 'Cập nhật banner thành công.' });
  } catch (e) {
    console.error('updateAdminBanner:', e);
    return res.status(500).json({ message: 'Cập nhật banner thất bại.' });
  }
};

export const deleteAdminBanner = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const [result] = await dbPool.query<ResultSetHeader>(
      'DELETE FROM banners WHERE id = ?',
      [id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Không tìm thấy banner.' });
    return res.json({ message: 'Xóa banner thành công.' });
  } catch (e) {
    console.error('deleteAdminBanner:', e);
    return res.status(500).json({ message: 'Xóa banner thất bại.' });
  }
};

export const uploadAdminBannerImage = (req: RequestWithFile, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Chưa chọn file ảnh.' });
  }
  const name = req.file.filename || path.basename(req.file.originalname || '');
  const imageUrl = `/uploads/banner/${name}`;
  return res.json({ data: { filename: name, image_url: imageUrl } });
};
