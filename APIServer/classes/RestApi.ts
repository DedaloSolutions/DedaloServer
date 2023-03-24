import * as http from 'http'
import * as https from 'https';
import * as mysql from 'mysql2/promise';
import * as ssh2 from 'ssh2';
import * as fs from 'fs';
import * as BSON from 'bson';
import * as crypto from 'node:crypto';
import cluster, { Worker } from 'node:cluster';
import { cpus } from 'os';


import { WebSocketServer, WebSocket } from 'ws';

import Controller from './Controller';
import RestException from './RestException';

import Argument from '../interfaces/Argument';
import { ClusterMessage } from '../interfaces/ClusterMessage';
import { ClusterResponse } from '../interfaces/ClusterResponse';
import ConstructorRestOptions from '../interfaces/ConstructorRestOptions';
import EndpointData from '../interfaces/EndpointData';
import FunctionData from '../interfaces/FunctionData';
import RestOptions from '../interfaces/RestOptions';
import WebsocketData from '../interfaces/WebsocketData';
import WebsocketMessage from '../interfaces/WebsocketMessage';

import controllerSymbol from '../decorators/Url/Symbol';
import endpointSymbol from '../decorators/Endpoint/Symbol';
import authSymbol from '../decorators/Auth/Symbol';



export default class RestApi<T> {
    protected workers: Array<Worker> = [];
    protected clusterMessages: Array<ClusterMessage & { resolve: (data: any) => void }> = [];

    protected options: RestOptions<T>;
    protected sshClient?: ssh2.Client;
    protected arrayWs: Array<WebsocketData<T>> = [];   
    protected authFns: { [key: string]: FunctionData<T> } = {};
    protected urlMap: {
        [key: string]: { // Method
            [key: string]: EndpointData<T> // Url: EndpointData
        }
    };

    protected readonly contentType = {
        'json': 'application/json',
        'bson': 'application/bson'
    }

    

