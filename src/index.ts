import "reflect-metadata";
import { RestApi } from '../APIServer';
import { ExampleController } from './controllers/ExampleController';
import { AuthController } from './controllers/AuthController';
import { Common } from "./common";
import cluster from 'node:cluster';
import * as BSON from 'bson';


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

// Aggiungo il formattatore bson
api.addParser('application/bson', {
    fromBuffer: (value, contentType) => {
        return BSON.deserialize(value);
    },
    toBuffer: (value, contentType) => {
        const buff = Buffer.from(BSON.serialize(value));
        console.log(buff.length);
        return buff;
    }
});

//api.setResponseType('application/bson');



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