import axios, { AxiosError, AxiosResponse } from "axios";
import { WebSocket } from 'ws';
import { ApiClient, unknownError } from "./classes/ApiClient"
import { RestException } from "./classes/RestException";

export class AxiosClient extends ApiClient {
    protected websocket?: WebSocket;

    protected async connectWebsocket(url: string): Promise<boolean> {
        return new Promise(
            (resolve) => {
                try {
                    // Inizializzo il websocket
                    this.websocket = new WebSocket(url);

                    this.websocket.addEventListener('open', 
                        () => {
                            // Associo l'handler della classe da cui eredito
                            this.websocketOpened();

                            // Termino la promessa riportando true
                            resolve(true);
                        }
                    );

                    this.websocket.addEventListener('message',
                        async (event) => {
                            // Associo l'handler della classe da cui eredito
                            this.websocketMessage(event.data);
                        }
                    );

                    this.websocket.addEventListener('close', 
                    () => {
                        // Associo l'handler della classe da cui eredito
                        this.websocketClosed();
                        
                        // Termino la promessa riportando false
                        resolve(false);
                    }
                    );

                    this.websocket.addEventListener('error', () => undefined);
                } catch (exception) {
                    // Termino la promise riportando false
                    resolve(false);
                }
            }
        )
    }

    protected sendWebsocket(data: any): void {
        this.websocket?.send(data);
    }

    protected disconnectWebsocket(): void {
        this.websocket?.close();
    }


    protected async http(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, body: any): Promise<any> {
        try {
            // Dichiaro la variable per contenere la richiesta
            let response: AxiosResponse<any, any> = undefined as any;

            // A seconda del metodo, richiamo la funzione adeguata
            switch(method) {
                case 'GET':
                    response = await axios.get(url, { params: body, responseType: 'stream' });
                    break;

                case 'POST':
                    response = await axios.post(url, { body: body, responseType: 'document' });
                    break;

                case 'PUT':
                    response = await axios.put(url, { body: body, responseType: 'stream' });
                    break;

                case 'PATCH':
                    response = await axios.patch(url, { body: body, responseType: 'stream' });
                    break;

                case 'DELETE':
                    response = await axios.delete(url, { params: body, responseType: 'stream' });
                    break;
            }
            
            // Restituisco la risposta
            return {
                contentType: response.headers['content-type'],
                data: Buffer.from(response.data)
            }
        } catch (error) {
            // Se è un'errore Axios
            if(error instanceof AxiosError)
                // Sollevo un'eccezione Rest, adattandola
                throw new RestException(
                    (error.response == undefined) ? error.message : error.response.data.error.message,
                    (error.response == undefined) ? 500 : error.response.status
                );

            // Altrimenti sollevo un'eccezione Rest per un errore sconosciuto
            throw unknownError;
        }
    }
}