// It's important to import this before anything else
import 'reflect-metadata';

import SparkApi from "../src/classes/SparkApi";
import { Auth } from "./src/Auth";
import { ExampleController } from "./src/controllers/ExampleController";

new SparkApi({
    controllers: [ ExampleController ],
    http: true,
    auth: {
        authController: Auth,
        defaultFnNames: ['ofCourse'] // The function to always call before any endpoint
    }
})