import { CustomApiClient } from "./src/CustomApiClient"
import { RestException } from "./src/classes/RestException";

(
    async () => {
        // Creo l'apiClient
        const apiClient = new CustomApiClient(false, 'localhost', '/', 'json');
        
        // Imposto un handler per evento
        apiClient.on('echoEvent',
            (data: any) => {
                console.log('Arrivato l\'evento con i seguenti dati: ' + JSON.stringify(data));

                // Disconnetto il client
                apiClient.deconstructor();
            }
        );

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
    }
)();