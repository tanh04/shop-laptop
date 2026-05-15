import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import path from 'path';
import { dbPool } from '../services/db';

const slugify = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'product';

async function ensureUniqueSlug(baseSlug: string, excludeId?: number): Promise<string> {
  let slug = baseSlug;
  let n = 1;
  for (;;) {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      excludeId != null ? 'SELECT id FROM products WHERE slug = ? AND id != ? LIMIT 1' : 'SELECT id FROM products WHERE slug = ? LIMIT 1',
      excludeId != null ? [slug, excludeId] : [slug]
    );
    if (rows.length === 0) return slug;
    slug = `${baseSlug}-${++n}`;
  }
}

export const uploadAdminProductImage = (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Chưa chọn file ảnh.' });
  }
  const name = (req.file as { filename?: string }).filename || path.basename(req.file.originalname || '');
  return res.json({ data: { filename: name } });
};

export const getAdminCategories = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, name FROM categories ORDER BY name'
    );
    return res.json({ data: rows || [] });
  } catch (e) {
    console.error('getAdminCategories:', e);
    return res.status(500).json({ message: 'Không thể tải danh mục.' });
  }
};

export const getAdminBrands = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, name FROM brands ORDER BY name'
    );
    return res.json({ data: rows || [] });
  } catch (e) {
    console.error('getAdminBrands:', e);
    return res.status(500).json({ message: 'Không thể tải thương hiệu.' });
  }
};

export const getAdminProducts = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT p.id, p.name, p.slug, p.thumbnail, p.price, p.sale_price, p.stock, p.status, p.created_at,
        b.name AS brand_name, c.name AS category_name, p.brand_id, p.category_id
       FROM products p
       LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN categories c ON c.id = p.category_id
       ORDER BY p.id DESC`
    );
    const data = (rows || []).map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      thumbnail: r.thumbnail,
      price: Number(r.price),
      sale_price: r.sale_price != null ? Number(r.sale_price) : null,
      stock: Number(r.stock ?? 0),
      status: Number(r.status ?? 1),
      brand_id: r.brand_id,
      category_id: r.category_id,
      brand_name: r.brand_name || '',
      category_name: r.category_name || '',
      created_at: r.created_at
    }));
    return res.json({ data });
  } catch (e) {
    console.error('getAdminProducts:', e);
    return res.status(500).json({ message: 'Không thể tải danh sách sản phẩm.' });
  }
};

export const getAdminProductById = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT p.id, p.name, p.slug, p.thumbnail, p.price, p.sale_price, p.stock, p.status, p.description,
        p.brand_id, p.category_id, p.cpu, p.ram, p.storage, p.gpu, p.display, p.camera, p.ports, p.weight, p.battery, p.os
       FROM products p WHERE p.id = ? LIMIT 1`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });

    const r = rows[0];
    return res.json({
      data: {
        id: r.id,
        name: r.name,
        slug: r.slug,
        thumbnail: r.thumbnail || '',
        price: Number(r.price),
        sale_price: r.sale_price != null ? Number(r.sale_price) : null,
        stock: Number(r.stock ?? 0),
        status: Number(r.status ?? 1),
        description: r.description || '',
        brand_id: r.brand_id,
        category_id: r.category_id,
        cpu: r.cpu || '',
        ram: r.ram || '',
        storage: r.storage || '',
        gpu: r.gpu || '',
        display: r.display || '',
        camera: r.camera || '',
        ports: r.ports || '',
        weight: r.weight || '',
        battery: r.battery || '',
        os: r.os || ''
      }
    });
  } catch (e) {
    console.error('getAdminProductById:', e);
    return res.status(500).json({ message: 'Không thể tải sản phẩm.' });
  }
};

type ProductBody = {
  name?: string;
  thumbnail?: string;
  brand_id?: number;
  category_id?: number;
  price?: number;
  sale_price?: number | null;
  stock?: number;
  description?: string;
  cpu?: string;
  ram?: string;
  storage?: string;
  gpu?: string;
  display?: string;
  camera?: string;
  ports?: string;
  weight?: string;
  battery?: string;
  os?: string;
};

