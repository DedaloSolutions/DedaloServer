import { AxiosClient } from "./src/AxiosClient"
import { RestException } from "./src/classes/RestException";

(
    async () => {
        // Creo l'apiClient
        //const apiClient = new CustomApiClient(true, 'certificazione.ikinova.it/api', '/', 'json');
        const apiClient = new AxiosClient({ useSecureConnection: false, domain: 'localhost', useWebsocket: false });
        
        apiClient.on('echoEvent',
            (data, event) => {
                // Stampo l'evento
                console.log('E\' stato sollevato l\'evento ' + event + ' con data: ' + JSON.stringify(data));
                
                // Disconnetto il client
                apiClient.deconstructor();
            }
        );

        // Faccio una richiesta all'endpoint d'esempio
        try {
            const result = await apiClient.call('PATCH', '/', { name: 'David' });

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