# ZenBox

Un gioco anti-stress gratuito e open source per browser (anche da telefono) con dieci modalità.

**Gioca: <https://zenbox.mircoso.com/>** (si può installare come app e funziona offline)

| Modalità | Come si gioca |
|---|---|
| 🔵 **Pluriball** | Tocca o trascina per scoppiare le bolle. Le bolle dorate scoppiano quelle vicine a catena. Il foglio si rigenera con nuovi colori. |
| ⛩️ **Giardino zen** | Trascina per rastrellare la sabbia, tocca per posare un sasso con i cerchi attorno. "Liscia la sabbia" ricomincia. |
| 💧 **Gocce musicali** | Tocca per creare gocce, trascinale e lanciale. Due gocce dello stesso colore si fondono in una più grande e suonano una nota (scala pentatonica). Se le lanci troppo forte possono rompersi, e quelle grandi sono instabili: tremano e si spezzano, a meno di fonderle in tempo. Con due tocchi su una goccia la fai scoppiare. L'ultimo livello esplode in un accordo. |
| 🧪 **Provette** | Travasa i colori finché ogni provetta ne contiene uno solo. 20 livelli di difficoltà crescente (salvati): fino a 8 colori e 6 strati, con livelli speciali a strati coperti o con una sola provetta vuota. Ogni schema è casuale e sempre risolvibile; dopo il 20 tornano i più difficili. |
| 🌸 **Respiro** | Tieni premuto mentre inspiri (4s + 2s), lascia mentre espiri (6s). Ogni respiro fatto bene fa sbocciare un fiore (salvati). |
| 🔨 **Rompi tutto** | Tocca gli oggetti per mandarli in frantumi. Casse e rocce resistono a più colpi; ghiaccio e cristalli si riparano se smetti di colpirli. |
| 🌀 **Mandala** | Disegna con il dito: ogni segno si ripete a specchio attorno al centro. Puoi cambiare petali e colori e, nella versione web, salvare l'immagine. |
| 🧼 **Taglia il sapone** | Passa il dito sulla saponetta per affettarla: le fette piccole cadono e si sbriciolano, poi ne arriva un'altra. |
| 🐟 **Stagno** | Tocca per dare da mangiare alle carpe, tieni premuto per farti seguire. Mangiando crescono e ne arrivano di nuove (salvate). C'è anche la notte con le lucciole. |
| 🧱 **Torre** | Livelli dispari: impila i blocchi fino alla bandiera. Livelli pari: lancia la pallina in tre canestri a distanze diverse, sempre più lontani. "Senza fine" è solo torre, con record salvato. |

Tutti i suoni sono sintetizzati con Web Audio (nessun file audio); sui telefoni Android c'è anche la vibrazione.
Suono e vibrazione si possono disattivare dal menu.

## Avvio

Non servono dipendenze né build. Avvia il server locale incluso (serve solo Node.js):

```bash
node serve.js
```

Poi apri http://localhost:5173. Per provarlo sul telefono, apri `http://<ip-del-pc>:5173` dalla stessa rete Wi-Fi.

## Struttura

```
index.html          menu e schermata di gioco
css/style.css       stile (chiaro/scuro automatico)
js/core.js          impostazioni, audio sintetizzato, vibrazione, utilità
js/i18n.js          testi in inglese (nel codice sono in italiano)
js/main.js          menu, game loop, canvas e input
js/modes/*.js       una modalità per file
js/pwa.js           solo web: funzionamento offline, bottoni "Installa" e donazione, link a piè di pagina
js/ads.js           solo web: banner AdSense nel menu (spento finché AD_SLOT è vuoto)
sw.js               service worker (copia offline)
manifest.webmanifest, icon.svg, icons/   dati e icone per l'installazione
privacy/, 404.html, _headers, robots.txt pagine e intestazioni del sito
sitemap.xml, google*.html, BingSiteAuth.xml, 7e4377b2e72dbd528cda31521c67b380.txt
                    motori di ricerca: mappa e verifiche di Google, Bing e IndexNow (non vanno tolti)
tools/build-web.js  prepara dist/, la cartella pubblicata sul web
serve.js            server statico per lo sviluppo
lib/                app Flutter: WebView con il gioco + banner AdMob + consenso privacy
android/, ios/      progetti nativi generati da Flutter
test/               test Flutter (controlla che tutti i file del gioco finiscano nell'app)
```

