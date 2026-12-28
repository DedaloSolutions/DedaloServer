# Funzionalità da portare da Dedalo Express

Dedalo Express viene dismesso in favore di Dedalo Server. Qui sono elencate le funzionalità che aveva e che in Dedalo Server mancano, con i dettagli necessari per realizzarle senza il codice originale.

Il confronto è stato fatto leggendo il codice, il 28/12/2026. Commit esaminati di Dedalo Express: `80216de` (`main`) e `64d63bd` (`test/websocket`, un prototipo di WebSocket). Cronologia, codice e test sono conservati in `dedalo-express.bundle`; per recuperarli: `git clone dedalo-express.bundle`.

## Priorità alta

- [x] **Arresto del server.** `start()` non restituisce nulla e non esiste `close()`. In Express `listen()` restituiva una Promise risolta quando il server era in ascolto, `close()` una Promise risolta alla chiusura, e `native` l'istanza di `http.Server`. Qui vanno chiusi anche HTTPS, WebSocket, reverse client (senza riconnessione) e processi del cluster (che oggi vengono ricreati all'uscita).
- [x] **Handler pubblico.** `handleHTTP(request, response)` è `protected`: renderlo utilizzabile dentro un server HTTP o HTTPS creato dall'esterno.
- [x] **Test.** Non ce ne sono. Express usava Jest, `ts-jest` e `supertest`, con test su rotte, controller, richieste, risposte, CORS e file statici.
- [x] **Controllo della risposta.** In caso di successo lo status è sempre 200 e si può cambiare solo `this.contentType`. Servono:
  - status personalizzato (es. 201, 204)
  - header di risposta, anche con più valori
  - redirect (302 predefinito, status configurabile)

  Proposta: `this.status` e `this.responseHeaders`, in linea con `this.contentType`. Da definire il comportamento via WebSocket, dato che `call()` è condivisa tra i due protocolli.

## Priorità media

- [x] **CORS.** Oggi si configurano solo `domains` e `headers`, per tutto il server. Mancano:
  - `credentials`: invia `Access-Control-Allow-Credentials: true`, solo per origini esplicitamente permesse
  - `maxAge`: secondi di cache della richiesta preflight (`Access-Control-Max-Age`)
  - `methods`: metodi permessi; oggi sono ricavati dagli endpoint esistenti
  - configurazione per singolo endpoint, con un decoratore `@Cors(opzioni)`
- [x] **File statici.** `directories` accetta solo `path` e `url`. Mancano, per ogni cartella:
  - `cacheControl` e `maxAge`: header `Cache-Control: max-age=<secondi>`
  - `mimeTypes`: tipi MIME aggiuntivi, per estensione
  - `defaultFile`: file servito per le cartelle, oggi sempre `index.html`
  - `allowedExtensions`: estensioni consentite, 403 per le altre

  Tipi MIME presenti solo in Express: `.jsonld`, `.yaml`, `.md`, `.apk`.
- [x] **Gestione degli errori.** Mancano:
  - una funzione personalizzata per gestire gli errori; oggi bisogna estendere la classe e ridefinire `formatError`
  - dati aggiuntivi nell'eccezione; oggi è previsto solo `field`, in Express un oggetto libero veniva unito alla risposta
- [x] **Dati della richiesta.** In `this` mancano IP del client, IP in `X-Forwarded-For`, hostname, sottodomini e protocollo (`http` o `https`). `X-Forwarded-For` è falsificabile: va considerato solo dietro un proxy fidato.
- [x] **Parametri ripetuti nella query.** Con `?a=1&a=2` resta solo l'ultimo valore, mentre Express restituiva `['1', '2']`. La forma `a[]=1&a[]=2` funziona già.

## Da valutare

Non ancora portate, tranne quelle spuntate.

- [ ] **Funzioni dopo l'endpoint**, come `@AfterRoute` in Express. `@BeforeRoute` è in parte coperto da `@Middlewares`, che però può solo consentire o rifiutare la richiesta.
- [ ] **Caricamento automatico dei controller** da una cartella. In Express `registerFrom(cartella, filtro)` importava l'export di default dei file `*.controller.ts` e `*.controller.js`.
- [ ] **Risposte `application/x-www-form-urlencoded`.** Il formato è supportato solo in lettura: manca `toBuffer`.

### WebSocket, dal branch `test/websocket`

- [x] **Rilevamento delle connessioni interrotte.** Il server non invia ping: un client sparito senza chiudere la connessione può restare a lungo in `getWebsocket()`. Il `ping` attuale parte solo dal client. Nel prototipo il server inviava un ping di protocollo, chiudeva la connessione senza pong entro 2 secondi e ripeteva 5 secondi dopo ogni pong. La libreria `ws` offre già `ws.ping()` e l'evento `pong`.
- [ ] **Risposta agli eventi.** `emit()` non permette di sapere se il client ha ricevuto l'evento, né di ottenere una risposta. Nel prototipo accettava una callback, con timeout di 50 secondi.
- [ ] **Accettazione della connessione.** Oggi ogni connessione WebSocket viene accettata e i middleware agiscono solo sulle singole richieste. Nel prototipo una funzione `handshake` riceveva i dati iniziali del client e poteva rifiutarlo restituendo `false`.

## Da non portare

Proposta, salvo ripensamenti: router e middleware `(req, res, next)`, rotte senza controller e URL jolly (`*`). Sono un secondo modello di programmazione e si adattano male ai WebSocket.

Nemmeno il protocollo WebSocket scritto a mano nel prototipo: Dedalo Server usa già `ws`, più completa (il prototipo non gestiva messaggi frammentati o divisi in più pacchetti).

## Problema da correggere in Dedalo Server

- [x] **Messaggi degli errori imprevisti esposti al client.** Quando un endpoint lancia un `Error`, il suo messaggio viene inviato con il 500 e può rivelare dettagli interni. Express rispondeva con un generico `Internal Server Error`. Vale per HTTP e WebSocket: `handleHTTP`, `handleWS` e `call`. Conviene anche registrare l'errore originale nel log.
