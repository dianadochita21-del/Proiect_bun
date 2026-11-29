# GeoFitt – site de prezentare

Site static (HTML5, CSS3, JavaScript vanilla), fără framework-uri și fără pas de build.
Se deschide direct din `index.html` sau se urcă așa cum este pe orice hosting.

## Structură

```
geofitt/
├── server.js                        Server Node.js pentru localhost (fără SQL, persistență JSON)
├── package.json                     Configurare npm start → node server.js
├── data/db.json                     Bază de date JSON creată automat la pornirea serverului
├── index.html                       Acasă
├── despre.html                      Despre noi
├── abonamente.html                  Prețuri și abonamente
├── antrenori.html                   Echipa de antrenori
├── contact.html                     Contact
├── cont.html                        Contul meu (înregistrare & autentificare clienți)
├── politica-confidentialitate.html  Confidențialitate, termeni, cookies (text orientativ)
├── css/style.css                    Toate stilurile (variabile în :root)
├── admin.html                       Platformă de administrare (fără link direct în site)
├── css/admin.css                    Stilurile platformei de administrare
├── js/store.js                      Date comune + algoritmii A–I + sincronizare server/localStorage
├── js/admin.js                      Logica panoului de administrare
├── js/client-auth.js                Logica paginii de cont client (cont.html)
├── js/main.js                       Toate animațiile și interacțiunile
├── database/
│   ├── 01_schema.sql                Baza de date MySQL (10 tabele, view-uri, triggere, proceduri)
│   ├── 02_seed.sql                  Date inițiale de demonstrație (relative la CURDATE())
│   ├── 03_queries_test.sql          Interogări de verificare și teste pentru Regula 7
│   └── diagrama-bd.html             Diagramă vizuală ER și documentație interactivă
└── images/
    ├── favicon.svg
    ├── hero/        hero-alergare.mp4 (video hero), hero-alergare-poster.jpg, hero-alergare.jpg (og:image)
    ├── antrenori/   antrenor-1.jpg … antrenor-6.jpg (placeholder-e)
    ├── facilitati/  forta-zona.jpg, cardio-zona.jpg, functional-zona.jpg, clase-grup.jpg, vestiar-sauna.jpg
    └── galerie/     sala-panoramica.jpg, detaliu-gantere.jpg, antrenament-echipa.jpg
```

Header-ul și footer-ul sunt identice în toate paginile. O modificare făcută acolo
(telefon, adresă, program, social media) trebuie repetată în **fiecare** fișier `.html`.
Cel mai rapid: „Find & Replace in Files” în editor (ex. VS Code, `Ctrl+Shift+H`).

## Ce este placeholder și unde se modifică

