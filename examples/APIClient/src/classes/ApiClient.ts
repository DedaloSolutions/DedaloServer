import { RestException } from './RestException';
import { WebsocketData } from '../interfaces/WebsocketData';
import { WebsocketResponse } from '../interfaces/WebsocketResponse';
import { ApiClientOptions } from '../interfaces/ApiClientOptions';
import Formatter from '../interfaces/Formatter';

// Errori
export const timeoutError = new RestException('Timeout error', 500);
export const closedWebsocketError = new RestException('The websocket is closed', 500);
export const cannotSerializeError = new RestException('Impossible to serialize', 500);
export const unknownError = new RestException('Unknown error', 500);


export abstract class ApiClient {
  protected readonly useSecureConnection: boolean;                           // Indica se usare una connessione sicura (https, wss) o meno (http, ws)
  protected readonly domain: string;                                         // Indica il dominio da utilizzare per la connessione
  protected readonly prefixApi: string = '/';                                // Indica il prefisso da aggiungere alle richieste API
  protected contentType: string = 'application/json';                        // Indica che tipo di protocollo seguire
  
  private readonly log: boolean = true;                                      // Indica se stampare dei messaggi informativi a console
  private readonly reconnectTimeout: number = 5;                             // Indica il numero di secondi da attendere prima di tentare una nuova connessione,
  private readonly trashMessageTimeout: number = 10000;                      // Indica il numero di ms da attendere prima di sollevare un'eccezione timeout
  private readonly websocketBoundary: Buffer = Buffer.from('\r\n');          // Indica il divisore da utilizzare per dividere header da contenuto; Dev'essere congruente al server
  private readonly websocketContentType: string = 'application/json';        // Indica il protocollo da utilizzare per gli header
  
  // Tutti i formattatori disponibili
  protected readonly formatters: { [contentType: string]: Formatter }  = {
    'application/json': {
      fromBuffer: (value) => {
        return JSON.parse(value.toString());
      },
      toBuffer: (value: any) => {
        return Buffer.from(JSON.stringify(value));
      }
    },
  }

  private wsConnected: boolean = false;                                      // Indica se il websocket è connesso o meno
  private wsClosed: boolean = false;                                         // Indica se il websocket è chiuso definitivamente, ovvero se la classe è stata decostruita
  private wsFirstAttempt: boolean = false;                                   // Indica se il primo tentativo di connessione al websocket è stato fatto
  private wsMessages: Array<WebsocketData> = [];                             // Contiene tutti i messaggi inviati dal websocket in attesa di una risposta n caso la precedente non sia stata conclusa con successo
  private callbacks: { [event: string]: Array<(data: any, event: string) => void> } = {}

  /**
   * Costruttore della classe ApiClient
   * @param options Le opzioni per la connessione del client
   * @param useSecureConnection Indica se usare una connessione sicura (https, wss) o meno (http, ws)
   * @param domain Indica il dominio da utilizzare per la connessione
   * @param prefixApi Indica il prefisso da aggiungere alle richieste API
   * @param contentType Indica che tipo di protocollo seguire; dev'essere coerente con le API
   */
  constructor(options: ApiClientOptions) {
    this.useSecureConnection = options.useSecureConnection;
    this.domain = options.domain;
    this.prefixApi = (options.prefixApi == undefined) ? this.prefixApi : options.prefixApi;
    this.contentType = (options.contentType == undefined) ? this.contentType : options.contentType;
    this.wsFirstAttempt = (options.useWebsocket == undefined) ? this.wsFirstAttempt : !options.useWebsocket
  }

  /**
   * Decostruttore della classe ApiClient
   * Termina la connessione websocket, se disponibile
   */
  deconstructor() {
    this.callbacks = {};
    this.disconnectWebsocket();
    this.wsClosed = true;
  }