export const createAdminProduct = async (req: Request, res: Response) => {
  try {
    const body = req.body as ProductBody;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const thumbnail = typeof body.thumbnail === 'string' ? body.thumbnail.trim() : null;
    const brand_id = Number(body.brand_id);
    const category_id = Number(body.category_id);
    const price = Number(body.price);
    const sale_price = body.sale_price != null ? Number(body.sale_price) : null;
    const stock = Number(body.stock);
    const description = typeof body.description === 'string' ? body.description.trim() || null : null;

    if (!name) return res.status(400).json({ message: 'Tên sản phẩm là bắt buộc.' });
    if (!thumbnail) return res.status(400).json({ message: 'Hình ảnh sản phẩm là bắt buộc.' });
    if (!Number.isFinite(brand_id) || brand_id <= 0) return res.status(400).json({ message: 'Thương hiệu là bắt buộc.' });
    if (!Number.isFinite(category_id) || category_id <= 0) return res.status(400).json({ message: 'Danh mục sản phẩm là bắt buộc.' });
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Giá sản phẩm là bắt buộc và phải ≥ 0.' });
    if (!Number.isFinite(stock) || stock < 0) return res.status(400).json({ message: 'Số lượng tồn kho là bắt buộc và phải ≥ 0.' });

    const baseSlug = slugify(name);
    const slug = await ensureUniqueSlug(baseSlug);

    const specs = {
      cpu: typeof body.cpu === 'string' ? body.cpu.trim() || null : null,
      ram: typeof body.ram === 'string' ? body.ram.trim() || null : null,
      storage: typeof body.storage === 'string' ? body.storage.trim() || null : null,
      gpu: typeof body.gpu === 'string' ? body.gpu.trim() || null : null,
      display: typeof body.display === 'string' ? body.display.trim() || null : null,
      camera: typeof body.camera === 'string' ? body.camera.trim() || null : null,
      ports: typeof body.ports === 'string' ? body.ports.trim() || null : null,
      weight: typeof body.weight === 'string' ? body.weight.trim() || null : null,
      battery: typeof body.battery === 'string' ? body.battery.trim() || null : null,
      os: typeof body.os === 'string' ? body.os.trim() || null : null
    };

    await dbPool.query(
      `INSERT INTO products (name, slug, brand_id, category_id, price, sale_price, stock, thumbnail, description, cpu, ram, storage, gpu, display, camera, ports, weight, battery, os, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        name,
        slug,
        brand_id,
        category_id,
        price,
        sale_price,
        stock,
        thumbnail,
        description,
        specs.cpu,
        specs.ram,
        specs.storage,
        specs.gpu,
        specs.display,
        specs.camera,
        specs.ports,
        specs.weight,
        specs.battery,
        specs.os
      ]
    );

    const [inserted] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, name, slug, thumbnail, price, sale_price, stock, brand_id, category_id FROM products WHERE slug = ? LIMIT 1',
      [slug]
    );
    return res.status(201).json({ message: 'Thêm sản phẩm thành công.', data: inserted[0] });
  } catch (e) {
    console.error('createAdminProduct:', e);
    return res.status(500).json({ message: 'Thêm sản phẩm thất bại.' });
  }
};

export const updateAdminProduct = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM products WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });

    const body = req.body as ProductBody;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const thumbnail = typeof body.thumbnail === 'string' ? body.thumbnail.trim() : null;
    const brand_id = Number(body.brand_id);
    const category_id = Number(body.category_id);
    const price = Number(body.price);
    const sale_price = body.sale_price != null ? Number(body.sale_price) : null;
    const stock = Number(body.stock);
    const description = typeof body.description === 'string' ? body.description.trim() || null : null;

    if (!name) return res.status(400).json({ message: 'Tên sản phẩm là bắt buộc.' });
    if (!thumbnail) return res.status(400).json({ message: 'Hình ảnh sản phẩm là bắt buộc.' });
    if (!Number.isFinite(brand_id) || brand_id <= 0) return res.status(400).json({ message: 'Thương hiệu là bắt buộc.' });
    if (!Number.isFinite(category_id) || category_id <= 0) return res.status(400).json({ message: 'Danh mục là bắt buộc.' });
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Giá sản phẩm phải ≥ 0.' });
    if (!Number.isFinite(stock) || stock < 0) return res.status(400).json({ message: 'Số lượng tồn kho phải ≥ 0.' });

    const baseSlug = slugify(name);
    const slug = await ensureUniqueSlug(baseSlug, id);

    const cpu = typeof body.cpu === 'string' ? body.cpu.trim() || null : null;
    const ram = typeof body.ram === 'string' ? body.ram.trim() || null : null;
    const storage = typeof body.storage === 'string' ? body.storage.trim() || null : null;
    const gpu = typeof body.gpu === 'string' ? body.gpu.trim() || null : null;
    const display = typeof body.display === 'string' ? body.display.trim() || null : null;
    const camera = typeof body.camera === 'string' ? body.camera.trim() || null : null;
    const ports = typeof body.ports === 'string' ? body.ports.trim() || null : null;
    const weight = typeof body.weight === 'string' ? body.weight.trim() || null : null;
    const battery = typeof body.battery === 'string' ? body.battery.trim() || null : null;
    const os = typeof body.os === 'string' ? body.os.trim() || null : null;

    await dbPool.query(
      `UPDATE products SET name = ?, slug = ?, thumbnail = ?, brand_id = ?, category_id = ?, price = ?, sale_price = ?, stock = ?, description = ?,
        cpu = ?, ram = ?, storage = ?, gpu = ?, display = ?, camera = ?, ports = ?, weight = ?, battery = ?, os = ?
       WHERE id = ?`,
      [name, slug, thumbnail, brand_id, category_id, price, sale_price, stock, description, cpu, ram, storage, gpu, display, camera, ports, weight, battery, os, id]
    );

    const [updated] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, name, slug, thumbnail, price, sale_price, stock FROM products WHERE id = ?',
      [id]
    );
    return res.json({ message: 'Chỉnh sửa sản phẩm thành công.', data: updated[0] });
  } catch (e) {
    console.error('updateAdminProduct:', e);
    return res.status(500).json({ message: 'Chỉnh sửa sản phẩm thất bại.' });
  }
};

export const toggleAdminProductVisibility = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const [rows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, status FROM products WHERE id = ? LIMIT 1',
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });

    const current = Number(rows[0].status ?? 1);
    const next = current === 1 ? 0 : 1;
    await dbPool.query('UPDATE products SET status = ? WHERE id = ?', [next, id]);
    return res.json({
      message: next === 1 ? 'Đã hiển thị sản phẩm trên trang khách.' : 'Đã ẩn sản phẩm khỏi trang khách.',
      data: { status: next }
    });
  } catch (e) {
    console.error('toggleAdminProductVisibility:', e);
    return res.status(500).json({ message: 'Thao tác thất bại.' });
  }
};

export const deleteAdminProduct = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ message: 'ID không hợp lệ.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM products WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });

    await dbPool.query('UPDATE products SET status = 0 WHERE id = ?', [id]);
    return res.json({ message: 'Xóa sản phẩm thành công.' });
  } catch (e) {
    console.error('deleteAdminProduct:', e);
    return res.status(500).json({ message: 'Xóa sản phẩm thất bại.' });
  }
};
