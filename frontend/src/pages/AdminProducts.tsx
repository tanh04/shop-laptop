import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { resolveProductImage } from '../utils/helper';

type ProductRow = {
  id: number;
  name: string;
  slug: string;
  thumbnail: string | null;
  price: number;
  sale_price: number | null;
  stock: number;
  status: number;
  brand_id: number | null;
  category_id: number | null;
  brand_name: string;
  category_name: string;
  created_at: string;
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');
const resolveImage = (thumbnail: string | null | undefined) => resolveProductImage(thumbnail, apiHost);
const PLACEHOLDER_IMG = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"%3E%3Crect fill="%23f3f4f6" width="48" height="48"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="%239ca3af" font-size="10"%3E?%3C/text%3E%3C/svg%3E';

const formatVnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;

const AdminProducts = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUserJson = localStorage.getItem('auth_user');
  const authUser = authUserJson ? (() => { try { return JSON.parse(authUserJson) as { role?: string }; } catch { return null; } })() : null;

  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const load = async () => {
    if (!token || authUser?.role !== 'admin') return;
    try {
      const res = await fetch(`${apiBaseUrl}/admin/products`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 403) {
        setError('Chỉ quản trị viên mới truy cập được.');
        setLoading(false);
        return;
      }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.message || 'Không tải được danh sách sản phẩm.');
        setLoading(false);
        return;
      }
      const json = await res.json();
      setProducts(Array.isArray(json.data) ? json.data : []);
    } catch {
      setError('Lỗi kết nối.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) {
      navigate('/auth?redirect=/admin/products');
      return;
    }
    if (authUser?.role !== 'admin') {
      setError('Chỉ quản trị viên mới truy cập được.');
      setLoading(false);
      return;
    }
    load();
  }, [token, authUser?.role, navigate]);

  const handleDelete = async (id: number, name: string) => {
    if (!token || !window.confirm(`Bạn có chắc muốn xóa sản phẩm "${name}"?`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j.message || 'Xóa thất bại.');
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch {
      alert('Lỗi kết nối.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleVisibility = async (id: number) => {
    if (!token) return;
    setTogglingId(id);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/products/${id}/visibility`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j.message || 'Thao tác thất bại.');
        return;
      }
      const newStatus = j.data?.status ?? 1;
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
      );
    } catch {
      alert('Lỗi kết nối.');
    } finally {
      setTogglingId(null);
    }
  };

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải danh sách sản phẩm...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;

  return (
    <section className="admin-page admin-products-page">
      <div className="admin-products-head">
        <h1 className="admin-products-title">
          <span className="admin-products-title-icon">📦</span>
          Quản lý Sản phẩm
        </h1>
        <div className="admin-products-head-actions">
          <input
            type="text"
            className="admin-search-input"
            placeholder="Tìm theo tên, thương hiệu, danh mục..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <Link to="/admin/products/new" className="admin-products-add-btn admin-products-add-btn--green">
            + Thêm sản phẩm mới
          </Link>
        </div>
      </div>
      <div className="admin-products-table-wrap">
        <table className="admin-products-table">
          <thead>
            <tr>
              <th>Ảnh</th>
              <th>Tên sản phẩm</th>
              <th>Danh mục</th>
              <th>Giá</th>
              <th>Số lượng</th>
              <th>Thương hiệu</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = q ? products.filter((p) =>
              (p.name && p.name.toLowerCase().includes(q)) ||
              (p.slug && p.slug.toLowerCase().includes(q)) ||
              (p.brand_name && p.brand_name.toLowerCase().includes(q)) ||
              (p.category_name && p.category_name.toLowerCase().includes(q))
            ) : products;
            return filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="admin-products-empty">{products.length === 0 ? 'Chưa có sản phẩm nào' : 'Không tìm thấy kết quả.'}</td>
              </tr>
            ) : (
              filtered.map((p) => {
                const displayPrice = p.sale_price != null && p.sale_price < p.price ? p.sale_price : p.price;
                const hasSale = p.sale_price != null && p.sale_price < p.price;
                const thumb = resolveImage(p.thumbnail);
                return (
                  <tr key={p.id} className={p.status === 0 ? 'admin-products-row-hidden' : ''}>
                    <td className="admin-products-cell-img">
                      <div className="admin-products-thumb-wrap">
                        <img
                          src={thumb || PLACEHOLDER_IMG}
                          alt=""
                          className="admin-products-thumb"
                          onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMG; }}
                        />
                      </div>
                    </td>
                    <td className="admin-products-cell-name">
                      <strong>{p.name}</strong>
                    </td>
                    <td className="admin-products-cell-cat">
                      <span className="admin-products-badge admin-products-badge--cat">{p.category_name || '—'}</span>
                    </td>
                    <td className="admin-products-cell-price">
                      {hasSale && <span className="admin-products-old-price">{formatVnd(p.price)}</span>}
                      <span className="admin-products-price">{formatVnd(displayPrice)}</span>
                    </td>
                    <td className="admin-products-cell-stock">
                      <span className={`admin-products-badge admin-products-badge--qty ${p.stock === 0 ? 'admin-products-badge--zero' : ''}`}>
                        {p.stock}
                      </span>
                    </td>
                    <td className="admin-products-cell-brand">{p.brand_name || '—'}</td>
                    <td className="admin-products-cell-actions">
                      <button
                        type="button"
                        className={`admin-products-action admin-products-action--view ${p.status === 0 ? 'is-hidden' : ''}`}
                        title={p.status === 1 ? 'Ẩn sản phẩm (không hiện trang khách)' : 'Hiện sản phẩm (hiện trang khách)'}
                        disabled={togglingId === p.id}
                        onClick={() => handleToggleVisibility(p.id)}
                      >
                        <span aria-hidden>{p.status === 1 ? '👁' : '🙈'}</span>
                      </button>
                      <Link to={`/admin/products/${p.id}/edit`} className="admin-products-action admin-products-action--edit" title="Sửa">
                        <span aria-hidden>✏️</span>
                      </Link>
                      <button
                        type="button"
                        className="admin-products-action admin-products-action--delete"
                        title="Xóa"
                        disabled={deletingId === p.id}
                        onClick={() => handleDelete(p.id, p.name)}
                      >
                        {deletingId === p.id ? '…' : <span aria-hidden>🗑</span>}
                      </button>
                    </td>
                  </tr>
                );
              })
            );
          })()}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default AdminProducts;
