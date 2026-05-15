import { Route, Routes, useLocation } from 'react-router-dom';
import Header from './components/Header';
import AdminLayout from './components/AdminLayout';
import Home from './pages/Home';
import About from './pages/About';
import Auth from './pages/Auth';
import VerifyEmail from './pages/VerifyEmail';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import CheckoutReturn from './pages/CheckoutReturn';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import Profile from './pages/Profile';
import AdminStatistics from './pages/AdminStatistics';
import AdminProducts from './pages/AdminProducts';
import AdminProductForm from './pages/AdminProductForm';
import AdminOrders from './pages/AdminOrders';
import AdminOrderDetail from './pages/AdminOrderDetail';
import AdminUsers from './pages/AdminUsers';
import AdminVouchers from './pages/AdminVouchers';
import AdminBrands from './pages/AdminBrands';
import AdminBanners from './pages/AdminBanners';
import Chatbot from './components/Chatbot';

const App = () => {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  return (
    <div className={isAdminRoute ? 'admin-app' : 'app-shell'}>
      {!isAdminRoute && <Header />}
      <main className={isAdminRoute ? 'admin-main-outer' : ''}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminStatistics />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/new" element={<AdminProductForm />} />
            <Route path="products/:id/edit" element={<AdminProductForm />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="orders/:id" element={<AdminOrderDetail />} />
            <Route path="vouchers" element={<AdminVouchers />} />
            <Route path="brands" element={<AdminBrands />} />
            <Route path="banners" element={<AdminBanners />} />
            <Route path="users" element={<AdminUsers />} />
          </Route>
          <Route path="/" element={<Home />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/checkout/return" element={<CheckoutReturn />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/about" element={<About />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
        </Routes>
      </main>
      {!isAdminRoute && location.pathname === '/' && <Chatbot />}
    </div>
  );
};

export default App;