  /**
   * Effettua una richiesta HTTP alle API; solleva una RestException in caso di errore delle API
   * @param method Il metodo con il quale eseguire la richiesta
   * @param url L'url del controller e dell'url; esempio: user/loginByCredentials
   * @param body Il body della richiesta
   * @param showLoading Opzionale, indica se mostrare l'overlay di caricamento o meno
   * @returns Il risultato della richiesta
   */
  public async call(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, body: any = {}): Promise<any> {
    if(!this.wsFirstAttempt) {
      this.wsFirstAttempt = true;
      await this.connectWebsocket((this.useSecureConnection ? 'wss' : 'ws') + '://' + this.domain);
    }

    // Eseguo la richiesta alle API
    return new Promise(
      async (resolve, reject) => {
        // Se il body non è definito, lo inizializzo
        if(body == undefined)
          body = {};

        // Normalizzo l'url
        url = this.prefixApi + url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
        url = url.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
        url = (url === '/') ? '' : url;

        if(!this.wsConnected) {
          // Loggo la provenienza della richiesta
          if(this.log)
            console.info('Invio la richiesta attraverso l\'HTTP');

          // Calcolo l'url al quale fare la richiesta
          url = (this.useSecureConnection ? 'https' : 'http') + '://' + this.domain + this.prefixApi + url;

          // Inizializzo il timeout per il messaggio
          const timeoutCode: NodeJS.Timer = setTimeout(
            () => {
              // Sollevo l'eccezione nella risposta del messaggio
              reject(timeoutError);
            },
          this.trashMessageTimeout);

          // Richiamo la funzione per ottenere la risposta
          this.http(method, url, body).then(
            async (response) => {
              resolve(await this.deserialize(response.data, response.contentType));
            }
          ).catch(
            (error) => {
              reject(error);
            }
          ).finally(
            () => {
              clearTimeout(timeoutCode);
            }
          )
        } else {
          // Loggo la provenienza della richiesta
          if(this.log)
            console.info('Invio la richiesta attraverso websocket');

          // Genero un ID univoco per il websocket
          const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
          let id: string = '';

          do {
              id = '';
      
              for (let i=0; i<20; i++)
                  id += characters.charAt(Math.floor(Math.random() * characters.length));
          } while(this.wsMessages.find(ws => ws.id === id) != undefined);
          
          // Dichiaro la funzione per il cleanup
          let cleanupMessage: (() => void) | undefined = undefined;
          
          // Costruisco l'oggetto per il messaggio
          let wsData: WebsocketData = {
            id,
            resolve: (obj) => {
              if(cleanupMessage != undefined)
                cleanupMessage();
              
              resolve(obj);
            },
            reject: (err: RestException) => {
              if(cleanupMessage != undefined)
                cleanupMessage();
              
              reject(err);
            }
          }

          // Aggiungo il messaggio all'array dei messaggi in attesa
          this.wsMessages.push(wsData);

          // Inizializzo il timeout per il messaggio
          const timeoutCode: NodeJS.Timer = setTimeout(
            () => {
              // Sollevo l'eccezione nella risposta del messaggio
              reject(timeoutError);
              
              // Richiamo la funzione di cleanup
              if(cleanupMessage != undefined)
                cleanupMessage();
            },
          this.trashMessageTimeout);

          // Inizializzo la funzione per il cleanup, che viene passata a wsData per riferimento
          cleanupMessage = () => {
            // Fermo il timer utilizzato per il timeout
            clearTimeout(timeoutCode);

            // Rimuovo wsData dall'array
            this.wsMessages.splice(this.wsMessages.findIndex(wsData => wsData.id == wsData.id), 1);
          }
          
          // Costruisco l'header e il contenuto
          const bufferHeader: Buffer = await this.serialize({ id, method, url, contentType: this.contentType }, this.websocketContentType);
          const bufferContent = await this.serialize(body, this.contentType);

          // Scrivo il messaggio su websocket
          this.sendWebsocket(Buffer.concat([ bufferHeader, this.websocketBoundary, bufferContent ]));
        }
      }
    );
  }



  /**
   * Aggiunge una handler per un evento
   * @param event Il nome dell'evento
   * @param callback La funzione da richiamare al verificarsi dell'evento
   */
  public on(event: string, callback: (data: any, event: string) => void): void {
    if(this.callbacks[event] == undefined)
      this.callbacks[event] = [];

    this.callbacks[event].push(callback);
  }

