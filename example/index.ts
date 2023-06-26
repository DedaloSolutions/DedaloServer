// It's important to import this before anything else
import 'reflect-metadata';

import DedaloApi from "../src/classes/DedaloApi";
import { Auth } from "./src/Auth";
import { ExampleController } from "./src/controllers/ExampleController";
import { Common } from './src/Common';

new DedaloApi({
    controllers: [ ExampleController ],
    http: true,
    websocket: true,
    auth: {
        authController: Auth,
        defaultFnNames: ['ofCourse'] // The function to always call before any endpoint
    },
    common: Common
});

console.log('Server started');