import 'reflect-metadata';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import supertest from 'supertest';
import { WebSocket, WebSocketServer } from 'ws';

import { DedaloServer, DedaloServerException, Controller, Options, Url, Get, Post, Cors, Middlewares } from '../../src';

const PUBLIC = path.join(__dirname, 'assets', 'public');

let releaseSlow: () => void = () => {};

@Url('/')
class TestController extends Controller<{}> {
    @Get('/hello/:id') public hello(id: string) { return { id }; }
    @Get('/query') public getQuery() { return this.query; }
    @Post('/body') public getBody() { return this.body; }
    @Get('/void') public nothing() {}
    @Post('/created') public created() {
        this.status = 201;
        this.responseHeaders['X-Test'] = 'yes';
        this.responseHeaders['Set-Cookie'] = [ 'a=1', 'b=2' ];
        this.responseHeaders['Vary'] = 'Accept';
        return { ok: true };
    }
    @Get('/no-content') public noContent() { this.status = 204; return { ignored: true }; }
    @Get('/redirect') public goTo() { this.redirect('/hello/1'); }
    @Get('/redirect-permanent') public goToPermanent() { this.redirect('/caffè\r\nX: 1', 301); }
    @Get('/invalid-status') public invalidStatus() { this.status = 99999; return {}; }
    @Get('/invalid-header') public invalidHeader() { this.responseHeaders['X'] = 'a\r\nb'; return {}; }
    @Get('/connection') public connection() {
        return { ip: this.ip, ips: this.ips, hostname: this.hostname, subdomains: this.subdomains, protocol: this.protocol };
    }
    @Get('/error') public error() { throw new Error('secret'); }
    @Get('/error-string') public errorString() { throw 'secret'; }
    @Get('/conflict') public conflict() { throw new DedaloServerException({ message: 'Conflict', field: 'name' }, 409, { id: 3 }); }
    @Get('/denied') @Middlewares('deny') public denied() { return {}; }
    @Get('/cors') @Cors({ domains: [ 'http://b.com' ], maxAge: 5 }) public cors() { return {}; }
    @Get('/slow') public async slow() {
        await new Promise<void>((resolve) => { releaseSlow = resolve; });
        return { done: true };
    }
}

class Middleware extends Controller<{}> {
    public deny() { return false; }
}

const create = (options: Partial<Options<{}>> = {}) => new DedaloServer<{}>({
    name: 'Test',
    controllers: [ TestController ],
    middleware: { controller: Middleware },
    http: { enabled: true, port: 0 },
    ...options
});

const portOf = (server?: http.Server) => (server!.address() as net.AddressInfo).port;

let api: DedaloServer<{}>;
let errorLog: jest.SpyInstance;

const start = async (options?: Partial<Options<{}>>) => {
    api = create(options);
    await api.start();
    return supertest(api.nativeHttp!);
};

