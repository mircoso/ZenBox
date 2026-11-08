# ZenBox

Un gioco anti-stress per browser (anche da telefono) con sei modalità:

| Modalità | Come si gioca |
|---|---|
| 🔵 **Pluriball** | Tocca o trascina per scoppiare le bolle. Le bolle dorate scoppiano quelle vicine a catena. Il foglio si rigenera con nuovi colori. |
| ⛩️ **Giardino zen** | Trascina per rastrellare la sabbia, tocca per posare un sasso con i cerchi attorno. "Liscia la sabbia" ricomincia. |
| 💧 **Gocce musicali** | Tocca per far cadere gocce. Due gocce dello stesso colore si fondono in una più grande e suonano una nota (scala pentatonica). L'ultimo livello esplode in un accordo. |
| 🧪 **Provette** | Travasa i colori finché ogni provetta ne contiene uno solo. Annulla, ricomincia, livelli crescenti (salvati). |
| 🌸 **Respiro** | Tieni premuto mentre inspiri (4s + 2s), lascia mentre espiri (6s). Ogni respiro fatto bene fa sbocciare un fiore (salvati). |
| 🔨 **Rompi tutto** | Tocca piatti, vetri, piastrelle e gemme per mandarli in frantumi. |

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
js/main.js          menu, game loop, canvas e input
js/modes/*.js       una modalità per file
serve.js            server statico per lo sviluppo
lib/                app Flutter: WebView con il gioco + banner AdMob + consenso privacy
android/, ios/      progetti nativi generati da Flutter
test/               test Flutter (controlla che tutti i file del gioco finiscano nell'app)
```

Ogni modalità si registra con `Zen.register({ id, name, emoji, color, desc, actions, start, resize, update, draw, down, move, up, stop, save })`:
`save` (facoltativo) salva i progressi: viene chiamato uscendo dalla modalità e quando la scheda viene nascosta o chiusa.
Per aggiungerne una nuova basta un nuovo file in `js/modes/` e un `<script>` in `index.html`.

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
