import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

type BannerRow = {
  id: number;
  title: string;
  image_url: string;
  link_url: string;
  position: string;
  sort_order: number;
  is_active: number;
  created_at: string;
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');

const AdminBanners = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUser = localStorage.getItem('auth_user') ? (() => { try { return JSON.parse(localStorage.getItem('auth_user')!) as { role?: string }; } catch { return null; } })() : null;

  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formLinkUrl, setFormLinkUrl] = useState('');
  const [formPosition, setFormPosition] = useState('home-slider');
  const [formSortOrder, setFormSortOrder] = useState('0');
  const [formActive, setFormActive] = useState<number>(1);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const load = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBaseUrl}/admin/banners`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('Không tải được.');
      const j = await res.json();
      setBanners(Array.isArray(j.data) ? j.data : []);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!token) { navigate('/auth?redirect=/admin/banners'); return; }
    if (authUser?.role !== 'admin') { setError('Chỉ quản trị viên.'); setLoading(false); return; }
    load();
  }, [token, authUser?.role, navigate]);

  const openEdit = (b: BannerRow) => {
    setEditId(b.id);
    setFormTitle(b.title);
    setFormImageUrl(b.image_url);
    setFormLinkUrl(b.link_url);
    setFormPosition(b.position || 'home-slider');
    setFormSortOrder(String(b.sort_order ?? 0));
    setFormActive(b.is_active ?? 1);
    setSubmitError('');
    setShowForm(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(`${apiBaseUrl}/admin/banners/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.data?.image_url) setFormImageUrl(j.data.image_url);
      else alert(j.message || 'Tải ảnh thất bại.');
    } catch { alert('Lỗi kết nối.'); } finally { setUploading(false); }
  };

  const resolveImageSrc = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return `${apiHost}${url.startsWith('/') ? url : `/${url}`}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const title = formTitle.trim();
    const image_url = formImageUrl.trim();
    if (!title) { setSubmitError('Vui lòng nhập tiêu đề banner.'); return; }
    if (!image_url) { setSubmitError('Vui lòng nhập đường dẫn ảnh hoặc tải ảnh lên.'); return; }

    setSubmitting(true);
    try {
      const url = editId ? `${apiBaseUrl}/admin/banners/${editId}` : `${apiBaseUrl}/admin/banners`;
      const res = await fetch(url, {
        method: editId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title,
          image_url,
          link_url: formLinkUrl.trim() || '',
          position: formPosition,
          sort_order: parseInt(formSortOrder, 10) || 0,
          is_active: formActive
        })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setSubmitError(j.message || (editId ? 'Cập nhật thất bại.' : 'Thêm banner thất bại.')); return; }
      setShowForm(false);
      setEditId(null);
      setFormTitle('');
      setFormImageUrl('');
      setFormLinkUrl('');
      setFormPosition('home-slider');
      setFormSortOrder('0');
      setFormActive(1);
      load();
    } catch { setSubmitError('Lỗi kết nối.'); } finally { setSubmitting(false); }
  };

  const handleDelete = async (id: number) => {
    if (!token) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/banners/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { alert(j.message || 'Xóa thất bại.'); return; }
      setBanners((prev) => prev.filter((b) => b.id !== id));
    } catch { alert('Lỗi kết nối.'); } finally { setDeletingId(null); }
  };

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;

  return (
    <section className="admin-page admin-products-page">
      <div className="admin-products-head">
        <h1 className="admin-products-title"><span className="admin-products-title-icon">🖼️</span>Quản lý Banner</h1>
        <div className="admin-products-head-actions">
          <input
            type="text"
            className="admin-search-input"
            placeholder="Tìm theo tiêu đề, vị trí..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="button" className="admin-products-add-btn admin-products-add-btn--green" onClick={() => setShowForm(!showForm)}>
            + Thêm banner
          </button>
        </div>
      </div>

      {showForm && (
        <form className="admin-product-form" onSubmit={handleSubmit} style={{ marginBottom: 24 }}>
          {submitError && <p className="admin-product-form-error">{submitError}</p>}
          <div className="admin-product-form-grid">
            <div className="admin-product-form-section">
              <h2 className="admin-product-form-section-title">Thông tin cơ bản</h2>
              {editId && <p className="admin-product-form-note">Đang sửa banner</p>}
              <div className="admin-product-form-row">
                <div className="admin-product-form-group">
                  <label>Tiêu đề <span className="required">*</span></label>
                  <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="VD: Khuyến mãi đầu năm" required />
                </div>
                <div className="admin-product-form-group">
                  <label>Link khi click (link_url)</label>
                  <input type="text" value={formLinkUrl} onChange={(e) => setFormLinkUrl(e.target.value)} placeholder="/products/1 hoặc URL" />
                </div>
              </div>
              <div className="admin-product-form-group">
                <label>Ảnh banner (URL hoặc chọn từ máy) <span className="required">*</span></label>
                <div className="admin-product-form-image-row">
                  <input
                    type="text"
                    value={formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="/uploads/banner/xxx.jpg"
                    className="admin-product-form-thumb-input"
                  />
                  <label className="admin-product-form-choose-btn">
                    <input type="file" accept="image/*" className="admin-product-form-file-input" onChange={handleUploadImage} disabled={uploading} />
                    {uploading ? 'Đang tải...' : 'Chọn ảnh từ máy'}
                  </label>
                </div>
                {formImageUrl && (
                  <div className="admin-product-form-preview">
                    <img src={resolveImageSrc(formImageUrl)} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  </div>
                )}
              </div>
              <div className="admin-product-form-row">
                <div className="admin-product-form-group">
                  <label>Vị trí (position)</label>
                  <input type="text" value={formPosition} onChange={(e) => setFormPosition(e.target.value)} placeholder="home-slider" />
                </div>
                <div className="admin-product-form-group">
                  <label>Thứ tự (sort_order)</label>
                  <input type="number" min={0} value={formSortOrder} onChange={(e) => setFormSortOrder(e.target.value)} />
                </div>
                <div className="admin-product-form-group">
                  <label>Hiển thị</label>
                  <select value={formActive} onChange={(e) => setFormActive(Number(e.target.value))}>
                    <option value={1}>Có</option>
                    <option value={0}>Ẩn</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
          <div className="admin-product-form-actions">
            <button type="submit" className="admin-product-form-submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : editId ? 'Lưu thay đổi' : 'Thêm banner'}
            </button>
            <button type="button" className="admin-product-form-cancel" onClick={() => { setShowForm(false); setEditId(null); }}>Hủy</button>
          </div>
        </form>
      )}

      <div className="admin-products-table-wrap">
        <table className="admin-products-table">
          <thead>
            <tr>
              <th>Ảnh</th>
              <th>Tiêu đề</th>
              <th>Vị trí</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = q ? banners.filter((b) =>
              (b.title && b.title.toLowerCase().includes(q)) ||
              (b.position && b.position.toLowerCase().includes(q))
            ) : banners;
            return filtered.length === 0 ? (
              <tr><td colSpan={5} className="admin-products-empty">{banners.length === 0 ? 'Chưa có banner' : 'Không tìm thấy kết quả.'}</td></tr>
            ) : (
              filtered.map((b) => (
                <tr key={b.id}>
                  <td>
                    {b.image_url ? (
                      <img src={resolveImageSrc(b.image_url)} alt="" style={{ width: 80, height: 40, objectFit: 'cover', borderRadius: 4 }} />
                    ) : '—'}
                  </td>
                  <td><strong>{b.title || '—'}</strong></td>
                  <td>{b.position || '—'}</td>
                  <td>{b.is_active === 1 ? 'Hiển thị' : 'Ẩn'}</td>
                  <td className="admin-products-cell-actions">
                    <button type="button" className="admin-products-action admin-products-action--edit" title="Sửa" onClick={() => openEdit(b)}>
                      ✏️
                    </button>
                    <button type="button" className="admin-products-action admin-products-action--delete" title="Xóa" disabled={deletingId === b.id} onClick={() => { if (window.confirm('Bạn có chắc muốn xóa banner này?')) void handleDelete(b.id); }}>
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

export default AdminBanners;
