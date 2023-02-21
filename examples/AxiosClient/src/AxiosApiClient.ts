import axios, { AxiosError } from "axios";
import { ApiClient, unknownError } from "./classes/ApiClient"
import { RestException } from "./classes/RestException";

export class AxiosApiClient extends ApiClient {

    protected async http(method: "GET" | "POST" | "PUT" | "DELETE", url: string, body: any): Promise<any> {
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