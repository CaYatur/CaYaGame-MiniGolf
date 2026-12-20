**Türkçe** · [English](README.en.md) · Oyuncu tanıtımı: [ABOUT.tr.md](ABOUT.tr.md) · [ABOUT.en.md](ABOUT.en.md)

# Mini Golf

Dört temalı parkurda 36 delik. Topu sapan gibi geri çekip bırak; duvarlardan sektir, köprüden geçir, yel değirmeninin kanatları arasından kaçır, ışınlayıcıyla parkurun öbür ucuna yolla. Tek başına, bilgisayar rakiplere karşı, aynı cihazda arkadaşlarınla sırayla ya da çevrimiçi odalarda oyna.

![Parkurlar](docs/parkurlar.png)

## Öne çıkanlar

- **4 parkur, 36 delik:** Çayır (ahşap korkuluklar, dere köprüsü, yel değirmeni), Kumsal (kum havuzları, iskele, yengeç, batık gemi tüneli), Kale (hendek, kale kapısı, dönen kılıçlar, zindan tüneli, taht değirmeni) ve Neon (ışınlayıcılar, çarpma topları, buz pisti, hızlandırıcılar, kara delik).
- **Gerçekçi fizik:** sabit adımlı ve belirlenimci. Sürtünme, eğimler, seken duvarlar, kenardan dönen top, kum, buz, su ve boşluk cezası, hareketli engeller (yel değirmeni, dönen kol, kayan kapı), köprüler, tüneller ve ışınlayıcılar.
- **Her delik çözülebilir:** bir çözücü her deliği par içinde bitiren bir vuruş dizisi bulur; testler bu çözümleri yeniden oynar. Par değerleri bilgisayar oyuncuyla ayarlandı.
- **Kipler:** 9 delik, 18 delik, 36 deliklik büyük tur, herkes için aynı günlük meydan okuma, sınırsız vuruşlu antrenman.
- **Rakipler:** üç zorlukta bilgisayar oyuncu (gerçek fizikle yüzlerce vuruşu dener, zorluğa göre eli titrer), aynı cihazda en çok 6 kişi sırayla.
- **Çevrimiçi:** en çok 6 oyuncu, sırayla vuruş, 60 saniyelik vuruş süresi, tezahürat, sonradan gelenler izler. Oda sahibi ayrılırsa maç sıradaki oyuncuda kaldığı yerden sürer.
- **Skor kartı** (birdie, kartal, tek vuruş işaretleriyle), her deliğin **tekrarı** (1×, 2×, 4×) ve her parkurdaki en iyi turunun tekrarı.
- **16 başarım, 6 skor tablosu**, 10 top rengi (bazıları başarımlarla açılır). Girişliyken ilerleme hesaba kaydedilir.
- **Görsel:** temaya göre süslenen çevre (ağaçlar, palmiyeler, meşaleler, yıldızlar), dalgalanan su, dönen değirmen kanatları, rüzgârda dalgalanan bayrak, top izi, konfeti ve sıçrama parçacıkları. Telefon dikey tutulunca parkur 90 derece döner.
- **Erişilebilirlik:** üç ayarlı nişan çizgisi, hareketi azaltma, titreşim ayarı, Türkçe ve İngilizce (eksik çeviride İngilizce).

## Denetimler

| | Fare / dokunmatik | Klavye |
|---|---|---|
| Nişan ve güç | Herhangi bir yerden geri çek | ← → yön (Shift ile ince), ↑ ↓ güç |
| Vur | Bırak | Boşluk / Enter |
| Vazgeç | Topun yanına geri getir | |
| Skor kartı | ▦ düğmesi | C |
| Duraklat | ❚❚ düğmesi | Esc |

## Geliştiriciler için

Oyun bağımlılıksız, derlemesiz statik dosyalardır: `index.html`, `js/`, `css/`, `locales/`, `assets/`. game.cayadev.com'da SDK sitenin kendisinden gelir (`/sdk/v1/cayagame.js`).

**Yerelde çalıştırma**

1. GameCaYaDev-System deposundaki `public/sdk/v1/cayagame.js` dosyasını bu deponun `sdk/v1/` klasörüne kopyala (klasör `.gitignore`'da, depoya girmez).
2. Depo kökünü herhangi bir yerel sunucuyla aç: `npx serve .` ya da `python -m http.server`.
3. Çok oyunculuyu denemek için oyunu iki sekmede aç ve ikisinde de **Çevrimiçi oyna** de: SDK aynı tarayıcının sekmeleri arasında oda kurar.

SDK yoksa oyun kendi küçük yedeğiyle (`js/offline.js`) yalnız tek oyunculu açılır.

**Testler** (Node 20+):

```
npm test
```

Fizik (sürtünme, sekme, kum, buz, eğim, su, delik, kenardan dönme, ışınlayıcı, tünel, değirmen, dönen kol, çarpma topu, sahadan kaçmama), her deliğin yerleşimi ve kayıtlı çözümle par içinde bitirilmesi, maç kuralları, bilgisayar oyuncu, çevrimiçi katman (sahte oda sunucusuyla sıra, süre aşımı, host devri, geç katılma), çeviriler ve `cayagame.json` denetlenir; sayfa akışı sahte bir tarayıcıda oynanır (bir parkur baştan sona). `sdk/v1/cayagame.js` varsa gerçek SDK ile iki sekmelik çevrimiçi deneme de çalışır. `GAMECAYADEV_PATH` ortam değişkeni GameCaYaDev-System klasörünü gösterirse `cayagame.json` sitenin kendi denetleyicisinden de geçirilir.

**Araçlar**

| Komut | İş |
|---|---|
| `npm run solve` | Her deliğin çözümünü bulur, `js/solutions.js`'e yazar |
| `npm run par` | Delikleri bilgisayar oyuncuyla oynatıp par için ortalama verir |
| `npm run shot` | Tarayıcısız, oyunun kendi çizicisiyle bütün deliklerin önizlemesini `out/` altına çizer |
| `npm run art` | Simge, kapak ve varsayılan profil resmini üretir |

**Yapı**

| Dosya | İş |
|---|---|
| `js/physics.js` | Fizik motoru: sabit adım, çarpışma, yüzeyler, hareketli engeller, portallar |
| `js/courses.js` | Parkurlar ve delikler |
| `js/match.js` | Maç kuralları: sıra, ceza, vuruş sınırı, skor |
| `js/ai.js` | Bilgisayar oyuncu ve uzaklık haritası |
| `js/net.js` | Çevrimiçi oda: host yetkili sıra yönetimi, host devri |
| `js/render.js` | Canvas çizimi, temalar, parçacıklar |
| `js/audio.js` | Web Audio ile üretilen sesler |
| `js/input.js` | Sapan nişanı, klavye |
| `js/main.js` | Menüler, oyun akışı, kayıt, başarımlar, tekrar |

## Lisans

MIT. Copyright (c) 2026 Çağan Turgut (CaYaDev). Geist yazı tipi SIL Open Font License 1.1 ile (`assets/fonts/OFL-Geist.txt`).
