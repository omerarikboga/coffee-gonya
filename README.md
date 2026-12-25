# Coffee Gonya — Kafe Web Sitesi ve Yönetim Sistemi

Coffee Gonya için geliştirilmiş modern, mobil uyumlu ve canlı veritabanına bağlı kafe web platformu.

## Özellikler

- **Ana Sayfa:** Hero alanı, öne çıkan ürünler, hakkımızda hikâyesi, neden Coffee Gonya bölümü, müşteri yorumları ve galeri.
- **Dijital Menü ve QR Menü:** 7 kategori, canlı arama, fiyat sıralama, popüler ürün filtresi, ekstra seçenekli ürün detay modalı ve `?masa=5` QR masa desteği.
- **Sepet ve Online Sipariş:** Gel-Al, Paket Servis ve Masadan sipariş desteği, sunucu taraflı fiyat doğrulama, benzersiz sipariş numarası ve sipariş durumu takibi.
- **Masa Rezervasyonu:** Saat dilimi bazlı canlı kapasite kontrolü, çakışma engelleme, rezervasyon sorgulama ve iptal.
- **Müşteri Üyeliği:** E-posta/telefon ile kayıt ve giriş, Google ile giriş, profil düzenleme, şifre değiştirme, geçmiş siparişler ve rezervasyonlar.
- **Yönetim Paneli (`/admin`):** İstatistikler ve 7 günlük ciro grafiği, ürün/kategori CRUD ve görsel yükleme, sipariş ve rezervasyon yönetimi, müşteri yönetimi, yorum onaylama, galeri, gelen mesajlar, QR masa kodu üretimi/indirme ve genel site ayarları.

## Güvenlik ve Veritabanı

- Canlı uygulama **Cloud SQL PostgreSQL** ve **Drizzle ORM** üzerinde çalışır (`database/coffee_gonya.sql` referans şema olarak eklenmiştir).
- Şifreler `scrypt` ile özetlenir, oturum belirteçleri bellekte tutulur ve yönetici rotaları sunucu tarafında doğrulanır.
- İlk kez `/admin` adresini açtığınızda `ADMIN_PASSCODE` ortam değişkeni ayarlı değilse güvenli ilk yönetici kurulum ekranı açılır.

## Ödeme ve Bildirim Notu

- Ödemeler **Kapıda Ödeme** veya **İşletmede Ödeme** olarak çalışır; gerçek sanal POS entegrasyonu bulunmadığı için kart bilgisi alınmaz.
- E-posta/SMS bildirim entegrasyonu bağlı değildir; sipariş ve rezervasyon takibi site içinden numara ve telefon doğrulaması ile yapılır.
