import "reflect-metadata";
import { RestApi } from '../APIServer';
import { ExampleController } from './controllers/ExampleController';




const api = new RestApi({
    url: '/api/',
    controllers: [ ExampleController ],
    http: {
        enabled: true,
        port: 9090
    },
    websocket: true
});

// Stampo un messaggio informativo
// console.log('[' + process.pid + '] Server avviato!');

// All'evento di chiusura, decostruisco le API e termino il processo
['SIGINT', 'SIGTERM', 'SIGQUIT'].forEach(
    (event) => {
        process.on(event, 
            () => {
                // Decostruisco le API, a.k.a. elimino le connessioni
                api.decostructor();
        
                // Stampo un messaggio informativo
                // console.log('[' + process.pid + '] Server stoppato!');
        
                // Fermo il processo
                process.exit();
            }
        );
    }
)