    /**
     * Costruttore della classe RestApi
     * @param baseUrl L'url di base delle API
     * @param allowCors Le opzioni per il CORS
     * @param authOpt Le opzioni di default per l'autenticazione
     * @param arrController I controller da inserire nelle RestApi
     */
    constructor(options: ConstructorRestOptions<T>) {
        // Controllo se c'è almeno un controller
        if(options.controllers.length === 0)
            throw new Error('There must be at least one controller');
        
        // Formatto correttamente l'url
        options.url = options.url.startsWith('/') ? options.url.slice(1) : options.url; // Rimuovo lo slash iniziale
        options.url = options.url.endsWith('/') ? options.url : options.url + '/'; // Aggiungo lo slash finale
        options.url = (options.url === '/') ? '' : options.url;
        
        // Inizializzo le variabili della classe
        this.urlMap = {};
        this.options = {
            url: options.url,
            controllers: options.controllers,
            response: options.response == undefined ? 'json' : options.response,
            auth: options.auth,
            http: (typeof options.http === 'boolean' || typeof options.http === 'undefined') ? { enabled: (options.http == undefined) ? false : options.http } : options.http,
            https: (options.https === false || options.https == undefined) ? { enabled: false } : options.https,
            websocket: (typeof options.websocket === 'boolean' || typeof options.websocket === 'undefined') ? { enabled: (options.websocket == undefined) ? false : options.websocket } : options.websocket,
            cors: (typeof options.cors === 'boolean' || typeof options.cors === 'undefined') ? { enabled: (options.cors == undefined) ? false : options.cors } : options.cors,
            cluster: (options.cluster === undefined || options.cluster === false) ? { enabled: false } : ((options.cluster === true) ? { enabled: true, length: 'max' } : options.cluster),
            common: options.common,
            log: (options.log === undefined) ? false : options.log
        }
        
        // Se l'https è abilitato, controllo che i certificati esistano
        if(this.options.https.enabled) {
            // Controllo il file della chiave
            if(!fs.existsSync(this.options.https.keyPath))
                throw new Error('The key file for the https do not exists');

            try {
                fs.accessSync(this.options.https.keyPath, fs.constants.R_OK);
            } catch (error) {
                throw new Error('The key file for the https cannot be read');
            }
            
            // Controllo il file della certificazione
            if(!fs.existsSync(this.options.https.certPath))
                throw new Error('The cert file for the https do not exists');

            try {
                fs.accessSync(this.options.https.certPath, fs.constants.R_OK);
            } catch (error) {
                throw new Error('The cert file for the https cannot be read');
            }
        }

        // Se le opzioni per il database sono state definite
        if(options.database != undefined) {
            // Normalizzo le opzioni per il database
            this.options.database = {
                host: options.database.host,
                user: options.database.user,
                password: options.database.password,
                database: options.database.database,
                connectionLimit: (options.database.connectionLimit == undefined) ? 20 : options.database.connectionLimit,
                ssh: (options.database.ssh == undefined) ? undefined : {
                    host: options.database.ssh.host,
                    port: (options.database.ssh.port == undefined) ? 22 : options.database.ssh.port,
                    username: options.database.ssh.username,
                    password: options.database.ssh.password,
                    privateKeyPath: options.database.ssh.privateKeyPath
                }
            }
        }

        
        // Carico le funzioni dell'auth controller
        if(this.options.auth?.authController != undefined) {
            let authFnNames: Array<string> = Object.getOwnPropertyNames(this.options.auth.authController.prototype)
                                                .filter(
                                                    (name) => {
                                                        return name !== 'constructor' &&
                                                               typeof (<any> this.options.auth!.authController.prototype)[name] === "function" && 
                                                               !(<any> this.options.auth!.authController.prototype)[name].isStatic;
                                                    }
                                                );

            for(let i=0; i<authFnNames.length; i++) {
                // Carico le funzioni dell'auth controller
                let fn: Function = (<any> this.options.auth.authController.prototype)[authFnNames[i]];
                let args: Argument[] | undefined = this.getArgsFromFunction(this.options.auth.authController, fn);

                if(args == undefined)
                    continue;
                
                // Restituisco la funzione
                this.authFns[authFnNames[i]] = {
                    controller: this.options.auth.authController,
                    function: fn,
                    arguments: args,
                    needAtLeastOneArgument: args.some((arg) => !arg.hasDefaultValue)
                };
            }
        }
        
        // Imposto l'array dei controller nell'istanza
        this.options.controllers.forEach(
            (controller) => {
                // Formatto correttamente l'url
                let url: string | undefined = Reflect.getMetadata(controllerSymbol, controller);

                if(url == undefined)
                    throw new Error('The controller ' + controller.name + ' doesn\'t have a url!');

                url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash iniziale, se presente
                url = url.endsWith('/') ? url : url + '/'; // Aggiungo lo slash finale, se mancante
                url = (url === '/') ? '' : url;

                // Ottengo i nomi delle proprietà statiche del controller
                let fnNames: Array<string> = Object.getOwnPropertyNames(controller.prototype);
                let authFnNames: Array<string> = Object.keys(this.authFns);
                
                for(let i=0; i<fnNames.length; i++) {
                    let functionName: string = fnNames[i];

                    // Estraggo solo le funzioni statiche
                    if(functionName === 'constructor' || typeof (<any> controller.prototype)[functionName] !== 'function')
                        continue;

                    let fn: Function = (<any> controller.prototype)[functionName];
                    let args: Argument[] | undefined = this.getArgsFromFunction(controller, fn);

                    if(args == undefined)
                        continue;
                    
                    let fnData: EndpointData<T> = {
                        controller: controller,
                        function: fn,
                        arguments: args,
                        needAtLeastOneArgument: args.some((arg) => !arg.hasDefaultValue),
                        metadata: {
                            endpoint: Reflect.getMetadata(endpointSymbol, controller.prototype, functionName),
                            check: Reflect.getMetadata(authSymbol, controller.prototype, functionName)
                        }
                    }

                    // Controllo che i nomi delle funzioni d'autorizzazione siano presenti
                    if(fnData.metadata.check != undefined && fnData.metadata.check.functions.length > 0)
                        fnData.metadata.check.functions.forEach(
                            (fnName) => {
                                if(!authFnNames.includes(fnName))
                                    throw new Error('Auth function ' + fnName + ' not found');
                            }
                        )
    
                    // Se ha un endpoint definito
                    if(fnData.metadata.endpoint != undefined) {
                        // Controllo che esista l'oggetto per il metodo http corrente
                        if(this.urlMap[fnData.metadata.endpoint.method] == undefined)
                            this.urlMap[fnData.metadata.endpoint.method] = {};
                        
                        // Estrapolo e normalizzo l'url della funzione
                        let fnUrl: string = fnData.metadata.endpoint.url;
                        fnUrl = fnUrl.startsWith('/') ? fnUrl.slice(1) : fnUrl; // Rimuovo lo slash iniziale, se presente
                        fnUrl = fnUrl.endsWith('/') ? fnUrl : fnUrl + '/'; // Aggiungo lo slash finale, se mancante
                        fnUrl = (fnUrl === '/') ? '' : fnUrl;
                        
                        // Inserisco la funzione nell'urlMap
                        this.urlMap[fnData.metadata.endpoint.method][this.options.url + url + fnUrl] = fnData;
                        delete fnData.metadata.endpoint;
                    }
                }
            }
        );


        // Se il cluster è abilitato
        if(this.options.cluster != undefined && this.options.cluster.enabled) {
            // Se è il processo primario
            if(cluster.isPrimary) {
                // Dichiaro la funzione per aggiungere un processo figlio
                const spawnWorker = (): Worker => {
                    // Creo il processo figlio
                    const worker = cluster.fork();
                    
                    // Loggo la creazione del nuovo processo figlio
                    if(this.options.log)
                        console.log('[' + worker.process.pid + '] Worker avviato!');

                    // Inserisco il worker nell'array
                    this.workers.push(worker);

                    // Associo l'handler per gestire i messaggi
                    worker.on('message',
                        (message: ClusterMessage | ClusterResponse<T>) => {
                            this.handleClusterMessage(message, worker);
                        }
                    );

                    // Associo l'handler per l'uscita del processo
                    worker.on('exit',
                        (code: number) => {
                            // Rimuovo il worker corrente
                            this.workers.splice(this.workers.findIndex((_worker) => _worker.id === worker.id), 1);

                            // Loggo la distruzione del processo
                            if(this.options.log)
                                console.log('[' + worker.process.pid + '] Worker terminato con codice ' + code + '');
                        
                            // Creo un nuovo worker
                            spawnWorker();
                        }
                    );

                    return worker;
                }

                // Creo i processi figli
                const len: number = (this.options.cluster.length === 'max') ? cpus().length : this.options.cluster.length;

                for(let i=0; i<len; i++)
                    spawnWorker();
            } else {
                process.on('message',
                    async (message: ClusterMessage | ClusterResponse<T>) => {
                        this.handleClusterMessage(message);
                    }
                )
            }
        }


        // Inizializzo i server necessari: HTTP
        let httpServer: http.Server | undefined = undefined;
        if(this.options.http.enabled) {
            const port: number = this.options.http.port == undefined ? 80 : this.options.http.port;

            // Stampo un messaggio informativo
            if(this.options.log && cluster.isPrimary)
                console.log('[' + process.pid + '] Server HTTP avviato sulla porta ' + port);

            if(!this.options.cluster?.enabled || (this.options.cluster?.enabled && cluster.isWorker)) {
                httpServer = http.createServer(
                    async (request, response) => {
                        this.handleHTTP(request, response);
                    }
                );

                httpServer.listen(port);
            }
        }

        // HTTPS
        let httpsServer: https.Server | undefined = undefined;
        if(this.options.https.enabled) {
            const port: number = this.options.https.port == undefined ? 443 : this.options.https.port;

            // Stampo un messaggio informativo
            if(this.options.log && cluster.isPrimary)
                console.log('[' + process.pid + '] Server HTTPS avviato sulla porta ' + port);

            if(!this.options.cluster?.enabled || (this.options.cluster?.enabled && cluster.isWorker)) {
                httpsServer = https.createServer(
                    {
                        key: fs.readFileSync(this.options.https.keyPath),
                        cert: fs.readFileSync(this.options.https.certPath)
                    },
                    async (request, response) => {
                        this.handleHTTP(request, response);
                    }
                );

                httpsServer.listen(this.options.https.port == undefined ? 443 : this.options.https.port);
            }
        }

        // WebSocket
        if(this.options.websocket.enabled) {
            const initWebsocket = async (ws: WebSocket) => {
                // Genero le informazioni relative al websocket
                const wsData: WebsocketData<T> = {
                    id: '',
                    ws: ws,
                    common: (this.options.common == undefined) ? undefined : new this.options.common()
                }
    
                // Genero un ID univoco per il websocket
                do {
                    wsData.id = RestApi.generateId();
    
                    if(wsData.id !== 'broadcast') {
                        const isAvailable = await new Promise<boolean>(
                            (resolve) => {
                                // Genero un id univoco per il messaggio
                                let messageId: string | undefined = undefined;

                                while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                    messageId = RestApi.generateId();
                                
                                // Inizializzo il messaggio
                                const message: ClusterMessage = {
                                    type: 'message',
                                    id: messageId!,
                                    event: 'IS_ID_AVAILABLE',
                                    data: { id: wsData.id }
                                }

                                // Aggiungo il messaggio all'array
                                this.clusterMessages.push({
                                    ...message,
                                    resolve: resolve
                                });

                                // Mando il messaggio al processo principale
                                process.send!(message);
                            }
                        );

                        if(isAvailable)
                            break;
                    }
                } while(wsData.id == 'broadcast' || this.arrayWs.find(ws => ws.id === wsData.id) != undefined);
                
                // Aggiungo le informazioni relative al websocket nell'array
                this.arrayWs.push(wsData);
    
                // Loggo la connessione del websocket
                if(this.options.log)
                    console.log('[' + process.pid + '] Nuovo websocket connesso con id ' + wsData.id);
    
                // Aggiungo l'evento per la ricezione dei messaggi
                ws.on('message',
                    (data) => {
                        this.handleWS(wsData, data);
                    }
                );
    
                // Aggiungo l'evento per rimuovere le informazioni relative al websocket alla chiusura
                ws.on('close',
                    () => {
                        this.arrayWs.splice(this.arrayWs.findIndex(_wsData => wsData.id === _wsData.id), 1);
                    }
                );
            }
    
            if(this.options.websocket.onHttp !== false) {
                if(this.options.log && cluster.isPrimary) 
                    console.log('[' + process.pid + '] Server WS avviato');
                
                if(httpServer != undefined && (!this.options.cluster?.enabled || (this.options.cluster?.enabled && cluster.isWorker))) {
                    let server = new WebSocketServer({ server: httpServer });
                    server.on('connection', initWebsocket);
                }
            }
    
            if(this.options.websocket.onHttps !== false) {
                if(this.options.log && cluster.isPrimary) 
                    console.log('[' + process.pid + '] Server WSS avviato');

                if(httpsServer != undefined && (!this.options.cluster?.enabled || (this.options.cluster?.enabled && cluster.isWorker))) {
                    let server = new WebSocketServer({ server: httpsServer });
                    server.on('connection', initWebsocket);
                }
            }
        }
    }

