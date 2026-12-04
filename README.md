# CartaSmart

App Android per la vendita di carta e prodotti monouso a bar e ristoranti: ordini, clienti, fatture d'acquisto, magazzino e listini. I dati restano sul telefono.

## Installazione con Obtainium
1. In Obtainium tocca **Aggiungi app** e incolla l'indirizzo di questo repository.
2. Installa. Ogni nuova versione pubblicata nelle Release arriva come aggiornamento.

## Cosa fa
- **Home**: guadagno del mese (vendite − fatture d'acquisto + provvigioni), nuovo ordine con un tocco sui clienti abituali, clienti da risentire, riepilogo dell'anno con grafico e tabella mese per mese.
- **Ordini**: ordini del mese divisi per giorno, con e senza fattura, provvigione sugli ordini fatturati.
- **Clienti**: schede con risultato (Cliente, Possibile, Riprovare, Zero), zona, indirizzo, referente, note; chiamata, WhatsApp, mappa; storico ordini; unione dei doppioni.
- **Acquisti**: fatture del fornitore con spesa/omaggi, costo merce, vendita collegata (calcolata dagli ordini o scritta a mano), margine e ricarico.
- **Magazzino**: pezzi e valore con i tasti + e −, valore a fine mese; **Listini** del fornitore e per cliente, da cercare e condividere su WhatsApp.
- **Impostazioni**: percentuale di provvigione, backup e import (.json), export Excel.

## Sviluppo
- Il codice dell'app è in `index.html`, `app.js`, `styles.css` (funziona anche nel browser).
- `npm run build` prepara `www/`, `npx cap sync android` lo copia nel progetto Android.
- Ogni push su `main` costruisce l'APK firmato con GitHub Actions e lo pubblica come Release.
- La chiave di firma sta nei secret `KEYSTORE_BASE64` e `KEYSTORE_PASSWORD`.