Ogni modalità si registra con `Zen.register({ id, name, emoji, color, desc, actions, start, resize, update, draw, down, move, up, stop, save })`:
`save` (facoltativo) salva i progressi: viene chiamato uscendo dalla modalità e quando la scheda viene nascosta o chiusa.
Per aggiungerne una nuova basta un nuovo file in `js/modes/`, un `<script>` in `index.html` e una voce in `ASSETS` di `sw.js`
(se la dimentichi, `tools/build-web.js` si ferma e te lo segnala).

**Lingue:** i testi si scrivono in italiano dentro `Zen.t('…')` e si traducono in `js/i18n.js`; se manca una traduzione la build si ferma.
Sul web `/` è in italiano e `/en/`, generata dalla build, è in inglese. Le app seguono la lingua del telefono.

## Versione web (PWA)

```bash
node tools/build-web.js
```

Crea `dist/` con i soli file del gioco, senza il progetto Flutter. Per provarla: `node serve.js dist`
(il server locale non applica `_headers`).

Installazione: bottone "Installa" nel menu. Chrome ed Edge aprono la loro finestra; dove non è possibile (iPhone, iPad, altri
browser) il gioco mostra i passi da seguire. Sul telefono c'è anche un avviso in cima al menu, che si può chiudere.

### Pubblicazione su Cloudflare Pages

Da fare una volta sola nella dashboard di Cloudflare, creando un progetto **Pages** collegato al repository GitHub:

| Impostazione | Valore |
|---|---|
| Ramo di produzione | `main` |
| Comando di build | `node tools/build-web.js` |
| Cartella di output | `dist` |
| Dominio personalizzato | `zenbox.mircoso.com` |

Il dominio è già su Cloudflare, quindi il record DNS e il certificato vengono creati da soli. Poi ogni push su `main`
aggiorna il sito, e chi ha installato il gioco riceve la nuova versione alla prima apertura con la rete.

### Visite (GoatCounter)

Le visite si vedono su <https://zenbox.goatcounter.com>. Lo script viene aggiunto da `tools/build-web.js` solo alle pagine
del sito: le app usano lo stesso `index.html` e non contano nulla. I due indirizzi che usa sono permessi in `_headers`.
In locale non conta; per escludere il proprio browser basta aprire una volta `https://zenbox.mircoso.com/#toggle-goatcounter`.

### Pubblicità sul web (AdSense)

Il codice è pronto ma spento: finché `AD_SLOT` in [js/ads.js](js/ads.js) è vuoto, il sito non carica nulla da Google.
Il banner sta solo nel menu, perché durante il gioco i tocchi continui causerebbero clic involontari. Per accenderlo, in quest'ordine:

1. In AdSense (account `pub-5549664777890806`) aggiungi il sito `mircoso.com`: Google approva il dominio principale, non il sottodominio.
2. Pubblica `https://mircoso.com/ads.txt` con la riga `google.com, pub-5549664777890806, DIRECT, f08c47fec0942fa0` e attendi l'approvazione.
3. In **Privacy e messaggi** pubblica il messaggio GDPR per il sito. Va fatto prima di accendere gli annunci.
4. Lascia spenti gli **annunci automatici** per `zenbox.mircoso.com`: potrebbero comparire sopra il gioco.
5. Crea un'unità **display** e copia il suo numero in `AD_SLOT`, poi aggiorna la data nella pagina privacy e fai il push.

Con `AD_SLOT` compilato, `tools/build-web.js` cambia da solo i testi della pagina privacy (blocchi `ads:on` e `ads:off`) e
allenta la Content-Security-Policy, che AdSense richiede più permissiva.

## App per Android e iOS

