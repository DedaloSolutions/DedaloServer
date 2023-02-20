import * as BSON from 'bson';
import { RestException } from './RestException';
import { WebsocketData } from '../interfaces/WebsocketData';
import { WebsocketResponse } from '../interfaces/WebsocketResponse';
import { WebSocket } from 'ws';

export abstract class ApiClient {
  protected readonly useSecureConnection: boolean;                          // Indica se usare una connessione sicura (https, wss) o meno (http, ws)
  protected readonly domain: string;                               // Indica il dominio da utilizzare per la connessione
  protected readonly prefixApi: string;                            // Indica il prefisso da aggiungere alle richieste API

  private readonly contentType: 'json' | 'bson';                   // Indica che tipo di protocollo seguire; dev'essere coerente con le API

  private readonly log: boolean = true;                            // Indica se stampare dei messaggi informativi a console

  private websocket?: WebSocket;
  private wsConnected: boolean = false;                            // Indica se il websocket è connesso o meno
  private wsFirstAttempt: boolean;                                 // Indica se il primo tentativo di connessione al websocket è stato fatto
  private wsMessages: Array<WebsocketData> = [];                   // Contiene tutti i messaggi inviati dal websocket in attesa di una risposta
  private timeout: number = 5;                                     // Indica il numero di secondi da attendere prima di tentare una nuova connessione,
                                                                   //   in caso la precedente non sia stata conclusa con successo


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
    let response: any = await
      new Promise(
        async (resolve, reject) => {
          // Se il body non è definito, lo inizializzo
          if(body == undefined)
            body = {};

          if(!this.wsConnected) {
            // Calcolo l'url al quale fare la richiesta
            url = (this.useSecureConnection ? 'https' : 'http') + '://' + this.domain + this.prefixApi + url;

            // Richiamo la funzione per ottenere la risposta
            this.http(method, url, body).then(
              (response) => {
                resolve(response.result);
              }
            ).catch(
              (response) => {
                reject(new RestException(response.error));
              }
            );
          } else {
            // Costruisco l'oggetto per il messaggio
            let wsData: WebsocketData = {
              message: {
                id: '',
                method: method,
                url: this.prefixApi + url,
                body: body
              },
              timestamp: new Date(),
              resolve: resolve,
              reject: reject
            }

            // Genero un ID univoco per il websocket
            const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
            do {
                wsData.message.id = '';
        
                for (let i=0; i<20; i++) {
                    wsData.message.id += characters.charAt(Math.floor(Math.random() * characters.length));
                }
            } while(this.wsMessages.find(ws => ws.message.id === wsData.message.id) != undefined);
            
            // Aggiungo il messaggio all'array
            this.wsMessages.push(wsData);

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


              // Imposto il countdown dall'inizio
              let countdown = this.timeout;

              // Pulisco l'array dei messaggi
              // TODO: rejecta tutti i messaggi in sospeso
              this.wsMessages = [];

              // Aspetto che il countdown sia arrivato a zero
              const timeoutCode = setInterval(
              () => {
                // Se il logging è attivo, stampo un messaggio informativo
                if(this.log)
                  console.info('Riprovo tra ' + countdown + ' second' + ((countdown === 1) ? 'o' : 'i') + '..');

                // Quando il countdown è a zero
                if(countdown === 0) {
                  // Termino il conto alla rovescia
                  clearInterval(timeoutCode);

                  // Ritento la connessione
                  this.connectWS();
                }

                // Aggiorno il countdown
                countdown--;
              },
              1000);
            }
          );

          this.websocket.addEventListener('message',
            async (event) => {
              // Deserializzo la risposta in WebsocketResponse
              let response: WebsocketResponse = <WebsocketResponse> await this.deserialize(<any> event.data);
      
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
          
              // Rimuovo il messaggio in sospeso dall'array
              this.wsMessages.splice(this.wsMessages.findIndex(wsData => wsData.message.id == response.id), 1);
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
   * Esegue una chiamata HTTP
   * @param method Il metodo della chiamata GTTP
   * @param url L'url al quale eseguire la chiamata HTTP
   * @param body Il body da allegare alla chiamata HTTP
   */
  protected abstract http(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body: any): Promise<any>;

}
