import { Request, Response } from 'express';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../services/db';

const slugify = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'brand';

export const getAdminBrandsList = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, name, slug, status FROM brands ORDER BY name'
    );
    const data = (rows || []).map((r) => ({
      id: r.id,
      name: r.name ?? '',
      slug: r.slug ?? '',
      status: Number(r.status ?? 1)
    }));
    return res.json({ data });
  } catch (e) {
    console.error('getAdminBrandsList:', e);
    return res.status(500).json({ message: 'Không thể tải danh sách hãng.' });
  }
};

export const createAdminBrand = async (req: Request, res: Response) => {
  try {
    const body = req.body as { name?: string; slug?: string; status?: number };
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    let slug = typeof body.slug === 'string' ? body.slug.trim() : '';
    if (!slug) slug = slugify(name);
    else slug = slugify(slug);
    const status = Number(body.status);
    const statusVal = status === 0 ? 0 : 1;

    if (!name) return res.status(400).json({ message: 'Vui lòng nhập tên hãng.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM brands WHERE slug = ? LIMIT 1',
      [slug]
    );
    if (existing.length > 0) return res.status(400).json({ message: 'Slug đã tồn tại.' });

    await dbPool.query(
      'INSERT INTO brands (name, slug, status) VALUES (?, ?, ?)',
      [name, slug, statusVal]
    );
    return res.status(201).json({ message: 'Thêm hãng thành công.' });
  } catch (e) {
    console.error('createAdminBrand:', e);
    return res.status(500).json({ message: 'Thêm hãng thất bại.' });
  }
};

export const updateAdminBrand = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const body = req.body as { name?: string; slug?: string; status?: number };
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    let slug = typeof body.slug === 'string' ? body.slug.trim() : '';
    if (!slug) slug = slugify(name);
    else slug = slugify(slug);
    const status = Number(body.status);
    const statusVal = status === 0 ? 0 : 1;

    if (!name) return res.status(400).json({ message: 'Vui lòng nhập tên hãng.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM brands WHERE slug = ? AND id != ? LIMIT 1',
      [slug, id]
    );
    if (existing.length > 0) return res.status(400).json({ message: 'Slug đã tồn tại.' });

    const [result] = await dbPool.query<ResultSetHeader>(
      'UPDATE brands SET name = ?, slug = ?, status = ? WHERE id = ?',
      [name, slug, statusVal, id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Không tìm thấy hãng.' });
    return res.json({ message: 'Cập nhật hãng thành công.' });
  } catch (e) {
    console.error('updateAdminBrand:', e);
    return res.status(500).json({ message: 'Cập nhật hãng thất bại.' });
  }
};

export const deleteAdminBrand = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const [ref] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM products WHERE brand_id = ? LIMIT 1',
      [id]
    );
    if (ref.length > 0) return res.status(400).json({ message: 'Không thể xóa hãng đang được dùng bởi sản phẩm.' });

    const [result] = await dbPool.query<ResultSetHeader>(
      'DELETE FROM brands WHERE id = ?',
      [id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Không tìm thấy hãng.' });
    return res.json({ message: 'Xóa hãng thành công.' });
  } catch (e) {
    console.error('deleteAdminBrand:', e);
    return res.status(500).json({ message: 'Xóa hãng thất bại.' });
  }
};
