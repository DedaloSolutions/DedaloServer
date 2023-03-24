import axios, { AxiosError } from "axios";
import { WebSocket } from 'ws';
import { ApiClient, unknownError } from "./classes/ApiClient"
import { RestException } from "./classes/RestException";

export class CustomApiClient extends ApiClient {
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


    protected async http(method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH", url: string, body: any): Promise<any> {
        try {
            // A seconda del metodo, richiamo la funzione adeguata
            switch(method) {
                case 'GET':
                    return (await axios.get(url, { params: body })).data;
    
                case 'POST':
                    return (await (axios.post(url, { body: body }))).data;
    
                case 'PUT':
                    return (await (axios.put(url, { body: body }))).data;
    
                case 'DELETE':
                    return (await (axios.put(url, { body: body }))).data;

                case 'PATCH':
                    return (await (axios.patch(url, { body: body }))).data;
            }
        } catch (error) {
            // Se è un'errore Axios
            if(error instanceof AxiosError)
                // Sollevo un'eccezione Rest, adattandola
                throw new RestException({
                    message: (error.response == undefined) ? error.message : error.response.data.error.message,
                    responseCode: (error.response == undefined) ? 500 : error.response.status
                });

            // Altrimenti sollevo un'eccezione Rest per un errore sconosciuto
            throw new RestException(unknownError);
        }
    }
}