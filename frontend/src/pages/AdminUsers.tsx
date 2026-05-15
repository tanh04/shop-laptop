import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

type UserRow = {
  id: number;
  name: string;
  email: string;
  phone: string;
  created_at: string;
  status: number;
  role: string;
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';

const AdminUsers = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUser = localStorage.getItem('auth_user') ? (() => { try { return JSON.parse(localStorage.getItem('auth_user')!) as { role?: string }; } catch { return null; } })() : null;

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lockingId, setLockingId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!token) { navigate('/auth?redirect=/admin/users'); return; }
    if (authUser?.role !== 'admin') { setError('Chỉ quản trị viên mới truy cập được.'); setLoading(false); return; }
    const load = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/admin/users`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) { setError('Không tải được danh sách người dùng.'); return; }
        const j = await res.json();
        setUsers(Array.isArray(j.data) ? j.data : []);
      } catch { setError('Lỗi kết nối.'); } finally { setLoading(false); }
    };
    load();
  }, [token, authUser?.role, navigate]);

  const handleLock = async (id: number) => {
    if (!token || !window.confirm('Bạn có chắc muốn khóa tài khoản này?')) return;
    setLockingId(id);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/users/${id}/lock`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { alert(j.message || 'Khóa thất bại.'); return; }
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, status: 0 } : u)));
    } catch { alert('Lỗi kết nối.'); } finally { setLockingId(null); }
  };

  const handleUnlock = async (id: number) => {
    if (!token) return;
    setLockingId(id);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/users/${id}/unlock`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { alert(j.message || 'Mở khóa thất bại.'); return; }
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, status: 1 } : u)));
    } catch { alert('Lỗi kết nối.'); } finally { setLockingId(null); }
  };

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;

  const q = searchQuery.trim().toLowerCase();
  const filteredUsers = q ? users.filter((u) =>
    (u.name && u.name.toLowerCase().includes(q)) ||
    (u.email && u.email.toLowerCase().includes(q)) ||
    (u.phone && u.phone.toLowerCase().includes(q))
  ) : users;

  return (
    <section className="admin-page admin-products-page">
      <div className="admin-products-head">
        <h1 className="admin-products-title"><span className="admin-products-title-icon">👥</span>Quản lý người dùng</h1>
        <div className="admin-products-head-actions">
          <input
            type="text"
            className="admin-search-input"
            placeholder="Tìm theo tên, email, SĐT..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="admin-products-table-wrap">
        <table className="admin-products-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Tên</th>
              <th>Email</th>
              <th>Số điện thoại</th>
              <th>Ngày tham gia</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr><td colSpan={7} className="admin-products-empty">{users.length === 0 ? 'Chưa có người dùng' : 'Không tìm thấy kết quả.'}</td></tr>
            ) : (
              filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.phone || '—'}</td>
                  <td>{u.created_at ? new Date(u.created_at).toLocaleDateString('vi-VN') : '—'}</td>
                  <td><span className={u.status === 1 ? 'admin-users-status-ok' : 'admin-users-status-locked'}>{u.status === 1 ? 'Hoạt động' : 'Đã khóa'}</span></td>
                  <td>
                    {u.status === 1 ? (
                      <button type="button" className="admin-products-btn admin-products-btn-delete" disabled={lockingId === u.id} onClick={() => handleLock(u.id)}>Khóa</button>
                    ) : (
                      <button type="button" className="admin-products-btn admin-products-btn-edit" disabled={lockingId === u.id} onClick={() => handleUnlock(u.id)}>Mở khóa</button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default AdminUsers;
