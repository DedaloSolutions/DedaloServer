import { AxiosApiClient } from "./src/AxiosApiClient"
import { RestException } from "./src/classes/RestException";

(
    async () => {
        // Creo l'apiClient
        const apiClient = new AxiosApiClient(false, 'localhost', '/', 'json');

        // Faccio una richiesta all'endpoint d'esempio
        try {
            const result = await apiClient.call('GET', '/', { name: 'David' });

            // Se la richiesta va a buon fine, stampo il risultato in JSON
            console.log('Risultato: ' + JSON.stringify(result));
        } catch (error) {
            // In caso di errore, sono sicuro sia un'errore RestException, pertanto il seguente if è per l'intellisense
            if(error instanceof RestException) {
                console.error('Errore: ' + JSON.stringify(error));
            }
        }

        // Distruggo l'apiClient
        apiClient.deconstructor();
    }
)();