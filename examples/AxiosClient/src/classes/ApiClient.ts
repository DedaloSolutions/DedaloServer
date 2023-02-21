import * as BSON from 'bson';
import { RestException } from './RestException';
import { WebsocketData } from '../interfaces/WebsocketData';
import { WebsocketResponse } from '../interfaces/WebsocketResponse';
import { WebSocket } from 'ws';
import { WebsocketError } from '../interfaces/WebsocketError';


export abstract class ApiClient {
  protected readonly useSecureConnection: boolean;                           // Indica se usare una connessione sicura (https, wss) o meno (http, ws)
  protected readonly domain: string;                                         // Indica il dominio da utilizzare per la connessione
  protected readonly prefixApi: string;                                      // Indica il prefisso da aggiungere alle richieste API
  private readonly contentType: 'json' | 'bson';                             // Indica che tipo di protocollo seguire; dev'essere coerente con le API
  
  private readonly log: boolean = true;                                      // Indica se stampare dei messaggi informativi a console
  private readonly reconnectTimeout: number = 5;                             // Indica il numero di secondi da attendere prima di tentare una nuova connessione,
  private readonly trashMessageTimeout: number = 10000;                      // Indica il numero di ms da attendere prima di sollevare un'eccezione timeout

  private websocket?: WebSocket;
  private wsConnected: boolean = false;                                      // Indica se il websocket è connesso o meno
  private wsClosed: boolean = false;                                         // Indica se il websocket è chiuso definitivamente, ovvero se la classe è stata decostruita
  private wsFirstAttempt: boolean;                                           // Indica se il primo tentativo di connessione al websocket è stato fatto
  private wsMessages: Array<WebsocketData> = [];                             // Contiene tutti i messaggi inviati dal websocket in attesa di una risposta n caso la precedente non sia stata conclusa con successo
  private callbacks: { [event: string]: Array<(data: any) => void> } = { }

  /**
   * Costruttore della classe ApiClient
   * @param useSecureConnection Indica se usare una connessione sicura (https, wss) o meno (http, ws)
   * @param domain Indica il dominio da utilizzare per la connessione
   * @param prefixApi Indica il prefisso da aggiungere alle richieste API
   * @param contentType Indica che tipo di protocollo seguire; dev'essere coerente con le API
   */
  constructor(useSecureConnection: boolean, domain: string, prefixApi: string = '/', contentType: 'json' | 'bson' = 'json', websocketEnabled: boolean = true) {
    this.useSecureConnection = useSecureConnection;
    this.domain = domain;
    this.prefixApi = prefixApi;
    this.contentType = contentType;
    this.wsFirstAttempt = !websocketEnabled;
  }


