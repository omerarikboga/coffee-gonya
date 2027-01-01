# Coffee Gonya — Kafe Web Sitesi ve Yönetim Sistemi

Coffee Gonya için geliştirilmiş modern, mobil uyumlu ve canlı veritabanına bağlı kafe web platformu.

## VS Code ile Çalıştırma (Yerel Geliştirme)

Harici bir PostgreSQL kurmanız gerekmez. Proje, `embedded-postgres` paketiyle yerel PostgreSQL'i otomatik başlatır, veritabanını oluşturur ve örnek verileri yükler.

**Gereksinim:** Node.js 20+ (npm ile birlikte gelir).

1. Proje klasörünü VS Code'da açın:
   ```powershell
   code C:\Users\ömer\Desktop\kafe\proje
   ```
   Klasörü VS Code içinden **Dosya > Klasör Aç...** ile de açabilirsiniz.
2. Bağımlılıklar `node_modules/` içinde kuruludur. Yeni bir makinede veya bağımlılıklar silindiyse terminalde bir kez çalıştırın:
   ```powershell
   npm install
   ```
   (VS Code: `Ctrl+Shift+P` → **Tasks: Run Task** → **Bağımlılıkları Yükle (npm install)**)
3. **F5** tuşuna basın ve **Coffee Gonya: Geliştirme Sunucusu (Yerel DB)** seçeneğini seçin.
   Alternatif olarak VS Code terminalinde:
   ```powershell
   npm run dev:local
   ```
   (VS Code: **Terminal > Run Task...** → **Geliştirme Sunucusu (Yerel DB)**)
4. Tarayıcıda **http://localhost:3000** adresini açın. Yönetim paneli: **http://localhost:3000/admin**
   İlk çalıştırmada veritabanı hazırlanırken 10-20 saniye sürebilir; sonraki açılışlar hızlıdır.
5. Sunucuyu durdurmak için terminalde `Ctrl+C` basın (VS Code hata ayıklama oturumunu durdurun).

> **Not (Windows):** Node.js kurulumu kullanıcı PATH'ine eklendiyse, VS Code'u bir kez tamamen kapatıp yeniden açın. Proje yolu Türkçe karakter içeriyorsa (ör. `C:\Users\ömer\...`) yerel veritabanı için Windows kısa yolu otomatik kullanılır.

### Faydalı Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run dev:local` | Yerel PostgreSQL + geliştirme sunucusunu başlatır |
| `npm run dev:local -- --reset` | Yerel veritabanını (`.pgdata`) silip sıfırdan kurar |
| `npm test` | Birim testleri çalıştırır |
| `npm run lint` | TypeScript tip kontrolü yapar |
| `npm run build` | Üretim derlemesini `dist/` klasörüne alır |
| `npm run db:seed` | Çalışan bir veritabanına başlangıç verilerini yükler (`SQL_*` ortam değişkenleri gerekir) |

Yerel veritabanı `.pgdata/` klasöründe saklanır (git tarafından yok sayılır). Varsayılanlar: uygulama portu `3000`, PostgreSQL portu `5433`, kullanıcı `postgres`, şifre `postgres`, veritabanı `coffee_gonya_dev`. Değiştirmek için proje kökünde `.env` dosyası oluşturup `.env.example` içindeki değerleri düzenleyebilirsiniz.

## Özellikler