beforeEach(() => { errorLog = jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => {
    await api?.close(500);
    errorLog.mockRestore();
});

describe('Start and close', () => {
    it('should listen after start and refuse connections after close', async () => {
        await start();
        const port = portOf(api.nativeHttp);
        expect((await fetch(`http://localhost:${port}/hello/1`)).status).toBe(200);

        await api.close();
        expect(api.nativeHttp).toBeUndefined();
        await expect(fetch(`http://localhost:${port}/hello/1`)).rejects.toThrow();
    });

    it('should reject a second start, but allow to restart after close', async () => {
        await start();
        await expect(api.start()).rejects.toThrow('already started');
        await api.close();
        await api.start();
        expect(api.nativeHttp!.listening).toBe(true);
    });

    it('should do nothing when closing a server not started', async () => {
        await create().close();
    });

    it('should reject when the port is in use', async () => {
        await start();
        const other = create({ http: { enabled: true, port: portOf(api.nativeHttp) }, websocket: true });
        await expect(other.start()).rejects.toMatchObject({ code: 'EADDRINUSE' });
        expect(other.nativeHttp).toBeUndefined();
    });

    it('should wait for the requests in progress', async () => {
        await start();
        const request = fetch(`http://localhost:${portOf(api.nativeHttp)}/slow`);
        await new Promise((resolve) => setTimeout(resolve, 100));
        const closing = api.close();
        releaseSlow();
        expect(await (await request).json()).toEqual({ done: true });
        await closing;
    });

    it('should terminate the requests that exceed the timeout', async () => {
        await start();
        const request = fetch(`http://localhost:${portOf(api.nativeHttp)}/slow`).catch(() => 'terminated');
        await new Promise((resolve) => setTimeout(resolve, 100));
        await api.close(50);
        expect(await request).toBe('terminated');
        releaseSlow();
    });

    it('should start and close a cluster', () => {
        const output = execFileSync(process.execPath, [ '-r', 'ts-node/register', path.join(__dirname, 'assets', 'cluster.ts') ], {
            env: { ...process.env, TEST_PORT: '38473' }, timeout: 60000
        });
        expect(JSON.parse(output.toString())).toEqual({ status: 200, workers: 2, workersAfterClose: 0 });
    }, 60000);
});

describe('Public handler', () => {
    it('should handle requests of external HTTP and HTTPS servers', async () => {
        api = create({ http: false });
        const server = http.createServer((request, response) => api.handleHTTP(request, response));
        expect((await supertest(server).get('/hello/4')).body).toEqual({ id: '4' });

        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dedalo-'));
        const keyPath = path.join(directory, 'key.pem');
        const certPath = path.join(directory, 'cert.pem');
        execFileSync('openssl', [ 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=localhost', '-keyout', keyPath, '-out', certPath ], { stdio: 'ignore' });

        const secure = https.createServer({ key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }, (request, response) => api.handleHTTP(request, response));
        const response = await supertest(secure).get('/connection').trustLocalhost();
        fs.rmSync(directory, { recursive: true });
        expect(response.body.protocol).toBe('https');
    });

    it('should refuse websockets when they are not available', async () => {
        const request = await start();
        const response = await request.get('/').set('Connection', 'Upgrade').set('Upgrade', 'websocket').set('Sec-WebSocket-Key', 'a');
        expect(response.status).toBe(400);
    });
});

describe('Requests', () => {
    it('should group repeated parameters', async () => {
        const request = await start();
        expect((await request.get('/query?a=1&a=2&a=3&b=1&c[]=1&c[]=2')).body).toEqual({ a: [ '1', '2', '3' ], b: '1', c: [ '1', '2' ] });
        expect((await request.post('/body').type('form').send('a=1&a=2')).body).toEqual({ a: [ '1', '2' ] });
    });

    it('should not modify Object.prototype', async () => {
        const request = await start();
        await request.get('/query?__proto__[polluted]=1&constructor[prototype][polluted]=1&toString=1&toString=2');
        expect(({} as any).polluted).toBeUndefined();
        expect(`${{}}`).toBe('[object Object]');
    });

    it('should provide the connection data', async () => {
        const request = await start();
        const { body } = await request.get('/connection').set('Host', 'a.api.example.com:80').set('X-Forwarded-For', '1.1.1.1');
        expect(body).toMatchObject({ hostname: 'a.api.example.com', subdomains: [ 'a', 'api' ], protocol: 'http' });
        expect(body.ip).toMatch(/127\.0\.0\.1|::1/);
        expect(body.ips).toBeUndefined();
        expect((await request.get('/connection').set('Host', '127.0.0.1:80')).body.subdomains).toEqual([]);
        expect((await request.get('/connection').set('Host', '[::1]:80')).body).toMatchObject({ hostname: '[::1]', subdomains: [] });
    });

    it('should read X-Forwarded-For only behind a trusted proxy', async () => {
        const request = await start({ trustProxy: true });
        expect((await request.get('/connection').set('X-Forwarded-For', '1.1.1.1, 2.2.2.2')).body.ips).toEqual([ '1.1.1.1', '2.2.2.2' ]);
    });
});

describe('Responses', () => {
    it('should set status and headers', async () => {
        const response = await (await start({ cors: true })).post('/created');
        expect(response.status).toBe(201);
        expect(response.headers).toMatchObject({ 'x-test': 'yes', 'set-cookie': [ 'a=1', 'b=2' ], vary: 'Origin, Accept' });
        expect(response.body).toEqual({ ok: true });
    });

    it('should send responses without content', async () => {
        const request = await start();
        for(const [ url, status ] of [ [ '/no-content', 204 ], [ '/void', 200 ] ] as const) {
            const response = await request.get(url);
            expect(response.status).toBe(status);
            expect(response.text).toBe('');
            expect(response.headers['content-type']).toBeUndefined();
        }
    });

    it('should redirect', async () => {
        const request = await start();
        const response = await request.get('/redirect');
        expect([ response.status, response.headers.location ]).toEqual([ 302, '/hello/1' ]);
        const permanent = await request.get('/redirect-permanent');
        expect([ permanent.status, permanent.headers.location ]).toEqual([ 301, '/caff%C3%A8%0D%0AX:%201' ]);
    });

    it('should reply 500 when status or headers are not valid', async () => {
        const request = await start();
        expect((await request.get('/invalid-status')).status).toBe(500);
        expect((await request.get('/invalid-header')).status).toBe(500);
    });
});

describe('Errors', () => {
    it('should hide and log unexpected errors', async () => {
        const request = await start();
        for(const url of [ '/error', '/error-string' ]) {
            const response = await request.get(url);
            expect(response.status).toBe(500);
            expect(response.body).toEqual({ message: 'Internal Server Error' });
        }
        expect(errorLog).toHaveBeenCalledTimes(2);
    });

    it('should send the data of the exception', async () => {
        const response = await (await start()).get('/conflict');
        expect(response.status).toBe(409);
        expect(response.body).toEqual({ message: 'Conflict', field: 'name', id: 3 });
    });

    it('should reply to missing endpoints, failed middlewares and invalid bodies', async () => {
        const request = await start();
        expect((await request.get('/missing')).status).toBe(404);
        expect((await request.get('/denied')).status).toBe(401);
        expect((await request.post('/body').type('json').send('{')).status).toBe(400);
    });

    it('should use the custom handler', async () => {
        const request = await start({
            onError: async (exception, context) => {
                if(!(exception instanceof Error))
                    return;
                context.status = 503;
                context.responseHeaders['Retry-After'] = 10;
                return { custom: exception.message, url: context.url };
            }
        });
        const response = await request.get('/error');
        expect(response.status).toBe(503);
        expect(response.headers['retry-after']).toBe('10');
        expect(response.body).toEqual({ custom: 'secret', url: '/error' });
        expect((await request.get('/missing')).body).toEqual({ message: 'Not found' });
    });

    it('should survive to a custom handler that fails', async () => {
        const request = await start({ onError: () => { throw new Error('secret'); } });
        const response = await request.get('/conflict');
        expect(response.status).toBe(500);
        expect(response.body).toEqual({ message: 'Internal Server Error' });
        await api.close();

        const other = await start({ onError: (exception, context) => { context.status = 1; } });
        expect((await other.get('/conflict')).status).toBe(500);
    });
});

describe('CORS', () => {
    const preflight = (request: Awaited<ReturnType<typeof start>>, url: string, origin: string, method = 'GET') =>
        request.options(url).set('Origin', origin).set('Access-Control-Request-Method', method).set('Access-Control-Request-Headers', 'content-type, x-no');

    it('should set every configured header', async () => {
        const request = await start({ cors: { enabled: true, domains: [ 'http://a.com' ], headers: [ 'Content-Type' ], methods: [ 'GET', 'POST' ], credentials: true, maxAge: 60 } });
        const { status, headers } = await preflight(request, '/hello/1', 'http://a.com');
        expect(status).toBe(204);
        expect(headers).toMatchObject({
            'access-control-allow-origin': 'http://a.com',
            'access-control-allow-credentials': 'true',
            'access-control-allow-methods': 'GET, POST',
            'access-control-allow-headers': 'content-type',
            'access-control-max-age': '60'
        });

        const denied = await preflight(request, '/hello/1', 'http://evil.com');
        expect(denied.headers['access-control-allow-origin']).toBeUndefined();
        expect(denied.headers['access-control-allow-credentials']).toBeUndefined();
    });

    it('should not allow credentials to every origin', async () => {
        const request = await start({ cors: { enabled: true, credentials: true } });
        const { headers } = await request.get('/hello/1').set('Origin', 'http://a.com');
        expect(headers['access-control-allow-origin']).toBe('http://a.com');
        expect(headers['access-control-allow-credentials']).toBeUndefined();
    });

    it('should configure a single endpoint', async () => {
        const request = await start({ cors: { enabled: true, domains: [ 'http://a.com' ], maxAge: 60 } });
        const { headers } = await preflight(request, '/cors', 'http://b.com');
        expect(headers).toMatchObject({ 'access-control-allow-origin': 'http://b.com', 'access-control-max-age': '5' });
        expect((await preflight(request, '/hello/1', 'http://b.com')).headers['access-control-allow-origin']).toBeUndefined();
    });

    it('should enable a single endpoint when disabled on the server', async () => {
        const request = await start();
        expect((await request.get('/cors').set('Origin', 'http://b.com')).headers['access-control-allow-origin']).toBe('http://b.com');
        expect((await request.get('/hello/1').set('Origin', 'http://b.com')).headers['access-control-allow-origin']).toBeUndefined();
        expect((await preflight(request, '/cors', 'http://b.com', 'constructor')).status).toBe(204);
    });
});

describe('Static files', () => {
    it('should serve files with the default options', async () => {
        const request = await start({ directories: [ PUBLIC ] });
        expect((await request.get('/')).text).toContain('Home');
        expect((await request.get('/folder')).text).toContain('Folder');
        const response = await request.get('/readme.md');
        expect(response.headers['content-type']).toBe('text/markdown');
        expect(response.headers['cache-control']).toBeUndefined();
        expect((await request.get('/missing.css')).status).toBe(404);
    });

    it('should apply the options of the directory', async () => {
        const request = await start({
            directories: [ { path: PUBLIC, url: '/files', cacheControl: true, maxAge: 60, defaultFile: 'home.html', mimeTypes: { custom: 'text/x-custom' }, allowedExtensions: [ '.html', 'custom' ] } ]
        });
        const index = await request.get('/files');
        expect(index.text).toContain('Custom');
        expect(index.headers['cache-control']).toBe('max-age=60');
        expect((await request.get('/files/data.custom')).headers['content-type']).toBe('text/x-custom');
        const forbidden = await request.get('/files/script.js');
        expect([ forbidden.status, forbidden.body.message ]).toEqual([ 403, 'Forbidden' ]);
        expect(forbidden.headers['cache-control']).toBeUndefined();
    });
});

describe('WebSocket', () => {
    const connect = async (options = {}) => {
        const ws = new WebSocket(`ws://localhost:${portOf(api.nativeHttp)}`, options);
        await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
        return ws;
    };
    const call = (ws: WebSocket, method: string, url: string) => new Promise<{ header: any, body: string }>((resolve) => {
        ws.once('message', (data) => {
            const [ header, body ] = data.toString().split('\r\n');
            resolve({ header: JSON.parse(header), body });
        });
        ws.send(JSON.stringify({ id: '1', type: 'asHttp', method, url, headers: {} }) + '\r\n');
    });
    const until = async (condition: () => boolean | Promise<boolean>) => {
        for(let i=0; i<100; i++) {
            if(await condition())
                return;
            await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw new Error('Timeout');
    };

    it('should send status, headers and connection data', async () => {
        await start({ websocket: true });
        const ws = await connect();
        const created = await call(ws, 'POST', '/created');
        expect(created.header).toMatchObject({ id: '1', status: 201, headers: { 'X-Test': 'yes' } });
        expect((await call(ws, 'GET', '/hello/1')).header).toEqual({ id: '1', status: 200, contentType: 'application/json' });
        expect((await call(ws, 'GET', '/redirect')).header).toEqual({ id: '1', status: 302, headers: { Location: '/hello/1' } });
        expect(JSON.parse((await call(ws, 'GET', '/connection')).body)).toMatchObject({ hostname: 'localhost', protocol: 'http' });
        expect(JSON.parse((await call(ws, 'GET', '/error')).body)).toEqual({ message: 'Internal Server Error' });
    });

    it('should close the websockets with the server', async () => {
        await start({ websocket: true });
        const ws = await connect();
        const code = new Promise((resolve) => { ws.once('close', resolve); });
        await api.close();
        expect(await code).toBe(1001);
    });

    it('should terminate only the clients that do not reply to pings', async () => {
        await start({ websocket: { enabled: true, onHttp: true, pingInterval: 100 } });
        await connect();
        await until(async () => (await api.getWebsocket()).length === 1);
        const [ alive ] = await api.getWebsocket();
        await connect({ autoPong: false });
        await until(async () => (await api.getWebsocket()).length === 2);
        await until(async () => (await api.getWebsocket()).length === 1);
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect((await api.getWebsocket()).map(({ id }) => id)).toEqual([ alive.id ]);
    });

    it('should survive to an invalid frame', async () => {
        const request = await start({ websocket: true });
        const ws = await connect();
        const closed = new Promise((resolve) => { ws.once('close', resolve); });
        (ws as any)._socket.write(Buffer.from([ 0xff, 0xff, 0, 0, 0, 0 ]));
        await closed;
        expect((await request.get('/hello/1')).status).toBe(200);
    });

    it('should reconnect the reverse clients until the server is closed', async () => {
        const gateway = new WebSocketServer({ port: 0 });
        let connections = 0;
        gateway.on('connection', (ws) => {
            connections++;
            if(connections === 1)
                ws.close();
        });
        await new Promise((resolve) => { gateway.once('listening', resolve); });
        await start({ websocket: { enabled: false, reverseClients: [ { friendlyName: 'a', address: `localhost:${(gateway.address() as net.AddressInfo).port}`, timeoutReconnect: 30 } ] } });
        await until(() => connections === 2);
        await api.close();
        await new Promise((resolve) => setTimeout(resolve, 150));
        expect(connections).toBe(2);
        await new Promise((resolve) => { gateway.close(resolve); });
    });
});
