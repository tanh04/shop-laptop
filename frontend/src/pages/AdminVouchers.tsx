import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

type VoucherRow = {
  id: number;
  code: string;
  expiry_date: string;
  quantity: number;
  discount_type: string;
  discount_value: number;
  created_at: string;
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';

const formatDateDMY = (dateStr: string) => {
  if (!dateStr || !dateStr.trim()) return '—';
  const d = dateStr.trim().slice(0, 10).split('-');
  if (d.length !== 3) return dateStr;
  return `${d[2]}/${d[1]}/${d[0]}`;
};

const AdminVouchers = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUser = localStorage.getItem('auth_user') ? (() => { try { return JSON.parse(localStorage.getItem('auth_user')!) as { role?: string }; } catch { return null; } })() : null;

  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formExpiry, setFormExpiry] = useState('');
  const [formQuantity, setFormQuantity] = useState('1');
  const [formType, setFormType] = useState<'percent' | 'fixed'>('percent');
  const [formValue, setFormValue] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const load = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBaseUrl}/admin/vouchers`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('Không tải được.');
      const j = await res.json();
      setVouchers(Array.isArray(j.data) ? j.data : []);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!token) { navigate('/auth?redirect=/admin/vouchers'); return; }
    if (authUser?.role !== 'admin') { setError('Chỉ quản trị viên.'); setLoading(false); return; }
    load();
  }, [token, authUser?.role, navigate]);

  const openEdit = (v: VoucherRow) => {
    setEditId(v.id);
    setFormCode(v.code);
    setFormExpiry(v.expiry_date || '');
    setFormQuantity(String(v.quantity));
    setFormType((v.discount_type === 'fixed' ? 'fixed' : 'percent') as 'percent' | 'fixed');
    setFormValue(String(v.discount_value));
    setSubmitError('');
    setShowForm(true);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const code = formCode.trim().toUpperCase();
    if (!code) { setSubmitError('Vui lòng nhập code voucher.'); return; }
    const quantity = parseInt(formQuantity, 10);
    const value = parseFloat(formValue);
    if (!Number.isFinite(quantity) || quantity < 1) { setSubmitError('Số lượng phải lớn hơn 0.'); return; }
    if (!Number.isFinite(value) || value < 0) { setSubmitError('Giá trị giảm giá không hợp lệ.'); return; }
    if (formType === 'percent' && value > 100) { setSubmitError('Phần trăm không được quá 100.'); return; }
    if (formExpiry.trim()) {
      const today = new Date().toISOString().slice(0, 10);
      if (formExpiry.trim().slice(0, 10) < today) {
        setSubmitError('Ngày hết hạn phải lớn hơn hoặc bằng ngày hiện tại.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const url = editId ? `${apiBaseUrl}/admin/vouchers/${editId}` : `${apiBaseUrl}/admin/vouchers`;
      const res = await fetch(url, {
        method: editId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          code,
          expiry_date: formExpiry || null,
          quantity,
          discount_type: formType,
          discount_value: value
        })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setSubmitError(j.message || (editId ? 'Cập nhật voucher thất bại.' : 'Thêm voucher thất bại.')); return; }
      setShowForm(false);
      setEditId(null);
      setFormCode('');
      setFormExpiry('');
      setFormQuantity('1');
      setFormValue('');
      load();
    } catch { setSubmitError('Lỗi kết nối.'); } finally { setSubmitting(false); }
  };

  const handleDelete = async (id: number) => {
    if (!token) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/vouchers/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { alert(j.message || 'Xóa thất bại.'); return; }
      setVouchers((prev) => prev.filter((v) => v.id !== id));
    } catch { alert('Lỗi kết nối.'); } finally { setDeletingId(null); }
  };

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;

  return (
    <section className="admin-page admin-products-page">
      <div className="admin-products-head">
        <h1 className="admin-products-title"><span className="admin-products-title-icon">🎫</span>Quản lý Voucher</h1>
        <div className="admin-products-head-actions">
          <input
            type="text"
            className="admin-search-input"
            placeholder="Tìm theo code voucher..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="button" className="admin-products-add-btn admin-products-add-btn--green" onClick={() => setShowForm(!showForm)}>
            + Thêm voucher
          </button>
        </div>
      </div>

      {showForm && (
        <form className="admin-product-form" onSubmit={handleAdd} style={{ marginBottom: 24 }}>
          {submitError && <p className="admin-product-form-error">{submitError}</p>}
          <div className="admin-product-form-grid">
            <div className="admin-product-form-section">
              <h2 className="admin-product-form-section-title">Thông tin cơ bản</h2>
              {editId && <p className="admin-product-form-note">Đang sửa voucher</p>}
              <div className="admin-product-form-row">
                <div className="admin-product-form-group">
                  <label>Code voucher <span className="required">*</span></label>
                  <input type="text" value={formCode} onChange={(e) => setFormCode(e.target.value)} placeholder="VD: BAVE20" required />
                </div>
                <div className="admin-product-form-group">
                  <label>Ngày hết hạn</label>
                  <input
                    type="date"
                    value={formExpiry}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setFormExpiry(e.target.value)}
                    placeholder="dd/mm/yyyy"
                  />
                </div>
                <div className="admin-product-form-group">
                  <label>Số lượng <span className="required">*</span></label>
                  <input type="number" min={1} value={formQuantity} onChange={(e) => setFormQuantity(e.target.value)} />
                </div>
              </div>
              <div className="admin-product-form-row">
                <div className="admin-product-form-group">
                  <label>Loại giảm</label>
                  <select value={formType} onChange={(e) => setFormType(e.target.value as 'percent' | 'fixed')}>
                    <option value="percent">Theo %</option>
                    <option value="fixed">Số tiền cố định</option>
                  </select>
                </div>
                <div className="admin-product-form-group">
                  <label>Giá trị giảm <span className="required">*</span></label>
                  <input type="number" min={0} step={formType === 'percent' ? 1 : 1000} value={formValue} onChange={(e) => setFormValue(e.target.value)} placeholder={formType === 'percent' ? '10' : '50000'} />
                </div>
              </div>
            </div>
          </div>
          <div className="admin-product-form-actions">
            <button type="submit" className="admin-product-form-submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : editId ? 'Lưu thay đổi' : 'Thêm voucher'}
            </button>
            <button type="button" className="admin-product-form-cancel" onClick={() => { setShowForm(false); setEditId(null); }}>Hủy</button>
          </div>
        </form>
      )}

      <div className="admin-products-table-wrap">
        <table className="admin-products-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Hết hạn</th>
              <th>Số lượng</th>
              <th>Giảm</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = q ? vouchers.filter((v) => (v.code && v.code.toLowerCase().includes(q))) : vouchers;
            return filtered.length === 0 ? (
              <tr><td colSpan={5} className="admin-products-empty">{vouchers.length === 0 ? 'Chưa có voucher' : 'Không tìm thấy kết quả.'}</td></tr>
            ) : (
              filtered.map((v) => (
                <tr key={v.id}>
                  <td><strong>{v.code}</strong></td>
                  <td>{formatDateDMY(v.expiry_date)}</td>
                  <td>{v.quantity}</td>
                  <td>{v.discount_type === 'percent' ? `${v.discount_value}%` : `${Number(v.discount_value).toLocaleString('vi-VN')} ₫`}</td>
                  <td className="admin-products-cell-actions">
                    <button type="button" className="admin-products-action admin-products-action--edit" title="Sửa" onClick={() => openEdit(v)}>
                      ✏️
                    </button>
                    <button type="button" className="admin-products-action admin-products-action--delete" title="Xóa" disabled={deletingId === v.id} onClick={() => { if (window.confirm('Bạn có chắc muốn xóa voucher này?')) void handleDelete(v.id); }}>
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

export default AdminVouchers;