| Ce | Unde | Cum îl găsești |
|---|---|---|
| **Prețuri** | `abonamente.html` (cardurile de preț) și `index.html` (preview) | caută `PREȚ DE VERIFICAT`. Schimbă **atât** numărul afișat, **cât și** atributul `data-monthly="…"` și `data-billing-note="…"` din același card |
| **Reducerea anuală (20%)** | `js/main.js`, funcția `initPricingToggle` | constanta `DISCOUNT = 0.2`; actualizează și textele „-20%” din `abonamente.html` |
| **Beneficii planuri, tabel comparativ, FAQ** | `abonamente.html` | caută `RĂSPUNSURI DE VERIFICAT` pentru FAQ |
| **Adresă** | footer (toate paginile) + `contact.html` | caută `Strada [Nume]` |
| **Telefon** | footer (toate paginile) + `contact.html` | caută `07xx xxx xxx` (textul afișat) și `+40700000000` (linkul `tel:`) |
| **WhatsApp** | `contact.html` | caută `wa.me/40700000000` (format internațional, fără `+`) |
| **Email** | footer + `contact.html` + `politica-confidentialitate.html` | caută `contact@geofitt.ro` |
| **Program de funcționare** | footer (toate paginile) + `contact.html` | caută `PROGRAM DE VERIFICAT`. În `contact.html` schimbă și `data-weekdays` / `data-weekend` (din ele se calculează „Deschis acum”) |
| **Antrenori** (nume, rol, biografie, certificări, citat, tag-uri) | `antrenori.html` (6 carduri) și `index.html` (3 carduri) | caută `class="card trainer"`. Toate numele și certificările actuale sunt **fictive** |
| **Categoria de filtrare a unui antrenor** | `antrenori.html` | atributul `data-cat="forta cardio"` (valori: `forta`, `cardio`, `yoga`, `nutritie`, `recuperare`, separate prin spațiu) |
| **Pozele antrenorilor** | `images/antrenori/` | acum sunt portrete generate cu AI; suprascrie `antrenor-1.jpg` … `antrenor-6.jpg` cu poze reale (portret, 800×1000 px). Dacă un fișier lipsește, apare automat un fundal cu inițialele |
| **Social media** | header mobil + footer (toate paginile), cardurile antrenorilor | caută `SOCIAL MEDIA` și înlocuiește `href="#"` |
| **Hartă Google** | `contact.html` | caută `HARTĂ`; pune în `src` adresa din Google Maps → Distribuie → Încorporează o hartă |
| **Statistici** (1200+ membri, 15 antrenori, 12 ani) | `index.html` | atributele `data-count="…"` și textul din interior |
| **Istoric** (2014 / 2017 / 2020 / 2024) | `despre.html` | elementele `timeline__item` |
| **Recenzii** | `index.html` | caută `NUME PLACEHOLDER` |
| **Formular de contact** | `contact.html` (`action`) + `js/main.js` | conectat la **FormSubmit.co** către `diana.dochita21@gmail.com` cu confirmare automată (`_autoresponse`) către client. La prima trimitere trebuie confirmat emailul de activare primit de la FormSubmit |
| **Texte juridice** | `politica-confidentialitate.html` | text orientativ, de înlocuit cu documentele finale |
| **Open Graph** | `<head>` în fiecare pagină | la publicare pune URL absolut la `og:image` și adaugă `og:url` |
| **Favicon** | `images/favicon.svg` | înlocuiește fișierul |

### Chatul de ajutor (dreapta jos)

Butonul rotund din colțul din dreapta jos deschide o fereastră cu întrebări și răspunsuri. **Nu este un chat live**: răspunsurile sunt predefinite, iar la întrebări necunoscute vizitatorul este trimis la pagina Contact.

- Întrebările, răspunsurile și linkurile se schimbă într-un singur loc: lista `CHAT_QA` din `js/main.js` (secțiunea „7i. Chat de ajutor”). Chatul apare automat pe toate paginile.
- `q` = întrebarea afișată pe buton, `a` = răspunsul, `link` = pagina recomandată și textul linkului, `chei` = cuvinte (fără diacritice) după care este recunoscută o întrebare scrisă de vizitator.
- Mascota chatului (roboțelul cu mușchi) este `images/chat-robot.jpg`, o ilustrație generată cu AI, pătrată, 240×240 px. O poți înlocui cu altă imagine pătrată, păstrând numele fișierului.
- Răspunsurile repetă programul și prețurile din site. Dacă le schimbi în pagini, schimbă-le și aici (caută `RĂSPUNSURI DE VERIFICAT`).

## Imagini

Imaginile din `hero/`, `facilitati/` și `galerie/` sunt **ilustrații generate cu AI**, nu
fotografii ale sălii GeoFitt. Pot fi folosite ca material provizoriu, dar pentru site-ul
final recomandăm fotografii reale. Păstrează aceleași nume de fișiere și nu trebuie
modificat nimic în cod. Dimensiuni recomandate: hero 1920×1080 px, restul ~1280 px lățime,
JPG comprimat (sub 250 KB).

### Video-uri

Fundalurile hero și două cadre din secțiuni sunt clipuri video în buclă, fără sunet
(sursa: Mixkit, licență gratuită – verifică termenii pe mixkit.co/license înainte de publicare):

| Fișier (`images/…`) | Unde apare |
|---|---|
| `hero/hero-alergare.mp4` | Acasă – hero |
| `facilitati/forta-gantere.mp4` | Acasă – „Nu e doar o sală” |
| `hero/hero-despre.mp4` | Despre – hero |
| `galerie/antrenament-franghii.mp4` | Despre – „Ce ne diferențiază” |
| `hero/hero-abonamente.mp4` | Abonamente – hero |
| `hero/hero-antrenori.mp4` | Antrenori – hero |
| `hero/hero-contact.mp4` | Contact – hero |

