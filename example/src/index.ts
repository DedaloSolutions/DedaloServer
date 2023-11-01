// It's important to import this before anything else
import 'reflect-metadata';

import DedaloServer from "../../src/classes/DedaloServer";
import Session from './Session';
import Auth from "./Auth";
import { ExampleController } from "./controllers/ExampleController";

export default new DedaloServer({
    controllers: [ ExampleController ],
    http: {
        enabled: true,
        port: 81
    },
    websocket: {
        enabled: true,
        onHttp: true
    },
    middleware: {
        controller: Auth,
        defaultMiddlewares: ['ofCourse'] // The function to always call before any endpoint
    },
    session: Session,
    log: true
});