- **Ana Sayfa:** Hero alanı, öne çıkan ürünler, **aktif kampanyalar** bölümü, hakkımızda hikâyesi, neden Coffee Gonya bölümü, müşteri yorumları ve galeri.
- **Dijital Menü ve QR Menü:** 7 kategori, canlı arama, fiyat sıralama, popüler ürün filtresi, ekstra seçenekli ürün detay modalı ve `?masa=5` QR masa desteği.
- **Sepet ve Online Sipariş:** Gel-Al, Paket Servis ve Masadan sipariş desteği, sunucu taraflı fiyat doğrulama, benzersiz sipariş numarası ve sipariş durumu takibi.
- **Masa Rezervasyonu:** Saat dilimi bazlı canlı kapasite kontrolü, çakışma engelleme, rezervasyon sorgulama ve iptal.
- **Müşteri Üyeliği:** E-posta/telefon ile kayıt ve giriş, Google ile giriş, profil düzenleme, şifre değiştirme, geçmiş siparişler ve rezervasyonlar.
- **Kampanya ve Kupon Sistemi:** Ödeme ekranında kampanya veya kupon kodu girilerek indirim uygulanır. Yüzde indirim, sabit tutar indirim, ücretsiz ürün ve ikinci ürüne indirim türleri; başlangıç/bitiş tarihi, geçerli günler, İstanbul saatine göre saat aralığı (Happy Hour, gece yarısını aşan aralıklar dahil), minimum sepet tutarı, toplam kullanım limiti, müşteri başına limit, sadece ilk sipariş, sadece doğum günü (profilden girilen doğum tarihi ile) ve belirli ürün kapsamı desteklenir. Kod girilmediğinde **otomatik uygulanan** kampanyalardan en yüksek indirimli olan uygulanır; kod girilirse yalnızca o kod değerlendirilir. Kişiye özel kuponlar yalnızca tanımlandığı müşteri hesabıyla kullanılabilir; herkese açık olmayan kampanyalar ana sayfada listelenmez ve kodları herkese açık kullanılamaz. Örnek kampanyalar (ilk siparişe %15, 300 TL üzeri 50 TL, ikinci kahvede %50, hafta içi tatlılarda %20, Happy Hour %25, doğum gününe özel ücretsiz latte) veritabanı boşken otomatik yüklenir.
- **Sadakat ve Puan Sistemi:** Giriş yapmış müşteriler, siparişleri **Teslim Edildi** durumuna geçtiğinde (teslimat ücreti, ödül ve kampanya indirimleri hariç tutar üzerinden) otomatik puan kazanır. Müşteri panelindeki **Puan & Ödüller** sekmesinde güncel bakiye, ödül hedefleri, ilerleme durumu ve puan geçmişi görünür. Yeterli puana ulaşan müşteri, tanımlı bir ödülü (sabit indirim veya ücretsiz ürün) sipariş sırasında kullanabilir; kullanılan puan anında düşülür, sipariş iptal edilirse puan iade edilir.
- **Yönetici Paneli (`/admin`):** İstatistikler ve 7 günlük ciro grafiği, ürün/kategori CRUD ve görsel yükleme, sipariş ve rezervasyon yönetimi, müşteri yönetimi, **Sadakat & Puan** sekmesi (puan kazanım oranı ve programın açılıp kapatılması, ödül ekleme/düzenleme/silme/aktifleştirme, müşteri puan bakiyeleri, manuel puan ekleme/düşme, puan kullanım geçmişi), **Kampanya & Kupon** sekmesi (kampanya ekleme/düzenleme/silme/aktif-pasif yapma, kişiye özel kupon üretme ve yönetme, kampanya/kupon kullanım geçmişi), yorum onaylama, galeri, gelen mesajlar, QR masa kodu üretimi/indirme ve genel site ayarları. Yalnızca yönetici hesapları bu panele giriş yapar.
- **Personel Girişi ve Personel Paneli (`/personel`):** Kafe personeli, yönetim panelinden ayrı olan **Personel Girişi** ekranından kendi kullanıcı adı ve şifresiyle giriş yapar. Personel panelinde yalnızca **Siparişler** ve **Rezervasyonlar** bölümleri bulunur ve görüntüleme salt okunurdur. Yönetici panelindeki **Personel Girişi** sekmesinden personel hesabı oluşturulabilir, şifresi sıfırlanabilir veya hesap silinebilir. Personel oturumuyla `/admin` adresine erişilmek istendiğinde kullanıcı `/personel` adresine yönlendirilir. Giriş oturumu sayfa yenilendiğinde korunur.

## Güvenlik ve Veritabanı

- Canlı uygulama **PostgreSQL** ve **Drizzle ORM** üzerinde çalışır (`database/coffee_gonya.sql` referans şema olarak eklenmiştir).
- Şifreler `scrypt` ile özetlenir. Oturum belirteçleri tarayıcıda `localStorage` içinde saklanır (sayfa yenilendiğinde oturum korunur); çıkış yapıldığında silinir. Yönetici ve personel rotaları sunucu tarafında rol bazlı doğrulanır; personel yalnızca sipariş ve rezervasyon görüntüleme uçlarına erişebilir, diğer yönetim uçları (sadakat yönetimi dahil) `403` döner.
- Puan bakiyesi ve ödül kullanımı sunucu tarafında doğrulanır; ödül indirimi ve puan düşümü aynı veritabanı işlemi içinde atomik olarak gerçekleştirilir. Sadakat tabloları (`rewards`, `loyalty_transactions`) ve `users.points` / `orders` indirim kolonları uygulama başlarken `database/coffee_gonya.sql` içindeki migration ile otomatik oluşturulur.
- Kampanya uygunluğu ve indirim tutarı sunucu tarafında hesaplanır; kampanya/kupon kullanım limitleri sipariş oluşturma işlemi içinde yeniden kontrol edilir ve kullanım kaydı aynı transaction'da yazılır. Ödül indirimi önce uygulanır, kampanya indirimi kalan tutarla sınırlandırılır. Sipariş iptal edildiğinde ilgili kampanya/kupon kullanım kaydı `cancelled` yapılarak limitler serbest bırakılır. Kampanya tabloları (`campaigns`, `campaign_products`, `coupons`, `campaign_redemptions`) ve `orders` kampanya kolonları aynı migration dosyasıyla otomatik oluşturulur.
- İlk kez `/admin` adresini açtığınızda `ADMIN_PASSCODE` ortam değişkeni ayarlı değilse güvenli ilk yönetici kurulum ekranı açılır.

## Ödeme ve Bildirim Notu

- Ödemeler **Kapıda Ödeme** veya **İşletmede Ödeme** olarak çalışır; gerçek sanal POS entegrasyonu bulunmadığı için kart bilgisi alınmaz.
- E-posta/SMS bildirim entegrasyonu bağlı değildir; sipariş ve rezervasyon takibi site içinden numara ve telefon doğrulaması ile yapılır.
