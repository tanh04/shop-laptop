import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

type BrandRow = {
  id: number;
  name: string;
  slug: string;
  status: number;
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';

const AdminBrands = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUser = localStorage.getItem('auth_user') ? (() => { try { return JSON.parse(localStorage.getItem('auth_user')!) as { role?: string }; } catch { return null; } })() : null;

  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [formName, setFormName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formStatus, setFormStatus] = useState<number>(1);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const load = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBaseUrl}/admin/brands`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('Không tải được.');
      const j = await res.json();
      setBrands(Array.isArray(j.data) ? j.data : []);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!token) { navigate('/auth?redirect=/admin/brands'); return; }
    if (authUser?.role !== 'admin') { setError('Chỉ quản trị viên.'); setLoading(false); return; }
    load();
  }, [token, authUser?.role, navigate]);

  const openEdit = (b: BrandRow) => {
    setEditId(b.id);
    setFormName(b.name);
    setFormSlug(b.slug);
    setFormStatus(b.status);
    setSubmitError('');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const name = formName.trim();
    if (!name) { setSubmitError('Vui lòng nhập tên hãng.'); return; }

    setSubmitting(true);
    try {
      const url = editId ? `${apiBaseUrl}/admin/brands/${editId}` : `${apiBaseUrl}/admin/brands`;
      const res = await fetch(url, {
        method: editId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name,
          slug: formSlug.trim() || undefined,
          status: formStatus
        })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setSubmitError(j.message || (editId ? 'Cập nhật thất bại.' : 'Thêm hãng thất bại.')); return; }
      setShowForm(false);
      setEditId(null);
      setFormName('');
      setFormSlug('');
      setFormStatus(1);
      load();
    } catch { setSubmitError('Lỗi kết nối.'); } finally { setSubmitting(false); }
  };

  const handleDelete = async (id: number) => {
    if (!token) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/brands/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { alert(j.message || 'Xóa thất bại.'); return; }
      setBrands((prev) => prev.filter((b) => b.id !== id));
    } catch { alert('Lỗi kết nối.'); } finally { setDeletingId(null); }
  };

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;

  return (
    <section className="admin-page admin-products-page">
      <div className="admin-products-head">
        <h1 className="admin-products-title"><span className="admin-products-title-icon">🏷️</span>Hãng sản phẩm</h1>
        <div className="admin-products-head-actions">
          <input
            type="text"
            className="admin-search-input"
            placeholder="Tìm theo tên hãng, slug..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="button" className="admin-products-add-btn admin-products-add-btn--green" onClick={() => setShowForm(!showForm)}>
            + Thêm hãng
          </button>
        </div>
      </div>

      {showForm && (
        <form className="admin-product-form" onSubmit={handleSubmit} style={{ marginBottom: 24 }}>
          {submitError && <p className="admin-product-form-error">{submitError}</p>}
          <div className="admin-product-form-grid">
            <div className="admin-product-form-section">
              <h2 className="admin-product-form-section-title">Thông tin cơ bản</h2>
              {editId && <p className="admin-product-form-note">Đang sửa hãng</p>}
              <div className="admin-product-form-row">
                <div className="admin-product-form-group">
                  <label>Tên hãng <span className="required">*</span></label>
                  <input type="text" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="VD: ASUS" required />
                </div>
                <div className="admin-product-form-group">
                  <label>Slug (để trống sẽ tự tạo từ tên)</label>
                  <input type="text" value={formSlug} onChange={(e) => setFormSlug(e.target.value)} placeholder="asus" />
                </div>
                <div className="admin-product-form-group">
                  <label>Trạng thái</label>
                  <select value={formStatus} onChange={(e) => setFormStatus(Number(e.target.value))}>
                    <option value={1}>Hiển thị</option>
                    <option value={0}>Ẩn</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
          <div className="admin-product-form-actions">
            <button type="submit" className="admin-product-form-submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : editId ? 'Lưu thay đổi' : 'Thêm hãng'}
            </button>
            <button type="button" className="admin-product-form-cancel" onClick={() => { setShowForm(false); setEditId(null); }}>Hủy</button>
          </div>
        </form>
      )}

      <div className="admin-products-table-wrap">
        <table className="admin-products-table">
          <thead>
            <tr>
              <th>Tên</th>
              <th>Slug</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = q ? brands.filter((b) =>
              (b.name && b.name.toLowerCase().includes(q)) ||
              (b.slug && b.slug.toLowerCase().includes(q))
            ) : brands;
            return filtered.length === 0 ? (
              <tr><td colSpan={4} className="admin-products-empty">{brands.length === 0 ? 'Chưa có hãng nào' : 'Không tìm thấy kết quả.'}</td></tr>
            ) : (
              filtered.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.name}</strong></td>
                  <td>{b.slug || '—'}</td>
                  <td>{b.status === 1 ? 'Hiển thị' : 'Ẩn'}</td>
                  <td className="admin-products-cell-actions">
                    <button type="button" className="admin-products-action admin-products-action--edit" title="Sửa" onClick={() => openEdit(b)}>
                      ✏️
                    </button>
                    <button type="button" className="admin-products-action admin-products-action--delete" title="Xóa" disabled={deletingId === b.id} onClick={() => { if (window.confirm('Bạn có chắc muốn xóa hãng này?')) void handleDelete(b.id); }}>
                      🗑️
                    </button>
                  </td>
                </tr>
              ))
            );
          })()}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default AdminBrands;
