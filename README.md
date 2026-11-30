# Halil Aziz Velioglu — kişisel web sitesi

Derleme adımı olmayan statik site. `index.html` dosyasına çift tıklayınca da açılır; GitHub Pages'e olduğu gibi yüklenebilir.

## Sayfalar
- `index.html` — giriş: fsaverage5 korteksinde simüle dinlenim-durumu fMRI (WebGL) + temsili TMS bobini (yarı saydam sekiz şekli; fareyi takip eder, tıklayınca 20 Hz dizi verir, alttaki ağ cevap verir; boşta sol parietalde durur; manyetik alan çizgileri; "TMS pulse" düğmesi), kısa tanıtım, seçili yayınlar
- `about.html` — biyografi, fotoğraf, pozisyonlar, iletişim
- `research.html` — 4 araştırma teması, araçlar, projeler, tez danışmanlıkları
- `publications.html` — 50 makale + 1 kitap bölümü + 29 sunum; konu filtresi ve arama
- `cv.html` — tam CV; "Print / save as PDF" ile PDF alınır

## Güncelleme
- **Yayın/sunum listesi** CV'den üretilir:
  `python3 tools/build_content.py` (varsayılan kaynak `../VeliogluHA_CV_current.docx`).
  Yeni makale eklenince `tools/build_content.py` içindeki `VENUES` listesine dergi satırı eklenmeli (script sayıyı kontrol eder).
- **Beyin verisi**: `python3 tools/export_brain.py` (FreeSurfer fsaverage5 + Yeo 2011 7-ağ). Normalde tekrar gerekmez.
- **Yedek görsel** (WebGL yoksa): `python3 tools/make_poster.py`.
- **E-posta ve profil bağlantıları**: `assets/js/site.js` başındaki `SITE` ayarları. Profiller (Scholar, ResearchGate, Web of Science, ORCID, GitHub, LinkedIn, X, Instagram) `SITE.profiles` listesinde; adresi boş olan görünmez, adresi yapıştırınca giriş ikonlarında, About kartında ve alt bilgide kendiliğinden çıkar.

## Yayın (GitHub Pages)
Site yayında: https://halilaziz.github.io (repo: https://github.com/halilaziz/halilaziz.github.io, 2026-11-30).

Değişiklik yapmak için bu klasörde dosyayı düzeltip şunu çalıştırın; site ~1 dakikada güncellenir:
```
git add -A && git commit -m "Güncelleme" && git push
```
`.claude/` klasörü `.gitignore` ile dışarıda; gönderilmez. Küçük bir yazı düzeltmesi GitHub'ın web sayfasından da yapılabilir (dosyayı açıp kalem simgesi); o zaman bu klasöre önce `git pull` ile çekin.

## Kaynaklar
- Korteks: FreeSurfer fsaverage5 (pial, inflated, sulc).
- Ağlar: Yeo BTT et al. (2011) J Neurophysiol 106:1125–1165, doi:10.1152/jn.00338.2011.
- Aktivite simülasyondur; gerçek bir veri setinden gelmez (sayfada da yazıyor).
