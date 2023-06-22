import { AxiosClient } from "./src/AxiosClient"
import { RestException } from "./src/classes/RestException";
import * as BSON from 'bson';
import fs from 'fs';

(
    async () => {
        // Creo il client
        const client = new AxiosClient({ useSecureConnection: false, domain: 'localhost', useWebsocket: false });
        
        try {
            // Faccio una richiesta
            const result = await client.call('POST', '/');
           
            // Stampo il risultato
            console.log('Risultato: ', result);
        } catch (error) {
            // In caso di errore, sono sicuro sia un'errore RestException, pertanto il seguente if è per l'intellisense
            if(error instanceof RestException)
                console.error('Errore: ' + JSON.stringify(error));
        }
    }
)();