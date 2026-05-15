type Props = { title: string };

const AdminPlaceholder = ({ title }: Props) => (
  <section className="admin-page">
    <h1 className="admin-title">{title}</h1>
    <p className="admin-loading">Trang đang được phát triển.</p>
  </section>
);

export default AdminPlaceholder;
