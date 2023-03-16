import "reflect-metadata";
import { RestApi } from '../APIServer';
import { ExampleController } from './controllers/ExampleController';
import { AuthController } from './controllers/AuthController';
import { Common } from "./common";
import cluster from 'node:cluster';

const api = new RestApi({
    url: '/api/',
    controllers: [ ExampleController ],
    auth: { authController: AuthController },
    http: true,
    websocket: true,
    common: Common,
    cluster: true
});

// Stampo un messaggio informativo
if(cluster.isPrimary)
    console.log('[' + process.pid + '] Server avviato!');

// All'evento di chiusura, decostruisco le API e termino il processo
['SIGINT', 'SIGTERM', 'SIGQUIT'].forEach(
    (event) => {
        process.on(event, 
            () => {
                // Decostruisco le API, a.k.a. elimino le connessioni
                api.decostructor();
        
                // Stampo un messaggio informativo
                if(cluster.isPrimary)
                    console.log('[' + process.pid + '] Server stoppato!');
        
                // Fermo il processo
                process.exit();
            }
        );
    }
)