  /**
   * Rimuove un handler per un evento. Se l'handler è stato associato più volte, viene rimosso solo alla prima corrispondenza (older).
   * @param event Il nome dell'evento
   * @param callback Opzionale, la funzione associata all'evento precedentemente. Se non presente, rimuove tutte le funzioni associate all'evento.
   * @returns Un boolean che indica se l'handler era presente o meno
   */
  public off(event: string, callback?: (data: any, event: string) => void): boolean {
    if(this.callbacks[event] == undefined)
      return false;
    
    if(callback == undefined)
      this.callbacks[event] = [];
    else
      for(let i=0; i<this.callbacks[event].length; i++) {
        const _callback = this.callbacks[event][i];

        if(callback === _callback) {
          this.callbacks[event].splice(i, 1);
          return true;
        }
      }

    return false;
  }


  /**
   * Serializza un oggetto
   * a seconda del contentType della classe
   * @return Il buffer rappresentante l'oggetto
   */
  protected async serialize(value: any, contentType: string = this.contentType): Promise<Buffer> {
    for(const formatterName in this.formatters) {
      const formatter = this.formatters[formatterName];

      if((formatter.check != undefined && formatter.check(contentType)) || formatterName === contentType) {
          if(formatter.toBuffer == undefined)
              break;
          
          // Restituisco il valore restituito
          return formatter.toBuffer(value, contentType);
      }
    }

    // Di default tento di convertire il value in Buffer
    try {
        return (value instanceof Buffer) ? value : Buffer.from(value);
    } catch (exception) {
        throw cannotSerializeError;
    }
  }

  /**
   * Deserializza un oggetto, ovvero trasforma una stringa (json) o
   * un arraybuffer | blob (bson) in un'oggetto
   * @param obj L'oggetto ricevuto dal server da deserializzare
   * @return L'oggetto ricevuto dal server deserializzato
   */
  protected async deserialize(value: Buffer, contentType: string = this.contentType): Promise<any> {
    // Se è un array, è per forza di Buffer: lo converto in Buffer
    if(Array.isArray(value))
      value = Buffer.concat(value);

    // Se non sono presenti byte nel Buffer, restituisco un oggetto vuoto
    if((value instanceof Buffer && value.length === 0) || value.byteLength === 0)
      return {};

    for(const formatterName in this.formatters) {
        const formatter = this.formatters[formatterName];

        if((formatter.check != undefined && formatter.check(contentType)) || formatterName === contentType)
            // Restituisco il valore restituito
            return await formatter.fromBuffer((value instanceof ArrayBuffer) ? Buffer.from(value) : value, contentType);
    }

    // Restituisco direttamente il buffer
    return value;
  }
  


  /**
   * Funzione da richiamare all'apertura della connessione del websocket
   */
  protected websocketOpened(): void {
    // Se il logging è attivo, stampo un messaggio informativo
    if(this.log)
      console.info('Websocket connesso');

    // Modifico il flag per la connessione a true
    this.wsConnected = true;
  }

  /**
   * Funzione da richiamare all'arrivo di un nuovo messaggio dal websocket
   * @param data I dati arrivati dal websocket
   */
  protected async websocketMessage(data: string | Buffer | ArrayBuffer | Buffer[]): Promise<void> {
    // Converto tutti i possibili tipi in buffer
    if(Array.isArray(data))
      data = Buffer.concat(data);

    if(data instanceof ArrayBuffer)
      data = Buffer.from(data);

    if(!(data instanceof ArrayBuffer))
      data = Buffer.from(data);
    
    // Casto forzatamente in buffer
    const buffer = data as Buffer;

    // Ottengo la posizione dell'header
    const endMessageHeader = buffer.indexOf(this.websocketBoundary);
    
    // Ottengo l'header
    const bufferMessageHeader = buffer.slice(0, endMessageHeader);

    // Deserializzo l'header
    const messageHeader: WebsocketResponse = await this.deserialize(bufferMessageHeader, this.websocketContentType);
    
    // Ottengo il contenuto
    const bufferBody = buffer.slice(endMessageHeader + this.websocketBoundary.length);

    // Deserializzo il contenuto
    const response = await this.deserialize(bufferBody, messageHeader.contentType);

    // Se non c'è nessun id, si tratta di un evento
    if(!('id' in messageHeader)) {
      const eventName: string = messageHeader.eventName;

      if(this.callbacks[eventName] != undefined)
        for(const callback of this.callbacks[eventName])
          callback(response, eventName);

      return;
    }

    // Cerco il messaggio inviato precedentemente
    let wsData: WebsocketData | undefined = this.wsMessages.find(wsData => wsData.id === messageHeader.id);

    // Ignoro i messaggi per il quale ho già avuto una risposta o che hanno un id errato
    if(wsData === undefined)
      return;
    
    // Controllo se c'è un risultato o un errore e richiamo la funzione relativa della promise
    if(messageHeader.status === 200) {
      wsData.resolve(response);
    } else
      wsData.reject(new RestException(response, messageHeader.status));
  }

