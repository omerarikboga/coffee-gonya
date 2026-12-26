import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { MenuPage } from './pages/MenuPage';
import { AboutPage } from './pages/AboutPage';
import { GalleryPage } from './pages/GalleryPage';
import { ReservationPage } from './pages/ReservationPage';
import { ContactPage } from './pages/ContactPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { AuthPage } from './pages/AuthPage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { StaffPage } from './pages/StaffPage';

function RouterView() {
  const { path } = useApp();

  if (path.startsWith('/personel')) return <StaffPage />;
  if (path.startsWith('/admin')) return <AdminPage />;
  if (path.startsWith('/menu')) return <MenuPage />;
  if (path.startsWith('/hakkimizda') || path.startsWith('/about')) return <AboutPage />;
  if (path.startsWith('/galeri') || path.startsWith('/gallery')) return <GalleryPage />;
  if (path.startsWith('/rezervasyon') || path.startsWith('/reservation')) return <ReservationPage />;
  if (path.startsWith('/iletisim') || path.startsWith('/contact')) return <ContactPage />;
  if (path.startsWith('/sepet') || path.startsWith('/siparis') || path.startsWith('/checkout')) {
    return <CheckoutPage />;
  }
  if (path.startsWith('/giris') || path.startsWith('/login') || path.startsWith('/register')) {
    return <AuthPage />;
  }
  if (path.startsWith('/hesabim') || path.startsWith('/profile')) return <AccountPage />;

  return <HomePage />;
}

export default function App() {
  return (
    <AppProvider>
      <Layout>
        <RouterView />
      </Layout>
    </AppProvider>
  );
}
