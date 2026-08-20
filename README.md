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

## Dahil edilen işlevler

| Alan | Davranış |
| --- | --- |
| Sekmeler | Yeni sekme, kapatma, etkinleştirme ve pencere bağlantılarının yeni sekmede açılması. |
| Gezinme | Adres çubuğu, arama sorguları, geri/ileri, yenile ve ana sayfa. |
| Güvenlik sınırı | `contextIsolation`, sandbox ve Node entegrasyonunun devre dışı bırakılması. |
| BoraSearch kabini | Komut paleti, not alanı, hızlı başlat, canlı telemetri ve tema kontrolleri. |

## Kısayollar

| Kısayol | İşlev |
| --- | --- |
| `Ctrl/Cmd + L` | Adres çubuğuna odaklanır. |
| `Ctrl/Cmd + T` | Yeni BoraSearch sekmesi açar. |
| `Ctrl/Cmd + K` | Komut paletini açar. |
| `Esc` | Açık kabin panelini kapatır. |