  /**
   * Decostruttore della classe ApiClient
   * Termina la connessione websocket, se disponibile
   */
  deconstructor() {
    this.callbacks = {};
    this.websocket?.close();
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
  public async call(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body: any): Promise<any> {
    if(!this.wsFirstAttempt) {
      this.wsFirstAttempt = true;
      await this.connectWS();
    }

    // Eseguo la richiesta alle API
    let response: any = await new Promise(
      async (resolve, reject) => {
        // Se il body non è definito, lo inizializzo
        if(body == undefined)
          body = {};

        if(!this.wsConnected) {
          // Calcolo l'url al quale fare la richiesta
          url = (this.useSecureConnection ? 'https' : 'http') + '://' + this.domain + this.prefixApi + url;

          // Inizializzo il timeout per il messaggio
          const timeoutCode: NodeJS.Timer = setTimeout(
            () => {
              // Sollevo l'eccezione nella risposta del messaggio
              reject(new RestException(timeoutError));
            },
          this.trashMessageTimeout);

          // Richiamo la funzione per ottenere la risposta
          this.http(method, url, body).then(
            (response) => {
              resolve(response.result);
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
          // Genero un ID univoco per il websocket
          const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
          let id: string = '';

          do {
              id = '';
      
              for (let i=0; i<20; i++) {
                  id += characters.charAt(Math.floor(Math.random() * characters.length));
              }
          } while(this.wsMessages.find(ws => ws.message.id === id) != undefined);
          
          // Dichiaro la funzione per il cleanup
          let cleanupMessage: (() => void) | undefined = undefined;
          
          // Costruisco l'oggetto per il messaggio
          let wsData: WebsocketData = {
            message: {
              id: id,
              method: method,
              url: this.prefixApi + url,
              body: body
            },
            resolve: (obj: WebsocketResponse) => {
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
              reject(new RestException(timeoutError));
              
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
            this.wsMessages.splice(this.wsMessages.findIndex(wsData => wsData.message.id == wsData.message.id), 1);
          }
          
          // Scrivo il messaggio su websocket
          this.websocket?.send(await this.serialize(wsData.message));
        }
      }
    );

    // Restituisco la risposta delle API
    return response;
  }


  
  /**
   * Funzione per connettere il websocket
   */
  protected async connectWS(): Promise<boolean> {
    return new Promise(
      (resolve) => {
        try {
          this.websocket = new WebSocket((this.useSecureConnection ? 'wss' : 'ws') + '://' + this.domain);

          this.websocket.addEventListener('open', 
            () => {
              // Se il logging è attivo, stampo un messaggio informativo
              if(this.log)
                console.info('Websocket connesso');

              // Modifico il flag per la connessione a true
              this.wsConnected = true;

              // Termino la promessa riportando true
              resolve(true);
            }
          );

          this.websocket.addEventListener('close', 
            () => {
              // Se il logging è attivo, stampo un messaggio informativo
              if(this.log)
                console.info("Websocket disconnesso");

              // Modifico il flag per la connessione a false
              this.wsConnected = false;

              // Termino la promessa riportando false
              resolve(false);

              // Sollevo un'eccezione per tutti i messaggi in sospeso
              this.wsMessages.forEach(
                (wsData) => {
                  wsData.reject(new RestException(closedWebsocketError));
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
                        console.log('Tentativo di riconnessione annullato');

                      // Termino il conto alla rovescia
                      clearInterval(intervalCode);

                      // Ritento la connessione
                      if(!this.wsClosed)
                        this.connectWS();
                    }

                    // Aggiorno il countdown
                    countdown--;
                  },
                1000);
              }
            }
          );

          this.websocket.addEventListener('error', 
            (err) => {
              if(this.log)
                console.error('Errore WebSocket: ' + err.message);
            }
          );

          this.websocket.addEventListener('message',
            async (event) => {
              // Deserializzo la risposta in WebsocketResponse
              let response: WebsocketResponse = <WebsocketResponse> await this.deserialize(<any> event.data);
      
              // Se non c'è nessun id, si tratta di un evento
              if(response.id == undefined) {
                if(this.callbacks[response.event] != undefined)
                  for(const callback of this.callbacks[response.event])
                    callback(response.data);

                return;
              }

              // Cerco il messaggio inviato precedentemente
              let wsData: WebsocketData | undefined = this.wsMessages.find(wsData => wsData.message.id === response.id);
          
              // Ignoro i messaggi per il quale ho già avuto una risposta o che hanno un id errato
              if(wsData === undefined)
                return;
              
              // Controllo se c'è un risultato o un errore e richiamo la funzione relativa della promise
              if(response.result != undefined)
                wsData.resolve(response.result);
              else
                wsData.reject(new RestException(response.error));
            }
          );
        } catch (exception) {
          // Termino la promise con false
          resolve(false);

          // Tento la riconnessione
          this.connectWS();
        }
      }
    )
  }


  /**
   * Serializza un oggetto, ovvero trasforma un oggetto in stringa o Buffer,
   * a seconda del contentType della classe
   * @return La stringa rappresentante l'oggetto, se il contentType è json; altrimenti il Buffer
   */
  protected async serialize(obj: any): Promise<any> {
    switch(this.contentType) {
      case 'json':
        return JSON.stringify(obj);

      case 'bson':
        return BSON.serialize(obj).buffer;
    }
  }

  /**
   * Deserializza un oggetto, ovvero trasforma una stringa (json) o
   * un arraybuffer | blob (bson) in un'oggetto
   * @param obj L'oggetto ricevuto dal server da deserializzare
   * @return L'oggetto ricevuto dal server deserializzato
   */
  protected async deserialize(obj: string): Promise<any>
  protected async deserialize(obj: ArrayBuffer): Promise<BSON.Document>
  protected async deserialize(obj: Blob): Promise<BSON.Document>
  protected async deserialize(obj: any): Promise<any> {
    switch(this.contentType) {
      case 'json':
        return JSON.parse(obj);

      case 'bson':
        if(obj instanceof Blob) {
          obj = await new Promise(
            (resolve) => {
              var fileReader = new FileReader();
  
              fileReader.onload = (event) => {
                resolve(event.target!.result);
              };
  
              fileReader.readAsArrayBuffer(obj);
            }
          )
        }
  
        return BSON.deserialize(obj);
    }
  }


  /**
   * 
   * @param event 
   * @param callback 
   */
  public on(event: string, callback: (data: any) => void): void {
    if(this.callbacks[event] == undefined)
      this.callbacks[event] = [];

    this.callbacks[event].push(callback);
  }

  /**
   * 
   * @param event 
   * @param callback 
   * @returns 
   */
  public off(event: string, callback?: (data: any) => void): boolean {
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
   * Esegue una chiamata HTTP
   * @param method Il metodo della chiamata HTTP
   * @param url L'url al quale eseguire la chiamata HTTP
   * @param body Il body da allegare alla chiamata HTTP
   */
  protected abstract http(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body: any): Promise<any>;

}


/*
 * Errors list
 */
export const timeoutError: WebsocketError = {              // Indica il contenuto della RestException da sollevare nel caso scattasse il timeout
  responseCode: 500,
  message: 'Timeout error'
}

export const closedWebsocketError: WebsocketError = {      // Indica il contenuto della RestException da sollevare nel caso il websocket fosse chiuso
  responseCode: 500,
  message: 'The websocket is closed'
}

export const unknownError: WebsocketError = {              // Indica il contenuto della RestException da sollevare nel caso ci fosse un errore sconosciuto
  responseCode: 500,
  message: 'Unknown error'
}