  /**
   * Funzione da richiamare alla chiusura della connessione del websocket
   */
  protected websocketClosed(): void {
    // Se il logging è attivo, stampo un messaggio informativo
    if(this.log)
      console.info("Websocket disconnesso");

    // Modifico il flag per la connessione a false
    this.wsConnected = false;

    // Sollevo un'eccezione per tutti i messaggi in sospeso
    this.wsMessages.forEach(
      (wsData) => {
        wsData.reject(closedWebsocketError);
      }
    );

    if(!this.wsClosed) {
      // Imposto il countdown dall'inizio
      let countdown = this.reconnectTimeout;

      // Aspetto che il countdown sia arrivato a zero
      const intervalCode = setInterval(
        () => {
          // Se il logging è attivo, stampo un messaggio informativo
          if(this.log)
            console.info('Riprovo tra ' + countdown + ' second' + ((countdown === 1) ? 'o' : 'i') + '..');

          // Quando il countdown è a zero
          if(countdown === 0 || this.wsClosed) {
            if(this.log && this.wsClosed)
              console.info('Tentativo di riconnessione annullato');

            // Termino il conto alla rovescia
            clearInterval(intervalCode);

            // Ritento la connessione
            if(!this.wsClosed)
              this.connectWebsocket((this.useSecureConnection ? 'wss' : 'ws') + '://' + this.domain);
          }

          // Aggiorno il countdown
          countdown--;
        },
      1000);
    }
  }



  /**
   * Permette di impostare il mime type della risposta da restituire
   * @param contentType Il nome del mime type, ad esempio: application/json
   * @param strictCheck Indica se verificare la presenza del formattatore
   */
  public setResponseType(contentType: string, strictCheck: boolean = true) {
    // Dichiaro il flag: se strictCheck è false, il flag è già a true
    let found: boolean = !strictCheck;
    
    // Se è necessario uno strictCheck
    if(strictCheck)
        for(const formatterName in this.formatters) {
            const formatter = this.formatters[formatterName];

            if(formatter.toBuffer != undefined && (formatter.check != undefined && formatter.check(contentType)) || formatterName === contentType) {
                found = true;
                break;
            }
        }

    // Se non l'ho trovato, sollevo un'errore
    if(!found)
        throw new Error('Formatter for "' + contentType + '" mime type not found');

    // Imposto il tipo di risposta
    this.contentType = contentType;
}

  /**
   * Permette di aggiungere un parser di un mime type
   * @param contentType Il mime type del quale si occupa il formattatore
   * @param parser Il parser con le sue relative funzioni
   * @param strictCheck Indica se verificare di non sovrascrivere formattatori già esistenti
   */
  public addParser(contentType: string, parser: Formatter, strictCheck: boolean = true) {
      // Se necessario, controllo se il formattatore è già presente
      if(strictCheck && this.formatters[contentType] != undefined)
          throw new Error('The formatter "' + contentType + '" is already present');

      // Imposto il formattatore
      this.formatters[contentType] = parser;
  }



  /**
   * Esegue una chiamata HTTP
   * @param method Il metodo della chiamata HTTP
   * @param url L'url al quale eseguire la chiamata HTTP
   * @param body Il body da allegare alla chiamata HTTP
   */
  protected abstract http(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, body: any): Promise<{ contentType?: string, data: Buffer }>;


  /**
   * Invia dei dati sul websocket
   * @param data I dati da inviare
   */
  protected abstract sendWebsocket(data: Buffer | ArrayBuffer | Buffer[]): void;

  /**
   * Connette il websocket. Tutti gli eventi del websocket devono essere collegati ai relativi handler qui.
   * @param url L'url al quale connettersi
   */
  protected abstract connectWebsocket(url: string): Promise<boolean>;

  /**
   * Disconnette il websocket
   */
  protected abstract disconnectWebsocket(): void;
}