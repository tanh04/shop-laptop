import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';

const Profile = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string }>({});

  useEffect(() => {
    if (!token) {
      navigate('/auth?redirect=/profile');
      return;
    }
    const load = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Không tải được thông tin tài khoản');
        const json = (await res.json()) as { data: { name: string; email: string; phone: string } };
        const d = json.data;
        setName(d.name ?? '');
        setPhone(d.phone ?? '');
        setEmail(d.email ?? '');
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [token, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setError('');
    setSuccess('');

    const nameTrim = name.trim();
    const phoneTrim = phone.trim();
    const err: { name?: string; phone?: string } = {};
    if (!nameTrim) err.name = 'Vui lòng nhập họ tên!';
    if (!phoneTrim) err.phone = 'Vui lòng nhập số điện thoại!';
    if (Object.keys(err).length > 0) {
      setFieldErrors(err);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${apiBaseUrl}/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: nameTrim, phone: phoneTrim })
      });
      const json = (await res.json()) as { message?: string; data?: { name: string; phone: string } };
      if (!res.ok) throw new Error(json.message || 'Cập nhật thất bại');
      setSuccess(json.message || 'Cập nhật thông tin cá nhân thành công.');
      if (json.data) {
        setName(json.data.name ?? nameTrim);
        setPhone(json.data.phone ?? phoneTrim);
      }
      const authUser = localStorage.getItem('auth_user');
      if (authUser) {
        const user = JSON.parse(authUser) as { name?: string; phone?: string };
        user.name = json.data?.name ?? nameTrim;
        user.phone = json.data?.phone ?? phoneTrim;
        localStorage.setItem('auth_user', JSON.stringify(user));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!token) return null;
  if (loading) return <section className="profile-page"><p>Đang tải...</p></section>;

  return (
    <section className="profile-page">
      <h1 className="profile-title">Hồ sơ cá nhân</h1>
      <p className="profile-desc">Xem và chỉnh sửa thông tin cá nhân của bạn</p>

      {error && <p className="profile-error">{error}</p>}
      {success && <p className="profile-success">{success}</p>}

      <form className="profile-form" onSubmit={handleSubmit}>
        <div className="profile-field">
          <label htmlFor="profile-name">Họ tên <span className="required">*</span></label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setFieldErrors((prev) => ({ ...prev, name: undefined })); }}
            placeholder="Nhập họ tên"
          />
          {fieldErrors.name && <span className="profile-field-error">{fieldErrors.name}</span>}
        </div>

        <div className="profile-field">
          <label htmlFor="profile-phone">Số điện thoại <span className="required">*</span></label>
          <input
            id="profile-phone"
            type="tel"
            value={phone}
            onChange={(e) => { setPhone(e.target.value); setFieldErrors((prev) => ({ ...prev, phone: undefined })); }}
            placeholder="Nhập số điện thoại"
          />
          {fieldErrors.phone && <span className="profile-field-error">{fieldErrors.phone}</span>}
        </div>

        <div className="profile-field profile-email-readonly">
          <label>Email</label>
          <span>{email}</span>
          <p className="profile-email-note">Email không thể thay đổi</p>
        </div>

        <button type="submit" className="profile-submit" disabled={saving}>
          {saving ? 'Đang lưu...' : 'Lưu'}
        </button>
      </form>
    </section>
  );
};

export default Profile;
