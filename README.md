# BoraSearch Electron Browser

BoraSearch, `boralances/BoralancesBrowser2` deposu üzerinde geliştirilen, **Electron tabanlı bir masaüstü tarayıcı kabuğudur**. Görsel kabin standart bir web mockup'ı değildir: her açık sekme ana süreçte ayrı bir Chromium `WebContentsView` olarak oluşturulur ve URL’ler gerçek tarayıcı yüzeyinde yüklenir.

## Çalıştırma

Önce bağımlılıkları yükleyin, ardından geliştirme modunda Electron’u açın.

```bash
pnpm install
pnpm dev
```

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
| Ad-blocker | Ghostery tabanlı EasyList ve izleyici koruması; filtre motoru diskte önbelleğe alınır ve başarısız olursa alan adı tabanlı geri dönüş filtresi devreye girer. |
| BoraSearch kabini | Liquid Glass X arayüzü, komut paleti, not alanı, güncel İstanbul hava kartı, tarih/saat, hızlı başlat ve canlı telemetri. |
| Audio player | Kullanıcının seçtiği yerel MP3, WAV, M4A, AAC, OGG veya FLAC dosyaları için oynatma, duraklatma, zaman çizgisi ve ses kontrolü. |

## Kısayollar

| Kısayol | İşlev |
| --- | --- |
| `Ctrl/Cmd + L` | Adres çubuğuna odaklanır. |
| `Ctrl/Cmd + T` | Yeni BoraSearch sekmesi açar. |
| `Ctrl/Cmd + K` | Komut paletini açar. |
| `Esc` | Açık kabin panelini kapatır. |