L'app è un guscio Flutter: [lib/main.dart](lib/main.dart) apre `index.html` (con `css/` e `js/`, inclusi come asset
Flutter in `pubspec.yaml`) in una WebView e mette sotto un banner AdMob. Il gioco resta uno solo: si modifica il web
e si ricompila l'app.

Il gioco comunica con l'app tramite il canale JavaScript `ZenNative` (`Zen.native(type, data)` in `js/core.js`):

| Messaggio | Cosa fa l'app |
|---|---|
| `vibrate` | trasforma il pattern di `navigator.vibrate` in feedback aptico nativo (anche su iPhone) |
| `privacy` | apre le opzioni di consenso pubblicitario (bottone "🔒 Privacy" nel menu, visibile solo se richiesto) |

Il tasto Indietro di Android torna dal gioco al menu (usa la cronologia della pagina) e dal menu chiude l'app.

### Strumenti

- Flutter SDK (installato in `C:\Users\Mirco\develop\flutter`; aggiungi `C:\Users\Mirco\develop\flutter\bin` al PATH)
- JDK 17 e Android SDK: già configurati con `flutter config --jdk-dir/--android-sdk`
- Per iOS: un Mac con Xcode

```bash
flutter test
```

```bash
flutter run
```

```bash
flutter build appbundle
```

### Prima della pubblicazione

1. **AdMob** (account `pub-5549664777890806`): crea le app "ZenBox" Android e iOS e un banner per ciascuna.
   Sostituisci gli ID di prova di Google in [lib/ad_config.dart](lib/ad_config.dart),
   `android/app/src/main/AndroidManifest.xml` e `ios/Runner/Info.plist` (cerca `TODO(store)`).
   Finché gli ID veri mancano, anche le build release mostrano annunci di prova.
2. **Consenso privacy**: in AdMob → Privacy e messaggi crea il messaggio GDPR (e quello IDFA per iOS).
   Senza, agli utenti europei non vengono mostrati annunci.
3. **Firma Android**: crea la chiave di caricamento (una volta sola, conservala con la password fuori dal repo):

   ```bash
   keytool -genkey -v -keystore C:\Users\Mirco\keys\zenbox-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   ```

   poi crea `android/key.properties` (ignorato da git):

   ```
   storeFile=C:/Users/Mirco/keys/zenbox-upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```

   Su Google Play attiva la firma gestita da Google (Play App Signing): se perdi la chiave di caricamento si può reimpostare.
4. **Google Play Console**: scheda dello store, informativa privacy (URL obbligatorio per le app con pubblicità),
   "Contiene annunci: sì", modulo Sicurezza dei dati (l'SDK AdMob raccoglie ID pubblicitario e dati sul dispositivo),
   classificazione dei contenuti.
5. **App Store**: su un Mac `flutter build ipa`, poi carica con Xcode o Transporter. In App Store Connect compila
   le etichette privacy e il bundle id `com.mircoso.zenbox`.
6. **app-ads.txt**: AdMob chiede di pubblicare `app-ads.txt` sul sito indicato nella scheda dello store.

## Licenza e diritti

Copyright © 2026-2027 [Mirco Solato](https://mircoso.com/).

ZenBox è software libero con licenza **[GNU AGPL v3.0](LICENSE)** o successiva. Puoi usarlo, studiarlo, modificarlo e
condividerlo, anche a scopo commerciale. Se distribuisci una versione modificata o la offri online devi mantenere le note
di copyright e pubblicare i sorgenti con la stessa licenza. Il software è fornito senza garanzie.

- **Nome e icona:** la licenza riguarda il codice e non concede diritti di marchio sul nome "ZenBox". Se pubblichi una versione
  modificata, usa un nome e un'icona diversi, così non viene scambiata per quella ufficiale.
- **App negli store:** le app ufficiali sono distribuite dal titolare del copyright con condizioni proprie, perché includono
  componenti non liberi (Google AdMob).
- **Contributi:** vedi [CONTRIBUTING.md](CONTRIBUTING.md). **Vulnerabilità:** vedi [SECURITY.md](SECURITY.md).
- **Privacy:** <https://zenbox.mircoso.com/privacy/>
