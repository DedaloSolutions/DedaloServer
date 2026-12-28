import 'reflect-metadata';
import cluster from 'node:cluster';
import http from 'node:http';

import { DedaloServer, Controller, Url, Get } from '../../../src';

@Url('/')
class PidController extends Controller<{}> {
    @Get('/')
    public pid() {
        return { pid: process.pid };
    }
}

const port = Number(process.env.TEST_PORT);
const api = new DedaloServer({
    name: 'Cluster',
    controllers: [ PidController ],
    http: { enabled: true, port },
    cluster: { enabled: true, length: 2 }
});

(async () => {
    await api.start();

    // I processi figli rimangono in ascolto
    if(cluster.isWorker)
        return;

    const status = await new Promise((resolve, reject) => {
        http.get({ port, agent: false }, (response) => {
            response.resume();
            resolve(response.statusCode);
        }).on('error', reject);
    });

    const workers = Object.keys(cluster.workers!).length;
    await api.close();

    console.log(JSON.stringify({ status, workers, workersAfterClose: Object.keys(cluster.workers!).length }));
})();