    /**
     * Decostruttore della classe RestApi
     */
    decostructor(): void {
        if(this.sshClient != undefined)
            this.sshClient.end();
    }


    /**
     * Gestisce una richiesta HTTP
     * @param request La richiesta HTTP da gestire
     * @param response La risposta HTTP da restituire
     */
    protected async handleHTTP(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
        try {
            // Controllo se è una richiesta di upgrade
            if(request.headers.upgrade != undefined) {
                // Se si tratta di upgrade websocket, so come comportarmi
                if(request.headers.upgrade == 'websocket' && this.options.websocket.enabled) {
                    // Controllo ci sia la chiave generata casualmente
                    if(request.headers['sec-websocket-key'] == undefined) {
                        // Se non c'è, rispondo 400 Bad Request
                        response.writeHead(400);
                        return;
                    }

                    // Rispondo secondo il protocollo
                    response.setHeader('Upgrade', 'websocket');
                    response.setHeader('Connection', 'Upgrade');
                    response.setHeader('Sec-Websocket-Accept', crypto.createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', 'binary').digest('base64'));
                    response.writeHead(101); // 101 Switching Protocols
                    response.end();
                    return;
                }

                // Se non è un upgrade a websocket, rispondo 400 Bad Request
                response.writeHead(400);
                response.end();
                return;
            }
            

            // Ottengo il testo del body della richiesta
            const rawBody = await this.getBodyRequest(request);

            // Deserializzo il body
            let body: { [key: string]: any } = this.deserialize(rawBody, request.headers['content-type']);

            // Elimino i parametri dall'url e lo normalizzo
            let url = request.url?.split('?')[0];
            url = url?.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
            url = url?.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
            url = (url === '/') ? '' : url;
            
            if(request.method == undefined || url == undefined)
                throw new RestException('Method or url not defined', 500);
            
            // Se il CORS è abilitato
            if(this.options.cors.enabled) {
                // Se sono specificati dei domini permessi nelle opzioni, controllo che l'origin sia tra questi
                if(this.options.cors.domains == undefined || (request.headers.origin != undefined && this.options.cors.domains.includes(request.headers.origin))) {
                    // Indico che la richiesta è disponibile all'origine corrente e che la risposta potrebbe variare
                    response.setHeader('Access-Control-Allow-Origin', request.headers.origin != undefined ? request.headers.origin : '*');
                    response.setHeader('Vary', 'Origin');
                } else {
                    // Indico che la richiesta è disponibile a tutte le origini
                    response.setHeader('Access-Control-Allow-Origin', '*');
                }

                // Se si tratta di una richiesta OPTIONS, è una richiesta pre-flight
                if(request.method === 'OPTIONS') {
                    // Ottengo tutti i metodi per l'url richiesto e inserisco il relativo header
                    const allowedMethods = [
                        'OPTIONS',
                        ...Object.keys(this.urlMap).filter(
                            (method: string) => {
                                return url! in this.urlMap[method];
                            }
                        )
                    ].join(', ');

                    response.setHeader('Access-Control-Allow-Method', allowedMethods);

                    // Se ci sono degli headers che vengono richiesti
                    if(request.headers['access-control-request-headers'] != undefined) {
                        // Se sono specificati degli headers permessi nelle opzioni
                        if(this.options.cors.headers != undefined) {
                            const headers: Array<string> =  request.headers['access-control-request-headers'].split(',');
                            let permittedHeaders: Array<string> = [];

                            for(let i=0; i<headers.length; i++) {
                                if(this.options.cors.headers.includes(headers[i].trim().toLowerCase()))
                                    permittedHeaders.push(headers[i]);
                            }
                            
                            // Restituisco solo quelli che sono richiesti e permessi
                            response.setHeader('Access-Control-Allow-Headers', permittedHeaders.join(', '));
                        } else {
                            // Altrimenti restituisco in massa gli header richiesti
                            response.setHeader('Access-Control-Allow-Headers', request.headers['access-control-request-headers']);
                        }
                    }
                }
            }

            if(request.method === 'OPTIONS') {
                // Loggo la richiesta
                if(this.options.log)
                    console.log('[' + process.pid + '] Richiesta OPTIONS all\'url "' + url + '"');

                // Inserisco l'header con il codice 204 No Content e termino la richiesta
                response.writeHead(204);
                response.end();

                // Esco dalla funzione in quanto la richiesta è stata completata
                return;
            }


            // Se il metodo è uno gestito dagli endpoint
            if(request.method == 'GET' || request.method == 'POST' || request.method == 'PUT' || request.method == 'DELETE' || request.method == 'PATCH') {
                // Estrapolo i cookie
                let cookie = {};

                if(request.headers.cookie != undefined) {
                    cookie = request.headers.cookie
                        .split(';') // Divido l'header in modo da ottenere ogni cookie singolo
                        .map((cookie) => cookie.split('=')) // Divido ogni cookie singolo per nome e valore
                        .reduce( // Inserisco ogni cookie per nome: valore in un oggetto vuoto
                            (previousValue: any, currentValue: any) => {
                                previousValue[ decodeURIComponent( currentValue[0].trim() ) ] = decodeURIComponent( currentValue[1].trim() );
                                return previousValue;
                            },
                        {});
                }
                
                // Dichiaro le funzioni per gestire i cookie
                const getCookie = () => cookie;
                const setCookie = (name: string, value: string, httpOnly: boolean = true, secure: boolean = true, expires: Date | undefined = undefined, domain: string | undefined = undefined, sameSite: 'Strict' | 'Lax' | 'None' | undefined = undefined): boolean => {
                    // Inizializzo il valore del cookie con il nome e il valore
                    let cookieValue = name + '=' + value;

                    // Aggiungo l'attributo Secure
                    if(secure)
                        cookieValue += '; Secure';

                    // Aggiungo l'attributo HttpOnly
                    if(httpOnly)
                        cookieValue += '; HttpOnly';

                    // Aggiungo l'attributo SameSite
                    if(sameSite)
                        cookieValue += '; SameSite=' + sameSite;
                    
                    // Aggiungo l'attributo Domain
                    if(domain !== undefined)
                        cookieValue += '; Domain=' + domain;

                    // Aggiungo l'attributo Expires
                    if(expires !== undefined)
                        cookieValue += '; Expires=' + expires.toUTCString();

                    // Scrivo il cookie sull'header
                    if(response != undefined) {
                        response.setHeader('Set-Cookie', cookieValue);
                        return true;
                    }

                    return false;
                }

                // Loggo la richiesta
                if(this.options.log)
                    console.log('[' + process.pid + '] Richiesta HTTP ' + request.method + ' all\'url "' + url + '"');

                // Richiamo l'endpoint
                let requestResult = await this.call(request.method, url, body, undefined, undefined, getCookie, setCookie);
                
                // Stampo la risposta nella richiesta HTTP
                let formattedResponse = this.formatResult(requestResult);
                let serializedResponse = this.serialize(formattedResponse);
                
                response.writeHead(200, undefined, {'content-type': serializedResponse.type});
                response.end(serializedResponse.content);

                // Esco dalla funzione in quanto la richiesta è stata completata
                return;
            }

            // Il server non è in grado di rispondere alla richiesta, lancio un'eccezione
            throw new RestException('The server could\'t understand the request', 400);
        } catch (exception: any) {
            if(exception instanceof Error) 
                exception = new RestException(exception.message, 500);
            else if(typeof exception === 'string')
                exception = new RestException(exception, 500);
            else if(!(exception instanceof RestException))
                exception = new RestException('500 Internal Server Error', 500);

            if(exception instanceof RestException) {
                // Stampo l'errore nella richiesta HTTP
                let formattedResponse = await this.serialize(this.formatError(exception));

                response.writeHead(exception.getResponseCode(), undefined, {'content-type': formattedResponse.type});
                response.end(formattedResponse.content);
            }
        }
    }

    /**
     * Gestire una richiesta websocket
     * @param wsData I dati correlati al websocket che esegue la richiesta
     * @param data I dati della richiesta
     */
    protected async handleWS(wsData: WebsocketData<T>, data: Buffer | ArrayBuffer | Buffer[]): Promise<void> {
        let message = <WebsocketMessage> this.deserialize(data, this.contentType[this.options.response]);

        // Normalizzo l'url
        message.url = message.url.split('?')[0];
        message.url = message.url.startsWith('/') ? message.url.slice(1) : message.url; // Rimuovo lo slash all'inizio
        message.url = message.url.endsWith('/') ? message.url : message.url + '/'; // Inserisco lo slash alla fine
        message.url = (message.url === '/') ? '' : message.url;
        
        // Loggo la richiesta
        if(this.options.log)
            console.log('[' + process.pid + '] Richiesta Websocket ' + message.method + ' all\'url "' + message.url + '"');

        let response = {
            id: message.id, 
            ...(
                await new Promise<any>(
                    (resolve) => {
                        this.call(message.method, message.url, message.body, wsData.common, wsData.id).then(
                            (response) => {
                                resolve(this.formatResult(response));
                            }
                        ).catch(
                            (error) => {
                                resolve(this.formatError(error));
                            }
                        )
                    }
                )
            )
        }

        let formattedResponse = this.serialize(response);
        wsData.ws.send(formattedResponse.content);
    }





    /**
     * Gestisce una chiamata API con la relativa autenticazione
     * @param method Il metodo della chiamata API
     * @param url L'url della chiamata API
     * @param body Il body passato alla chiamata API
     * @param common L'oggetto da passare in this.common
     * @param websocketId L'id del websocket
     * @param getCookie La funzione da utilizzare per ottenere l'oggetto dei cookie. Disponibile solo per le richieste HTTP.
     * @param setCookie La funzione da utilizzare per impostare un cookie. Disponibile solo per le richieste HTTP.
     * @returns Un oggetto formattato con le funzioni formatResult e formatError
     */
    protected async call(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, body: { [key: string]: any } = {}, common: T | undefined = (this.options.common == undefined) ? undefined : new this.options.common(), websocketId?: string, getCookie?: () => { [key: string]: string }, setCookie?: (name: string, value: string, httpOnly: boolean, secure: boolean, expires?: Date, domain?: string, sameSite?: 'Strict' | 'Lax' | 'None') => boolean): Promise<any> {
        // Dichiaro la connessione all'esterno del try-catch per la chiusura
        let connection: undefined | mysql.Connection = undefined;

        try {
            // Controllo se l'endpoint esiste
            if(this.urlMap[method] == undefined || this.urlMap[method][url] == undefined)
                throw new RestException('404 Not Found', 404);

            // Trovo la funzione corrispondente al metodo e all'url
            let fnData: EndpointData<T> = this.urlMap[method][url];
 
            // Inizializzo i valori nel Controller
            connection = await this.getConnection();

            const tmpThis: any = {
                body: Object.freeze(body),
                websocketId: websocketId,
                getCookie: getCookie,
                setCookie: setCookie,
                connection: connection,
                api: this,
                common: common,
                metadata: {} 
            }

            Object.getOwnPropertyNames(fnData.controller.prototype).filter(
                (name) => {
                    return name !== 'constructor' &&
                            typeof (<any> fnData.controller.prototype)[name] === "function" && 
                            !(<any> fnData.controller.prototype)[name].isStatic;
                }
            ).forEach(
                (fnName) => {
                    tmpThis[fnName] = (...args: any) => {
                        return (<any> fnData.controller.prototype)[fnName].apply(tmpThis, args);
                    }
                }
            );


            // Controllo se la funzione attuale contiene check
            if(this.options.auth != undefined && (fnData.metadata.check != undefined || this.options.auth.defaultFnNames != undefined)) {
                let fnNames: string[] = fnData.metadata.check != undefined ?
                                          fnData.metadata.check.functions :
                                          (this.options.auth.defaultFnNames != undefined ? this.options.auth.defaultFnNames : []);

                let mustHaveConfirmFromAll: boolean = fnData.metadata.check != undefined ?
                                                        fnData.metadata.check.mustHaveConfirmFromAll :
                                                        (this.options.auth.mustHaveConfirmFromAll != undefined ? this.options.auth.mustHaveConfirmFromAll : true);

                let authenticated: boolean = fnNames.length > 0 ? false : true;

                if(this.authFns != undefined)
                    for(let i=0; i<fnNames.length; i++) {
                        let fnCheckData = this.authFns[fnNames[i]];
                        let args = this.getArgsFromRequestBody(fnCheckData, body);
                        let result: boolean = (await fnCheckData.function.apply(tmpThis, args));

                        if(!mustHaveConfirmFromAll && result) {
                            authenticated = true;
                            break;
                        }
                        
                        if(mustHaveConfirmFromAll && !result) {
                            authenticated = false;
                            break;
                        }

                        if(fnNames.length - 1 === i) {
                            authenticated = true;
                            break;
                        }
                    }
                
                // Controllo se l'autenticazione è fallita
                if(!authenticated)
                    throw new RestException('Authentication not valid', 401);
            }
            
            // Estrapolo gli argomenti e richiamo la funzione
            let args = this.getArgsFromRequestBody(fnData, body);
            let result = await fnData.function.apply(tmpThis, args);

            return result;
        } catch (exception: any) {
            if(exception instanceof Error) 
                exception = new RestException(exception.message, 500);
            else if(typeof exception === 'string')
                exception = new RestException(exception, 500);
            else if(!(exception instanceof RestException))
                exception = new RestException('500 Internal Server Error', 500);

            // Sollevo l'eccezione, ora castata a RestError
            throw exception;
        } finally {
            connection?.end();
        }
    }

    /**
     * Formatta il risultato di una chiamata API in un oggetto
     * @param obj Il risultato della chiamata API
     * @returns Un oggetto da restituire come risposta alla chiamata API
     */
    protected formatResult(obj: any): any {
        return { result: obj }
    }

    /**
     * Formatta un errore durante una chiamata API in un oggetto
     * @param err L'errore nella chiamata API
     * @returns Un oggetto da restituire come risposta alla chiamata API
     */
    protected formatError(err: RestException): any {
        return {
            error: {
                message: err.getMessage(),
                field: err.getField(),
                responseCode: err.getResponseCode()
            }
        }
    }
    


    // TODO: Controllare che tipo è "Data" nell'evento data della request
    protected async getBodyRequest(request: http.IncomingMessage): Promise<Buffer> {
        return new Promise<Buffer> (
            (resolve) => {
                // A seconda del metodo, gestisco la richiesta
                switch(request.method) {
                    case 'GET':
                        // Divido l'url in due, ottenendo i parametri
                        let params = request.url?.split('?', 2);

                        // Indico i parametri come il body della richiesta
                        if(params && params.length > 1)
                            resolve(Buffer.from(params[1]));

                        resolve(Buffer.from(''));
                        break;

                    default:
                        // Dichiaro la variabile dove contenere il body della richiesta
                        let body: any[] = [];

                        // Quando ricevo dei dati, li aggiungo alla stringa body
                        request.on('data',
                            (data) => {
                                body.push(data);
                                
                                // TODO
                                // Troppi dati per una POST, termino la connessione
                                // 1e6 === 1 * Math.pow(10, 6) === 1 * 1000000 ~~~ 1MB
                                //if (body.length > 1e6)
                                //    request.socket.destroy();
                            }
                        );

                        request.on('end',
                            () => {
                                resolve(Buffer.concat(body));
                            }
                        );

                        break;
                }
            }
        );
    }

    /**
     * Deserializza un buffer di dati, a seconda del content type
     * @param rawBody Il Buffer da deserializzare
     * @param contentType Il tipo di contenuto nel buffer
     * @returns L'oggetto, trasposto dal buffer, deserializzato
     */
    protected deserialize(rawBody: Buffer | ArrayBuffer | Buffer[], contentType?: string): { [key: string]: any } {
        // Se è un array, è per forza di Buffer: lo converto in Buffer
        if(Array.isArray(rawBody))
            rawBody = Buffer.concat(rawBody);

        // Se non sono presenti byte nel Buffer, restituisco un oggetto vuoto
        if(rawBody instanceof Buffer && rawBody.length === 0)
            return {};
        else
            if(rawBody.byteLength === 0)
                return {};
        
        switch(contentType) {
            case 'application/json':
                return JSON.parse(rawBody.toString());

            case 'application/bson':
                let tmpBody: Array<{ [key: string]: any }> = [];
                BSON.deserializeStream(rawBody, 0, 1, tmpBody, 0, { allowObjectSmallerThanBufferSize: true });
                return tmpBody[0];

            case 'form-data':
                // TODO
                break;

            case undefined:
            case 'x-www-form-urlencoded':
            default:
                // Inizializzo body
                let body: { [key: string]: any } = {};

                // Per ogni parametro, divisa da &, ottengo nome e valore
                rawBody.toString().split('&').forEach(
                    (param: string) => {
                        // Divido il parametro con "=" e ottengo il valore
                        let splittedParam = param.split('=', 2);
                        let value = decodeURIComponent(splittedParam[1]);

                        // Ottengo il nome
                        let name = decodeURIComponent(splittedParam[0]);
                                                    
                        // Se c'è almeno un [, analizzo il contenuto del nome
                        let squareOpenIndex = name.indexOf('[');

                        if(squareOpenIndex !== -1) {
                            // Estrapolo il nome iniziale del parametro
                            let firstName = name.slice(0, squareOpenIndex);
                            name = name.slice(firstName.length);

                            // Estrapolo tutti gli altri nomi dei parametri tra [ e ]
                            let names = [firstName];
                            
                            do {
                                let currentName = name.slice(name.indexOf('[') + 1, name.indexOf(']'));
                                name = name.slice(currentName.length + 2);

                                names.push(currentName);
                            } while((squareOpenIndex = name.indexOf('[')) !== -1);

                            // Dichiaro l'oggetto corrente, che cambierà ad ogni ciclo
                            let currentObj: any = body;
                            
                            // Elimino dall'array ogni valore che è già presente in params
                            for(let i=0; i<names.length; i++) {
                                // Dichiaro il nome corrente
                                let name = names[i];

                                // Controllo se è già presente in currentObj
                                if(name in currentObj) {
                                    // Aggiorno il nuovo oggetto
                                    currentObj = currentObj[name];
                                    
                                    // Rimuovo name da names
                                    names.shift();
                                } else
                                    // Altrimenti esco dal ciclo
                                    break;
                            }
                            
                            // A partire dal primo oggetto esistente in params, creo gli altri e ne inserisco il valore
                            names.forEach(
                                (name, index) => {
                                    // Se è l'ultimo indice, devo inserire il valore all'interno di currentObj
                                    if(index === names.length - 1) {
                                        if(Array.isArray(currentObj))
                                            currentObj.push(value);
                                        else
                                            currentObj[name] = value;
                                    } else {
                                        // Altrimenti devo inizializzare un oggetto o array, aggiornando currentObj
                                        currentObj[name] = (names[index + 1] === '') ? [] : {};
                                        currentObj = currentObj[name];
                                    }
                                }
                            );
                        } else
                            // Altrimenti inserisco direttamente la variabile
                            body[name] = value;
                    }
                );

                return body;
        }

        return {};
    }

    /**
     * Formatta la risposta, in accordo al valore in this.responseType
     * @param obj Il valore da formattare
     * @returns Un oggetto con la risposta formattata e il suo content-type
     */
    protected serialize(obj: any): { type: string, content: Buffer } {
        switch(this.options.response) {
            case 'json':
                obj = JSON.stringify(obj);
                break;

            case 'bson':
                obj = BSON.serialize(obj);
                break;
        }

        return {
            content: obj,
            type: this.contentType[this.options.response]
        }
    }



    /**
     * Estrapola gli argomenti da una funzione
     * @param controller Il controller a cui appartiene la funzione
     * @param fn La funzione dal quale estrarre i parametri
     * @returns Un'array di parametri, con il nome, valore di default e tipo
     */
    protected getArgsFromFunction(controller: typeof Controller<T>, fn: Function): Argument[] {
        let fnSignature: string = fn.toString().split('(', 2)[1].split(')', 2)[0];
        let types: any = Reflect.getMetadata("design:paramtypes", controller.prototype, fn.name);

        //if(types === undefined)
        //    console.warn('Function ' + fn.name + ' in ' + controller.name + ' doesn\'t have parameter types');

        return fnSignature.length === 0 ? [] : fnSignature.split(',').map(
            (args, index) => {
                let splitted: string[] = args.trim().split('=');
                let type: string = (types == undefined) ?
                                   undefined : (
                                                types[index] == undefined ?
                                                'null' : (
                                                           ['String', 'Number', 'Boolean', 'Array'].includes(types[index].name) ?
                                                           types[index].name.toLowerCase() :
                                                           types[index].name
                                                         )
                                               );

                return {
                    name: splitted[0].trim(),
                    value: eval(splitted[1]?.trim()),
                    hasDefaultValue: splitted[1] != undefined,
                    type: type
                }
            }
        );
    }

    /**
     * Estrapola un'array di parametri per una funzione, da un body
     * @param fnData I dati riguardanti la funzione
     * @param body Il body da cui estrapolare i dati
     * @returns Restituisce un'array di dati presi dal body, nell'ordine richiesto dalla funzione
     */
    protected getArgsFromRequestBody(fnData: FunctionData<T>, body: any): Array<any> {
        // Ottengo gli argomenti, tratti dall'oggetto body
        let args: Array<any> = [];
    
        // Se ci sono dei parametri e la funzione necessita di argomenti, li parso
        if(fnData.arguments.length > 0 && body !== undefined)
            fnData.arguments.forEach(
                (arg: Argument) => {
                    // Se è presente tra i parametri della richiesta, lo inserisco
                    if(arg.name in body) {
                        let varInBody: any = body[arg.name];
                        let typeOfVar: 'string' | 'number' | 'bigint' | 'boolean' | 'symbol' | 'undefined' | 'object' | 'function' = typeof varInBody;

                        if(arg.type != undefined && ((['string', 'boolean', 'number'].includes(typeOfVar) && arg.type != typeOfVar) || (arg.type == 'array' && !Array.isArray(varInBody))))
                            throw new RestException('Parameter ' + arg.name + ' don\'t match type');
                        
                        /*
                        try {
                            varInBody = Reflect.construct(eval(arg.type), varInBody);
                        } catch (exception) {
                            throw new RestError('Parameter ' + arg.name + ' don\'t match type: forced cast throw error');
                        }
                        */
                       
                        args.push(varInBody);
                    } else {
                        // Altrimenti controllo se ha un valore di dafault
                        if(arg.hasDefaultValue)
                            args.push(arg.defaultValue);
                        else {
                            // Non c'è un parametro richiesto, lancio un'eccezione
                            throw new RestException('Parameter ' + arg.name + ' missing', 400);
                        }
                    }
                }
            );
        else
            // Se non ci sono parametri, controllo se c'è almeno un'argomento obbligatorio
            if(fnData.needAtLeastOneArgument) {
                // Mancano degli argomenti, lancio un'eccezione
                throw new RestException('Missing parameters', 400);
            }

        return args;
    }


    /**
     * Crea una connessione al database, se i parametri sono stati specificati
     * @returns La connessione al database o undefined
     */
    protected async getConnection(): Promise<mysql.Connection | undefined> {
        if(this.options.database == undefined)
            return undefined;

        let stream: ssh2.ClientChannel | undefined = undefined;

        // Se sono presenti opzioni per il tunnel ssh
        if(this.options.database.ssh != undefined) {
            // Se il client ssh non è ancora stato inizializzato, lo inizializzo
            if(this.sshClient == undefined) {
                this.sshClient = new ssh2.Client();
        
                // Mi connetto al'ssh
                await new Promise<void>(
                    (resolve, reject) => {
                        this.sshClient!.on('ready', resolve);
                        this.sshClient!.on('error', reject);

                        this.sshClient!.connect({
                            host: this.options.database!.ssh!.host,
                            port: this.options.database!.ssh!.port,
                            username: this.options.database!.ssh!.username,
                            password: this.options.database!.ssh!.password,
                            privateKey: (this.options.database!.ssh!.privateKeyPath != undefined && fs.existsSync(this.options.database!.ssh!.privateKeyPath)) ? fs.readFileSync(this.options.database!.ssh!.privateKeyPath!) : undefined
                        });
                    }
                );
            }

            // Forward traffic to the database server
			stream = await new Promise(
				(resolve, reject) => {
					this.sshClient!.forwardOut(this.options.database!.ssh!.host, 3306, '127.0.0.1', 3306, // your-database-host
						(err, channel) => {
							if (err) {
								reject(err);
							} else {
								resolve(channel);
							}
						},
					);
				}
			);
        }

        // Creo una connessione al database, utilizzando lo stream ssh se presente
        return await mysql.createConnection({
            connectionLimit: this.options.database.connectionLimit,
            host: this.options.database.host,
            user: this.options.database.user,
            password: this.options.database.password,
            database: this.options.database.database,
            stream: stream
        });
    }


    /**
     * Ottiene un'array di websocket con i relativi dati collegati
     */
    public async getWebsocket(): Promise<Array<{ id: string, common?: T }>> {
        if(this.options.cluster?.enabled === true) {
            // Inizializzo il messaggio
            const message: ClusterMessage = {
                type: 'message',
                event: 'GET_ALL_WEBSOCKET'
            }

            if(cluster.isPrimary)
                return <any> (await this.handleClusterMessage(message))!.data;
            else
                return new Promise<Array<{ id: string, common: T }>>(
                    (resolve) => {
                        // Genero un id univoco per il messaggio
                        let messageId: string | undefined = undefined;

                        while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                            messageId = RestApi.generateId();
                        
                        // Aggiungo il messaggio all'array
                        this.clusterMessages.push({
                            ...message,
                            resolve: resolve
                        });

                        // Mando il messaggio al processo principale
                        process.send!(message);
                    }
                );
        }

        return this._getWebsocket();
    }

    protected async _getWebsocket(): Promise<Array<{ id: string, common?: T }>> {
        return this.arrayWs.map(
            (wsData) => {
                return {
                    id: wsData.id,
                    common: wsData.common
                }
            }
        )
    }


    /**
     * Emette un evento per uno o più websocket
     * @param id L'id o gli ids a cui emettere l'evento. Se è specificato "breadcast", viene mandato a tutti i websocket
     * @param event Il nome dell'evento da emettere
     * @param data I dati relativi all'evento
     */
    public async emit(id: string | string[] | 'broadcast', event: string, data: any) {
        if(this.options.cluster?.enabled === true) {
            const message: ClusterMessage = {
                type: 'message',
                event: 'EMIT',
                data: {
                    ids: id,
                    event: event,
                    data: data
                }
            };

            if(cluster.isPrimary)
                this.handleClusterMessage(message);    
            else
                process.send!(message);
        } else
            this._emit(id, event, data);
    }

    protected async _emit(id: string | string[] | 'broadcast', event: string, data: any) {
        if(!Array.isArray(id) && id !== 'broadcast')
            id = [ id ];
            
        const buffer: Buffer = (await this.serialize({ event: event, data: data })).content;
        for(const wsData of this.arrayWs)
            if(id === 'broadcast' || id.includes(wsData.id))
                wsData.ws.send(buffer);
    }



    /**
     * Gestisce i messaggi in arrivo dal cluster e ne restituisce una risposta, se prevista dal protocollo.
     * @param message La stringa del messaggio appena arrivata
     * @param worker Se il messaggio proviene da un processo figlio, la sua istanza per restituire una risposta
     * @returns La risposta del messaggio o void se non è prevista
     */
    protected async handleClusterMessage(message: ClusterMessage | ClusterResponse<T>, worker?: Worker): Promise<ClusterResponse<T> | void> {
        // Se si tratta di un messaggio, rispondo opportunamente al tipo
        if(message.type === 'message')
            if(cluster.isPrimary) {
                switch(message.event) {
                    case 'IS_ID_AVAILABLE': {
                        const promises: Array<Promise<boolean>> = [];
                        const id: string = message.data!.id;
    
                        // Per ogni processo figlio
                        this.workers.forEach(
                            (worker) => {
                                // Inserisco in ids la promise in attesa degli id
                                promises.push(
                                    new Promise<boolean>(
                                        (resolve) => {
                                            // Genero un id univoco per il messaggio
                                            let messageId: string | undefined = undefined;
    
                                            while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                                messageId = RestApi.generateId();
                                            
                                            // Inizializzo il messaggio
                                            const message: ClusterMessage = {
                                                type: 'message',
                                                id: messageId!,
                                                event: 'IS_ID_AVAILABLE',
                                                data: { id: id }
                                            }
    
                                            // Aggiungo il messaggio all'array
                                            this.clusterMessages.push({
                                                ...message,
                                                resolve: resolve
                                            });
    
                                            // Mando il messaggio al worker
                                            worker.send(message)
                                        }
                                    )
                                )
                            }
                        );
    
                        // Controllo che tutti abbiano dato l'ok
                        const isAvailable = (await Promise.all(promises)).every(available => available);
    
                        // Costruisco la risposta
                        const response: ClusterResponse<T> = {
                            type: 'response',
                            id: message.id,
                            data: isAvailable
                        }
    
                        // Mando la risposta al worker
                        if(worker != undefined)
                            worker.send(response);

                        // Restituisco la risposta
                        return response;
                    }
    
                    case 'GET_ALL_WEBSOCKET':
                        const promises: Array<Promise<{ id: string, common: T }>> = [];
                    
                        // Per ogni processo figlio
                        this.workers.forEach(
                            (worker) => {
                                // Inserisco in ids la promise in attesa degli id
                                promises.push(
                                    new Promise<{ id: string, common: T }>(
                                        (resolve) => {
                                            // Genero un id univoco per il messaggio
                                            let messageId: string | undefined = undefined;
    
                                            while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                                messageId = RestApi.generateId();
                                            
                                            // Inizializzo il messaggio
                                            const message: ClusterMessage = {
                                                type: 'message',
                                                event: 'GET_ALL_WEBSOCKET',
                                                id: messageId!
                                            }
    
                                            // Aggiungo il messaggio all'array
                                            this.clusterMessages.push({
                                                ...message,
                                                resolve: resolve
                                            });
    
                                            // Mando il messaggio al worker
                                            worker.send(message)
                                        }
                                    )
                                )
                            }
                        );
    
                        // Costruisco la risposta
                        const response: ClusterResponse<T> = {
                            type: 'response',
                            id: message.id!,
                            data: (await Promise.all(promises)).flat()
                        }
    
                        // Mando la risposta al worker
                        if(worker != undefined)
                            worker.send(response);

                        // Restituisco la risposta
                        return response;
    
                    case 'EMIT':
                        // Controllo che non venga usato il nome * per non confondere l'accesso a tutti gli eventi dal client
                        if((Array.isArray(message.data.ids) && message.data.ids.includes('*')) || message.data.ids === '*')
                            throw new Error('You can\'t use the * (wildcard) as a name of event');
    
                        // Per ogni processo figlio
                        this.workers.forEach(
                            (worker) => {
                                // Mando il messaggio al worker
                                worker.send({
                                        type: 'message',
                                        event: 'EMIT',
                                        data: message.data
                                })
                            }
                        );
    
                        break;
                }
            } else {
                switch(message.event) {
                    case 'IS_ID_AVAILABLE': 
                        // Ottengo l'id del nuovo websocket
                        const id: string = message.data!.id;

                        // Controllo se l'id è disponibile sul worker corrente
                        const isAvailable: boolean = !this.arrayWs.some(wsData => wsData.id === id);

                        // Creo la risposta
                        const response: ClusterResponse<T> = {
                            type: 'response',
                            id: message.id,
                            data: isAvailable
                        }

                        // Invio la risposta al processo principale
                        process.send!(response);
                        break;

                    case 'GET_ALL_WEBSOCKET': {
                        // Creo la risposta
                        const response: ClusterResponse<T> = {
                            type: 'response',
                            id: message.id!,
                            data: await this._getWebsocket()
                        }

                        // Invio la risposta al processo principale
                        process.send!(response);
                        break;
                    }

                    case 'EMIT':
                        this._emit(message.data.ids, message.data.event, message.data.data);
                        break;
                }
            }
        else if(message.type === 'response') {
            // Se si tratta di una risposta, controllo se c'è un messaggio al quale rispondere
            for(let i=0; i<this.clusterMessages.length; i++) {
                const message = this.clusterMessages[i];

                // Se l'id coincide
                if(message.id === message.id) {
                    // Termino la promise
                    message.resolve(message.data);

                    // Rimuovo il messaggio dall'array
                    this.clusterMessages.splice(i, 1);

                    // Esco dal ciclo
                    break;
                }
            }
        }
    }

    /**
     * Genera un id identificativo per i websocket o i messaggi cluster
     * @returns Una stringa generata casualmente
     */
    protected static generateId(): string {
        const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let id = '';

        for(let i=0; i<20; i++)
            id += characters.charAt(Math.floor(Math.random() * characters.length));
        
        return id;
    }
}