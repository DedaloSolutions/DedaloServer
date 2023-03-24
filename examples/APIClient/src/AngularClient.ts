import { HttpClient } from '@angular/common/http';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';

import { ApiClient, unknownError } from "./classes/ApiClient"
import { RestException } from "./classes/RestException";
import { ApiClientOptions } from './interfaces/ApiClientOptions';


export class CustomApiClient extends ApiClient {
    private websocket?: WebSocketSubject<ArrayBufferLike>;
    protected httpClient: HttpClient;

    constructor(options: ApiClientOptions, httpClient: HttpClient) {
        super(options);
        this.httpClient = httpClient;
    }

    protected async connectWebsocket(url: string): Promise<boolean> {
        return new Promise(
            (resolve) => {
                try {
                    this.websocket = webSocket({
                        url: url,
                        serializer: (v: any) => v,
                        deserializer: (v: any) => v.data,
                        openObserver: {
                          next: async () => {
                            // Associo l'handler della classe da cui eredito
                            this.websocketOpened();

                            // Termino la promessa riportando true
                            resolve(true);
                          }
                        },
                        closeObserver: {
                          next: () => {
                            // Associo l'handler della classe da cui eredito
                            this.websocketClosed();
                                                    
                            // Termino la promessa riportando false
                            resolve(false);
                          }
                        }
                    });

                    this.websocket?.subscribe({
                        next: async (buffer: ArrayBufferLike) => {
                            this.websocketMessage(buffer);
                        }
                    });
                } catch (exception) {
                    // Termino la promise riportando false
                    resolve(false);
                }
            }
        )
    }

    protected sendWebsocket(data: any): void {
        this.websocket?.next(data);
    }

    protected disconnectWebsocket(): void {
        this.websocket?.complete();
    }


    protected async http(method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH", url: string, body: any): Promise<any> {
        try {
            // A seconda del metodo, richiamo la funzione adeguata
            return new Promise(
                (resolve, reject) => {
                    switch(method) {
                        case 'GET':
                          this.httpClient.get(url, { params: body, responseType: <any> (this.contentType === 'bson' ? 'arraybuffer' : 'json'), headers: { 'Content-Type': (this.contentType === 'bson' ? 'application/bson' : 'application/json') }}).subscribe({
                            next(value: Object) {
                              resolve(value);
                            },
                            error(err) {
                              reject(err.error);
                            },
                          });
                          break;
              
                        case 'POST':
                          this.httpClient.post(url, body, { responseType: <any> (this.contentType === 'bson' ? 'arraybuffer' : 'json'), headers: { 'Content-Type': (this.contentType === 'bson' ? 'application/bson' : 'application/json') }}).subscribe({
                            next(value: Object) {
                              resolve(value);
                            },
                            error(err) {
                              reject(err.error);
                            },
                          });
                          break;
              
                        case 'PUT':
                          this.httpClient.put(url, body, { responseType: <any> (this.contentType === 'bson' ? 'arraybuffer' : 'json'), headers: { 'Content-Type': (this.contentType === 'bson' ? 'application/bson' : 'application/json') }}).subscribe({
                            next(value: Object) {
                              resolve(value);
                            },
                            error(err) {
                              reject(err.error);
                            },
                          });
                          break;
              
                        case 'DELETE':
                          this.httpClient.delete(url, { body: body, responseType: <any> (this.contentType === 'bson' ? 'arraybuffer' : 'json'), headers: { 'Content-Type': (this.contentType === 'bson' ? 'application/bson' : 'application/json') }}).subscribe({
                            next(value: Object) {
                              resolve(value);
                            },
                            error(err) {
                              reject(err.error);
                            },
                          });
                          break;

                        case 'PATCH':
                          this.httpClient.patch(url, { body: body, responseType: <any> (this.contentType === 'bson' ? 'arraybuffer' : 'json'), headers: { 'Content-Type': (this.contentType === 'bson' ? 'application/bson' : 'application/json') }}).subscribe({
                            next(value: Object) {
                              resolve(value);
                            },
                            error(err) {
                              reject(err.error);
                            },
                          });
                          break;
                    }
                }
            );
        } catch (error: any) {
            // TODO
            /*
            if(error instanceof AxiosError)
                // Sollevo un'eccezione Rest, adattandola
                throw new RestException({
                    message: (error.response == undefined) ? error.message : error.response.data.error.message,
                    responseCode: (error.response == undefined) ? 500 : error.response.status
                });
            */

            // Altrimenti sollevo un'eccezione Rest per un errore sconosciuto
            throw new RestException(unknownError);
        }
    }
}