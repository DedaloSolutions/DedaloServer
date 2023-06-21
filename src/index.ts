import "reflect-metadata";
import { RestApi } from '../APIServer';
import { ExampleController } from './controllers/ExampleController';
import { AuthController } from './controllers/AuthController';
import { Common } from "./common";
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



function extractParameterValues(url: string, route: string): Record<string, string> | undefined {
    const parameterValues: Record<string, string> = {};
    const urlParts = url.split("/");
    const routeParts = route.split("/");
  
    if (urlParts.length !== routeParts.length) {
      return {}; // Return an empty object if the URL and route have different lengths
    }
  
    for (let i = 0; i < routeParts.length; i++) {
      const routePart = routeParts[i];

      if (routePart.startsWith(":")) {
        const parameterName = routePart.substr(1);
        const parameterValue = urlParts[i];
        parameterValues[parameterName] = parameterValue;
      } else if (routePart !== urlParts[i]) {
        return {}; // Return an empty object if the URL parts don't match the route parts
      }
    }
  
    return parameterValues;
  }