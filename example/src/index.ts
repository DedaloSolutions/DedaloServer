// It's important to import this before anything else
import 'reflect-metadata';

import DedaloServer from "../../src/classes/DedaloServer";
import { Auth } from "./Auth";
import { ExampleController } from "./controllers/ExampleController";
import { Common } from './Common';

export default new DedaloServer({
    url: '/api',
    controllers: [ ExampleController ],
    http: true,
    websocket: true,
    auth: {
        authController: Auth,
        defaultFnNames: ['ofCourse'] // The function to always call before any endpoint
    },
    common: Common,
    log: true
});
