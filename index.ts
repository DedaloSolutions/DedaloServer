import "reflect-metadata";
import { RestApi } from './src/RestApi';
import { ExampleController } from './src/controllers/ExampleController';

new RestApi({
    url: '/',
    controllers: [{ controller: ExampleController, url: '/' }],
    http: true
});

console.log('Server avviato!');
