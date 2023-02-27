import "reflect-metadata";
import { RestApi } from '../APIServer';
import { ExampleController } from './controllers/ExampleController';

const api = new RestApi({
    url: '/',
    controllers: [{ controller: ExampleController, url: '/' }],
    http: true,
    websocket: true
});

// Stampo un messaggio informativo
console.log('Server avviato!');

// All'evento di chiusura, decostruisco le API e termino il processo
['SIGINT', 'SIGTERM', 'SIGQUIT'].forEach(
    (event) => {
        process.on(event, 
            () => {
                // Decostruisco le API, a.k.a. elimino le connessioni
                api.decostructor();
        
                // Stampo un messaggio informativo
                console.log('Server stoppato!');
        
                // Fermo il processo
                process.exit();
            }
        );
    }
)