În plus, folderul `images/video/` conține clipurile din secțiuni (aceeași sursă și licență):

| Fișier (`images/video/…`) | Unde apare |
|---|---|
| `reel-pilates`, `reel-forta`, `reel-yoga`, `reel-focus`, `reel-mobilitate`, `reel-functional` (.mp4) | Acasă – banda „Așa arată o zi la noi”; primele trei și în galeria din Despre |
| `cardio-banda.mp4`, `clase-pilates.mp4` | Acasă – plăcile video din „Facilități” |
| `cta-studio.mp4` | fundalul blocului CTA, pe toate paginile |
| `band-clasa.mp4` | Despre – banda „Mișcarea e limbajul nostru” |
| `band-studio.mp4` | Abonamente – banda „Tot ce ai nevoie” |
| `band-instructor.mp4` | Antrenori – banda „Cineva care te vede cu adevărat” |
| `band-yoga.mp4` | Contact – banda „Prima ședință e din partea noastră” |

Clipurile filmate în alte săli sunt **material ilustrativ**; ideal, înlocuiește-le cu
filmări reale din GeoFitt (aceleași nume de fișiere, nimic de schimbat în cod).

Fiecare are alături un `…-poster.jpg` (cadrul afișat până pornește clipul). Pentru alt
clip, suprascrie ambele fișiere. Recomandat: MP4 H.264, 1280×720, 5–10 secunde, sub 2 MB,
fără pistă audio. Clipurile rulează doar cât sunt pe ecran.

### Pozele antrenorilor

`images/antrenori/antrenor-1.jpg … antrenor-6.jpg` sunt **portrete ilustrative generate cu
AI – nu sunt persoane reale**. Împreună cu numele și biografiile fictive, trebuie înlocuite
cu datele și fotografiile reale ale echipei **înainte de publicare**.

## Culori și fonturi

Paleta (tema luminoasă „blush”: fundal alb-roz, text prună închis, accent roz/corai/lila) se schimbă din `css/style.css`,
blocul `:root` (`--accent`, `--accent-2`, `--accent-3` și gradientul `--grad`). Logo-ul SVG are
culoarea scrisă direct în HTML: caută `#FF6FA8` în fișierele `.html` și în `images/favicon.svg`.
Stilurile temei și animațiile suplimentare sunt în secțiunile „14c” și „14d” din `style.css`.
Dacă schimbi accentul, actualizează și `--accent-rgb` (aceeași culoare, în format R, G, B).
Fonturile (Space Grotesk, Inter și Playfair Display italic pentru cuvintele accentuate) se încarcă de la Google Fonts din `<head>`.

## Testare

1. **Browser:** dublu-click pe `index.html`. Alternativ, cu server local:
   `python3 -m http.server 8000` în folderul `geofitt/`, apoi `http://localhost:8000`.
2. **Mobil:** în Chrome/Edge apasă `F12` → iconița de telefon (`Ctrl+Shift+M`) și alege un
   dispozitiv. Verifică meniul hamburger, tabelele (se glisează orizontal) și formularul.
   Cursorul personalizat, tilt-ul și butoanele magnetice sunt dezactivate pe touch.
3. **Reduced motion:** în DevTools → `Ctrl+Shift+P` → „Show Rendering” →
   „Emulate CSS media feature prefers-reduced-motion: reduce”. Preloader-ul, parallax-ul,
   marquee-ul și tranzițiile dispar, iar conținutul apare direct.
4. **Preloader:** animația completă rulează o dată pe sesiune. Ca să o revezi, închide
   tab-ul și deschide din nou site-ul.
5. **Consolă:** `F12` → Console; nu ar trebui să apară erori.

## Pornire pe localhost cu Node.js (fără SQL)

Site-ul include un server Node.js gata configurat (`server.js`), fără dependențe externe (nu necesită `npm install` și nu folosește SQL; datele se salvează automat în `data/db.json`):

```bash
cd geofitt
node server.js
# sau: npm start
```

