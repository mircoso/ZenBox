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
```

Ogni modalità si registra con `Zen.register({ id, name, emoji, color, desc, actions, start, resize, update, draw, down, move, up, stop })`:
per aggiungerne una nuova basta un nuovo file in `js/modes/` e un `<script>` in `index.html`.
