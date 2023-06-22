import "reflect-metadata";
import { RestApi } from './APIServer';
import { ExampleController } from './src/controllers/ExampleController';
import { AuthController } from './src/controllers/AuthController';
import { Common } from "./src/common";
import cluster from 'node:cluster';


const api = new RestApi({
    url: '/',
    controllers: [ ExampleController ],
    auth: { authController: AuthController },
    http: true,
    cors: true,
    websocket: true,
    common: Common,
    log: true
});

// All'evento di chiusura, decostruisco le API e termino il processo
['SIGINT', 'SIGTERM', 'SIGQUIT'].forEach(
    (event) => {
        process.on(event, 
            () => {
                // Stampo un messaggio informativo
                if(cluster.isPrimary)
                    console.log('[' + process.pid + '] Server stoppato!');
        
                // Fermo il processo
                process.exit();
            }
        );
    }
)