// It's important to import this before anything else
import 'reflect-metadata';

import DedaloServer from "../../src/classes/DedaloServer";
import Session from './Session';
import Middleware from "./Middleware";
import { ExampleController } from "./controllers/ExampleController";
import { and, or } from '../../src';

export default new DedaloServer({
    name: 'Demo',
    controllers: [ ExampleController ],
    http: {
        enabled: true,
        port: 80
    },
    websocket: {
        enabled: true,
        onHttp: true
    },
    middleware: {
        controller: Middleware,
        defaultMiddlewares: and('ofCourse', or('ofCourse', 'youCannotPass')) // The function to always call before any endpoint
    },
    cors: true,
    session: Session,
    log: true
});
