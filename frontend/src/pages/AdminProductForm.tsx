import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { resolveProductImage } from '../utils/helper';

type Category = { id: number; name: string };
type Brand = { id: number; name: string };

type ProductDetail = {
  id: number;
  name: string;
  slug: string;
  thumbnail: string;
  price: number;
  sale_price: number | null;
  stock: number;
  status: number;
  description: string;
  brand_id: number | null;
  category_id: number | null;
  cpu: string;
  ram: string;
  storage: string;
  gpu: string;
  display: string;
  camera: string;
  ports: string;
  weight: string;
  battery: string;
  os: string;
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');

const defaultProduct: Partial<ProductDetail> = {
  name: '',
  thumbnail: '',
  price: 0,
  sale_price: null,
  stock: 0,
  description: '',
  brand_id: null,
  category_id: null,
  cpu: '',
  ram: '',
  storage: '',
  gpu: '',
  display: '',
  camera: '',
  ports: '',
  weight: '',
  battery: '',
  os: ''
};

const AdminProductForm = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUserJson = localStorage.getItem('auth_user');
  const authUser = authUserJson ? (() => { try { return JSON.parse(authUserJson) as { role?: string }; } catch { return null; } })() : null;

  const isEdit = id != null && id !== 'new';
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [product, setProduct] = useState<Partial<ProductDetail>>(defaultProduct);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (!token) {
      navigate('/auth?redirect=/admin/products' + (isEdit ? `/${id}/edit` : '/new'));
      return;
    }
    if (authUser?.role !== 'admin') {
      setError('Chỉ quản trị viên mới truy cập được.');
      setLoading(false);
      return;
    }

    const load = async () => {
      try {
        const [catRes, brandRes] = await Promise.all([
          fetch(`${apiBaseUrl}/admin/products/categories`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${apiBaseUrl}/admin/products/brands`, { headers: { Authorization: `Bearer ${token}` } })
        ]);
        const catJson = await catRes.json().catch(() => ({}));
        const brandJson = await brandRes.json().catch(() => ({}));
        if (catJson.data) setCategories(Array.isArray(catJson.data) ? catJson.data : []);
        if (brandJson.data) setBrands(Array.isArray(brandJson.data) ? brandJson.data : []);

        if (isEdit && id) {
          const numId = parseInt(id, 10);
          if (!Number.isFinite(numId)) {
            setError('ID không hợp lệ.');
            setLoading(false);
            return;
          }
          const res = await fetch(`${apiBaseUrl}/admin/products/${numId}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.status === 404) {
            setError('Không tìm thấy sản phẩm.');
            setLoading(false);
            return;
          }
          if (!res.ok) {
            const j = await res.json().catch(() => ({}));
            setError(j.message || 'Không tải được sản phẩm.');
            setLoading(false);
            return;
          }
          const j = await res.json();
          if (j.data) setProduct(j.data);
        } else {
          setProduct(defaultProduct);
        }
      } catch {
        setError('Lỗi kết nối.');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [token, authUser?.role, navigate, isEdit, id]);

  const update = (key: keyof ProductDetail, value: string | number | null) => {
    setProduct((prev) => ({ ...prev, [key]: value }));
    setSubmitError('');
  };

  const validate = (): string | null => {
    if (!(product.name ?? '').trim()) return 'Vui lòng nhập tên sản phẩm.';
    if (!(product.thumbnail ?? '').trim()) return 'Vui lòng nhập URL hình ảnh sản phẩm.';
    const catId = product.category_id != null ? Number(product.category_id) : NaN;
    const brandId = product.brand_id != null ? Number(product.brand_id) : NaN;
    if (!Number.isFinite(catId) || catId <= 0) return 'Vui lòng chọn danh mục sản phẩm.';
    if (!Number.isFinite(brandId) || brandId <= 0) return 'Vui lòng chọn thương hiệu.';
    const price = Number(product.price);
    if (!Number.isFinite(price) || price < 0) return 'Giá sản phẩm phải ≥ 0.';
    const stock = Number(product.stock);
    if (!Number.isFinite(stock) || stock < 0) return 'Số lượng tồn kho phải ≥ 0.';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validate();
    if (err) {
      setSubmitError(err);
      return;
    }
    if (!token) return;
    setSaving(true);
    setSubmitError('');
    try {
      const body = {
        name: (product.name ?? '').trim(),
        thumbnail: (product.thumbnail ?? '').trim(),
        brand_id: Number(product.brand_id),
        category_id: Number(product.category_id),
        price: Number(product.price),
        sale_price: product.sale_price != null && product.sale_price !== '' ? Number(product.sale_price) : null,
        stock: Number(product.stock),
        description: (product.description ?? '').trim() || null,
        cpu: (product.cpu ?? '').trim() || null,
        ram: (product.ram ?? '').trim() || null,
        storage: (product.storage ?? '').trim() || null,
        gpu: (product.gpu ?? '').trim() || null,
        display: (product.display ?? '').trim() || null,
        camera: (product.camera ?? '').trim() || null,
        ports: (product.ports ?? '').trim() || null,
        weight: (product.weight ?? '').trim() || null,
        battery: (product.battery ?? '').trim() || null,
        os: (product.os ?? '').trim() || null
      };

      const url = isEdit && id ? `${apiBaseUrl}/admin/products/${id}` : `${apiBaseUrl}/admin/products`;
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body)
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(j.message || (isEdit ? 'Chỉnh sửa thất bại.' : 'Thêm sản phẩm thất bại.'));
        setSaving(false);
        return;
      }
      navigate('/admin/products');
    } catch {
      setSubmitError('Lỗi kết nối.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;

  return (
    <section className="admin-page admin-product-form-page">
      <div className="admin-products-head">
        <h1 className="admin-title">{isEdit ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'}</h1>
        <Link to="/admin/products" className="admin-products-back-btn">← Danh sách sản phẩm</Link>
      </div>

      <form className="admin-product-form" onSubmit={handleSubmit}>
        {submitError && <p className="admin-product-form-error">{submitError}</p>}

        <div className="admin-product-form-grid">
          <div className="admin-product-form-section">
            <h2 className="admin-product-form-section-title">Thông tin cơ bản</h2>
            <div className="admin-product-form-group">
              <label>Tên sản phẩm <span className="required">*</span></label>
              <input
                type="text"
                value={product.name ?? ''}
                onChange={(e) => update('name', e.target.value)}
                placeholder="Nhập tên sản phẩm"
                required
              />
            </div>
            <div className="admin-product-form-group">
              <label>Hình ảnh (URL, tên file hoặc chọn từ máy) <span className="required">*</span></label>
              <div className="admin-product-form-image-row">
                <input
                  type="text"
                  value={product.thumbnail ?? ''}
                  onChange={(e) => update('thumbnail', e.target.value)}
                  placeholder="https://... hoặc tên file (vd: anh1.jpg)"
                  className="admin-product-form-thumb-input"
                />
                <label className="admin-product-form-choose-btn">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                    className="admin-product-form-file-input"
                    disabled={uploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file || !token) return;
                      setUploading(true);
                      setSubmitError('');
                      try {
                        const form = new FormData();
                        form.append('image', file);
                        const res = await fetch(`${apiBaseUrl}/admin/products/upload`, {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}` },
                          body: form
                        });
                        const j = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          setSubmitError(j.message || 'Tải ảnh lên thất bại.');
                          return;
                        }
                        const name = j.data?.filename;
                        if (name) update('thumbnail', name);
                      } catch {
                        setSubmitError('Lỗi kết nối.');
                      } finally {
                        setUploading(false);
                        e.target.value = '';
                      }
                    }}
                  />
                  {uploading ? 'Đang tải...' : 'Chọn ảnh từ máy'}
                </label>
              </div>
              {product.thumbnail && (
                <div className="admin-product-form-preview">
                  <img src={resolveProductImage(product.thumbnail, apiHost) || product.thumbnail} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                </div>
              )}
            </div>
            <div className="admin-product-form-row">
              <div className="admin-product-form-group">
                <label>Danh mục <span className="required">*</span></label>
                <select
                  value={product.category_id ?? ''}
                  onChange={(e) => update('category_id', e.target.value === '' ? null : Number(e.target.value))}
                  required
                >
                  <option value="">— Chọn danh mục —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="admin-product-form-group">
                <label>Thương hiệu <span className="required">*</span></label>
                <select
                  value={product.brand_id ?? ''}
                  onChange={(e) => update('brand_id', e.target.value === '' ? null : Number(e.target.value))}
                  required
                >
                  <option value="">— Chọn thương hiệu —</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="admin-product-form-row">
              <div className="admin-product-form-group">
                <label>Giá (₫) <span className="required">*</span></label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={product.price === 0 ? '' : product.price}
                  onChange={(e) => update('price', e.target.value === '' ? 0 : e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="admin-product-form-group">
                <label>Giá khuyến mãi (₫)</label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={product.sale_price ?? ''}
                  onChange={(e) => update('sale_price', e.target.value === '' ? null : e.target.value)}
                  placeholder="Để trống nếu không giảm giá"
                />
              </div>
              <div className="admin-product-form-group">
                <label>Số lượng tồn kho <span className="required">*</span></label>
                <input
                  type="number"
                  min={0}
                  value={product.stock === 0 ? '' : product.stock}
                  onChange={(e) => update('stock', e.target.value === '' ? 0 : e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>
            <div className="admin-product-form-group">
              <label>Mô tả</label>
              <textarea
                value={product.description ?? ''}
                onChange={(e) => update('description', e.target.value)}
                placeholder="Mô tả sản phẩm (tùy chọn)"
                rows={3}
              />
            </div>
          </div>

          <div className="admin-product-form-section">
            <h2 className="admin-product-form-section-title">Thông số kỹ thuật (tùy chọn)</h2>
            {['cpu', 'ram', 'storage', 'gpu', 'display', 'camera', 'ports', 'weight', 'battery', 'os'].map((key) => (
              <div key={key} className="admin-product-form-group">
                <label>{key.toUpperCase()}</label>
                <input
                  type="text"
                  value={(product as Record<string, string>)[key] ?? ''}
                  onChange={(e) => update(key as keyof ProductDetail, e.target.value)}
                  placeholder={`Ví dụ: ${key === 'cpu' ? 'Intel Core i5' : key === 'ram' ? '8GB' : ''}`}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="admin-product-form-actions">
          <button type="submit" className="admin-product-form-submit" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
          </button>
          <Link to="/admin/products" className="admin-product-form-cancel">Hủy</Link>
        </div>
      </form>
    </section>
  );
};

export default AdminProductForm;
