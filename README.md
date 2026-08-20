# BoralancesBrowser

BoralancesBrowser, `boralances/BoralancesBrowser2` deposu üzerinde geliştirilen, **Electron tabanlı bir masaüstü tarayıcıdır**. Her açık sekme ana süreçte ayrı bir Chromium `WebContentsView` olarak oluşturulur; normal arama sorguları önce yerleşik **BoralancesSearch** sayfasına yönlendirilir.

## Çalıştırma

Önce bağımlılıkları yükleyin, ardından geliştirme modunda Electron’u açın.

```bash
pnpm install
pnpm dev
```

## BoralancesSearch sağlayıcısı

BoralancesSearch varsayılan olarak Tavily’nin yetkili web sonuçlarını kullanır. Anahtar kaynak koda veya Git’e yazılmaz. Geliştirme makinesinde `.env.example` dosyasını `.env` olarak kopyalayıp kendi anahtarınızı girin.

```powershell
Copy-Item .env.example .env
# .env içindeki TAVILY_API_KEY değerini kendi anahtarınızla değiştirin.
```

Tavily kotası veya ağ erişimi kullanılamazsa uygulama otomatik olarak yerleşik geri dönüş sonuçlarına geçer. Üst çubuktaki **Atlas / Google** anahtarı, sonraki sorgunun BoralancesSearch’te mi yoksa özgün Google sonuç sayfasında mı açılacağını değiştirir.

Linux AppImage paketi üretmek için aşağıdaki komutu kullanın.

```bash
pnpm package:linux
```

> Paketleme çıktısı `dist/` klasörüne yazılır. Linux dağıtımında AppImage çalıştırma izni gerekebilir: `chmod +x dist/*.AppImage`.

Windows için NSIS `.exe` kurucusu üretmek üzere aşağıdaki komutu kullanın.

```bash
pnpm package:win
```

> Windows üzerinde geliştirme çalıştırması için `npm install` sonrasında `npm run dev` yeterlidir. Paket üretimi, Windows makinede veya Windows paketleme önkoşulları kurulmuş bir CI ortamında yapılmalıdır.

## Dahil edilen işlevler

| Alan | Davranış |
| --- | --- |
| Sekmeler | Yeni sekme, kapatma, etkinleştirme ve pencere bağlantılarının yeni sekmede açılması. |
| Gezinme | Adres çubuğu, arama sorguları, geri/ileri, yenile ve ana sayfa. |
| Güvenlik sınırı | `contextIsolation`, sandbox ve Node entegrasyonunun devre dışı bırakılması. |
| Ad-blocker | Reklam ve izleyici isteklerini tarayıcı oturumu düzeyinde engelleyen yerleşik ağ filtreleri. |
| BoralancesBrowser kabini | macOS 26 esintili Liquid Glass arayüzü, komut paleti, not alanı, güncel İstanbul hava kartı, tarih/saat, hızlı başlat ve canlı telemetri. |
| Audio player | Kullanıcının seçtiği yerel MP3, WAV, M4A, AAC, OGG veya FLAC dosyaları için oynatma, duraklatma, zaman çizgisi ve ses kontrolü. |

## Kısayollar

| Kısayol | İşlev |
| --- | --- |
| `Ctrl/Cmd + L` | Adres çubuğuna odaklanır. |
| `Ctrl/Cmd + T` | Yeni BoralancesSearch sekmesi açar. |
| `Ctrl/Cmd + K` | Komut paletini açar. |
| `Esc` | Açık kabin panelini kapatır. |