După pornire, deschide `http://localhost:3000`:
- **Cont client (`cont.html`):** vizitatorii își pot crea cont nou (nume, email, telefon, parolă cu hash `scrypt`), primesc automat cod unic `GF-xxx`, se pot autentifica, își pot activa un abonament și rezerva locuri la clasele de grup. Cont demo: `maria.ionescu@exemplu.ro` / `client2026`.
- **Sincronizare cu `admin.html`:** clienții noi și rezervările apar automat și în `admin.html`, iar modificările din admin se reflectă pe site-ul public.
- **Compatibilitate statică:** paginile continuă să funcționeze și deschise direct (`file://`) prin `localStorage`.

## Publicare

Urcă tot conținutul folderului `geofitt/` în rădăcina hostingului (FTP, cPanel, Netlify,
GitHub Pages etc.). Nu este nevoie de bază de date sau de server special.

## Platforma de administrare (`admin.html`)

Zona de administrare este separată logic de site-ul public și **nu are buton/link direct** din paginile publice.
Se accesează direct deschizând `admin.html` în browser.

- **Autentificare demo:** utilizator `admin`, parolă `geofitt2026` (există și buton de completare rapidă pe ecranul de login).
- **Module implementate:**
  - **Statistici & Panou:** membri activi, abonamente active/expirate/apropiate de expirare, clase programate, locuri ocupate/libere, grad de ocupare și clasa cu cele mai multe înscrieri.
  - **Membri:** adăugare, modificare, ștergere, căutare după cod unic sau nume, sortare, validare unicitate cod.
  - **Abonamente:** definire tipuri (nume, preț, durată > 0), atribuire către membri cu calcul automat al datei de expirare și filtrare după stare (activ, apropiat de expirare ≤ 7 zile, expirat).
  - **Instructori:** evidență instructori și activitățile pe care le pot coordona.
  - **Clase & Program:** creare, modificare, anulare/reactivare, sortare după dată și oră, afișare pe zile și tabel, blocare suprapuneri pentru același instructor (`început1 < sfârșit2 && început2 < sfârșit1`).
  - **Înscrieri:** înscriere și retragere membri, verificând abonament valabil la data clasei, clasă neanulată, duplicat și capacitate maximă.
  - **Algoritmi & Schemă logică:** tab dedicat în `admin.html` cu pseudocod pentru 3 algoritmi și schemă logică SVG pentru înscrierea la clasă.
- **Sincronizare cu site-ul public:** modificările operate în `admin.html` (clase, capacități, anulări, prețuri/tipuri de abonamente) se salvează în `localStorage` (`geofitt_admin_v1`) și se reflectă automat în `antrenori.html#program-clase`, `abonamente.html` și în răspunsurile chatului.

## Baza de date MySQL (`database/`)

Folderul `database/` conține baza de date relațională completă (`geofitt_db`) pentru MySQL 8.0+ / MariaDB 10.6+ (`InnoDB`, `utf8mb4_romanian_ci`):

- **`database/01_schema.sql`** — Creează baza `geofitt_db`, cele **10 tabele normalizate (3NF)** (`tipuri_abonament`, `membri`, `abonamente_membri`, `instructori`, `activitati`, `instructor_activitati`, `clase_programate`, `inscrieri_clase`, `mesaje_contact`, `utilizatori_admin`), **3 view-uri** (`v_abonamente_status`, `v_clase_locuri_libere`, `v_statistici_generale`), **4 triggere** pentru Regula 7 (calcul automat expirare, blocare suprapunere instructor, validare abonament activ/capacitate/clasă anulată) și **5 proceduri stocate** (`sp_cauta_membri`, `sp_atribuie_abonament`, `sp_programeaza_clasa`, `sp_inscrie_membru_la_clasa`, `sp_raport_statistici`).
- **`database/02_seed.sql`** — Populează datele inițiale de demonstrație (relative la `CURDATE()`).
- **`database/03_queries_test.sql`** — Exemple de interogări și teste negative pentru triggere.
- **`database/diagrama-bd.html`** — Diagramă vizuală ER și documentație interactivă (offline).

### Import rapid (CLI, phpMyAdmin sau MySQL Workbench)

```bash
mysql -u root -p < database/01_schema.sql
mysql -u root -p < database/02_seed.sql
mysql -u root -p < database/03_queries_test.sql
```

*(În phpMyAdmin sau MySQL Workbench: importă pe rând `01_schema.sql`, apoi `02_seed.sql`.)*

