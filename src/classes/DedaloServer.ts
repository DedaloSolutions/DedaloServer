import * as http from 'node:http'
import * as https from 'node:https';
import * as fs from 'node:fs';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import cluster, { Worker } from 'node:cluster';
import { cpus } from 'node:os';

import 'reflect-metadata';
import { WebSocketServer, WebSocket } from 'ws';

import Controller from './Controller';
import DedaloServerException from './DedaloServerException';

import Argument from '../interfaces/Argument';
import ClientOptions from '../interfaces/ClientOptions';
import ClusterMessage from '../interfaces/ClusterMessage';
import ClusterResponse from '../interfaces/ClusterResponse';
import Options from '../interfaces/Options';
import EndpointData from '../interfaces/EndpointData';
import FunctionData from '../interfaces/FunctionData';
import WebsocketData from '../interfaces/WebsocketData';
import WebsocketMessage from '../interfaces/WebsocketMessage';

import controllerSymbol from '../decorators/Url/Symbol';
import endpointSymbol from '../decorators/Endpoint/Symbol';
import authSymbol from '../decorators/Middleware/Symbol';
import parametersSymbol from '../decorators/Parameters/Symbol';
import metadataSymbol from '../decorators/Metadata/Symbol';
import miscellaneousSymbol from '../decorators/Miscellaneous/Symbol';

import Formatter from '../interfaces/Formatter';
import WebsocketHandshakeMessage from '../interfaces/WebsocketHandshakeMessage';

import ConcatMiddleware from './ConcatMiddleware';
import and from '../functions/and';
import WebsocketRequestMessage from '../interfaces/WebsocketRequestMessage';
import WebsocketPingMessage from '../interfaces/WebsocketPingMessage';


// Eccezioni
const MethodOrUrlUndefinedException = new DedaloServerException('Method or url not defined', 500);
const UrlNotFoundException = new DedaloServerException('Not found', 404);
const UnauthorizatedException = new DedaloServerException('Authentication not valid', 401);
const CannotHandleRequestException = new DedaloServerException('The server could\'t understand the request', 400);
const GenericException = new DedaloServerException('Internal Server Error', 500);
const CannotDeserializeException = new DedaloServerException('Impossible to parse body', 500);
const CannotSerializeException = new DedaloServerException('Impossible to serialize response', 500);
const BodyTooLargeException = new DedaloServerException('Request body too large', 413);
const MissingParameterException = new DedaloServerException('Parameter missing', 400);


export default class DedaloServer<T> {
    // Opzioni generiche
    protected name: string;
    protected url: string; // L'url iniziale delle api
    protected responseType: string = 'application/json'; // Il tipo di risposta da restituire 

    // Configurazione HTTP
    protected cors: { enabled: false } | { enabled: true, domains?: Array<string>, headers?: Array<string> };
    protected maxPostLength: number = 1e6; // Massima lunghezza di una POST (default: 1e6)

    // Mappa degli endpoint
    protected urlMap: {
        [method: string]: Array<EndpointData<T>> 
    };
    protected controllerFns: {
        [controllerName: string]: Array<{ name: string, instance: Function }>
    }

    // Mappa dei tipi di file
    protected mimeTypes: { [key: string]: string } = {
        // Testo
        ".html": "text/html",
        ".htm": "text/html",
        ".css": "text/css",
        ".csv": "text/csv",
        ".txt": "text/plain",
        ".xml": "text/xml",
      
        // Immagini
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
        ".bmp": "image/bmp",
        ".webp": "image/webp",
        ".tiff": "image/tiff",
        ".ico": "image/vnd.microsoft.icon",
        
        // Audio
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".ogg": "audio/ogg",
        ".midi": "audio/midi",
        ".flac": "audio/flac",
      
        // Video
        ".mp4": "video/mp4",
        ".avi": "video/x-msvideo",
        ".mov": "video/quicktime",
        ".wmv": "video/x-ms-wmv",
        ".mkv": "video/x-matroska",
        ".webm": "video/webm",
        ".flv": "video/x-flv",
      
        // Applicazione
        ".pdf": "application/pdf",
        ".json": "application/json",
        ".js": "application/javascript",
        ".wasm": "application/wasm",
        ".zip": "application/zip",
        ".tar": "application/x-tar",
        ".rar": "application/vnd.rar",
        ".7z": "application/x-7z-compressed",
        ".gz": "application/gzip",
      
        // Formati Office
        ".doc": "application/msword",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xls": "application/vnd.ms-excel",
        ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".ppt": "application/vnd.ms-powerpoint",
        ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      
        // Formati OpenDocument
        ".odt": "application/vnd.oasis.opendocument.text",
        ".ods": "application/vnd.oasis.opendocument.spreadsheet",
      
        // Font
        ".woff": "font/woff",
        ".woff2": "font/woff2",
        ".ttf": "font/ttf",
        ".otf": "font/otf",
      
        // Altri
        ".exe": "application/vnd.microsoft.portable-executable",
        ".svg": "image/svg+xml",
        ".eot": "application/vnd.ms-fontobject"
    };

    // Opzioni di autorizzazione
    protected middlewareFns: { [key: string]: FunctionData<T> } = {}; // Funzioni di autorizzazione
    protected defaultMiddlewares: string | ConcatMiddleware | null; // Opzioni di autorizzazione

    // Opzioni Server
    protected http: { enabled: false } | { enabled: true, port?: number };
    protected https: { enabled: false } | { enabled: true, port?: number, keyPath: string, certPath: string };
    protected websocket: ({ enabled: false } | { enabled: true, onHttp?: boolean | number, onHttps?: boolean }) & { reverseClients?: Array<ClientOptions> };

    // Cluster
    protected clusterWorkers: Array<Worker>; // Array di processi figli, se il cluster è attivo
    protected clusterMessages: Array<ClusterMessage & { resolve: (data: any) => void }>; // Coda per i messaggi del cluster
    protected clusterOpt: { enabled: false } | { enabled: true, length: number | 'max' }; // Opzioni per il cluster

    // Websocket
    protected websocketClients: Array<WebsocketData<T>>; // Array di websocket connessi
    protected readonly websocketContentType: string = 'application/json';
    protected readonly websocketBoundary: Buffer = Buffer.from('\r\n');

    // Storage
    protected session?: new () => T;

    // Altre Opzioni 
    protected directories?: Array<{ path: string, url: string }>;
    protected log: boolean;

    // Formattatori
    protected formatters: { [mimeType: string]: Formatter } = {
        'application/json': {
            fromBuffer: (value) => {
                return JSON.parse(value.toString())
            },
            toBuffer: (value: any) => {
                return Buffer.from(JSON.stringify(value));
            }
        },
        'multipart/form-data': {
            check: (contentType: string) => {
                return contentType.startsWith('multipart/form-data');
            },
            fromBuffer: (value, contentType: string) => {
                const str = value.toString();

                // Dichiaro i due oggetti che restituirò alla fine della funzione
                const fields: { [key: string]: any } = {};
                
                // Ottengo il "boundary", cioè il valore secondo cui dividere il body
                const match = contentType.match(/(?:boundary=)([\w-]+)/);
                const boundaryStr = (match && match.length > 1) ? match[1] : undefined;

                // Se non c'è, non so come parsare il contenuto
                if(boundaryStr == undefined)
                    throw new DedaloServerException('Cannot get boundary of form-data', 400);

                // Ottengo boundary e ritorno a capo come buffers
                const returnLine = Buffer.from('\r\n');
                const doubleReturnLine = Buffer.concat([ returnLine, returnLine ]);
                const boundary = Buffer.concat([ Buffer.from('--' + boundaryStr), returnLine ]);
                const endBoundary = Buffer.from('\r\n--' + boundaryStr);

                // Dichiaro un indice di inizio per la ricerca all'interno del buffer
                let startIndex: number = -1;

                while(startIndex < value.length) {
                    // Cerco l'istanza successiva della stringa boundary
                    startIndex = value.indexOf(boundary, startIndex + 1);

                    // 
                    if(startIndex === -1)
                        break;

                    // Estrapolo l'intestazione
                    const endHeader = value.indexOf(doubleReturnLine, startIndex); // Trovo l'indice di divisione per l'intestazione
                    const bufferHeader = value.slice(startIndex + boundary.length, endHeader); // Ottengo dall'inizio parte (startIndex), saltando divisore e a capo (+2), fino alla fine dell'header
                    const headersArr = bufferHeader.toString().split('\r\n');

                    // Dichiaro l'oggetto che andrà a contenere le informazioni dell'header
                    const headers: { [key: string]: { value: string, parameters: { [key: string]: string | number } } } = {};

                    // Divido per ogni parte
                    for(const header of headersArr) {
                        // Ottengo il nome e il valore dell'header
                        const headerData = header.split(';', 1)[0];
                        const splittedHeaderData = headerData.split(':');
                        const name: string = splittedHeaderData[0].trim().toLowerCase();
                        const value: string = splittedHeaderData[1].trim().toLowerCase();

                        // Estrapolo la stringa di parametri
                        const parameters: { [key: string]: string | number } = {};
                        const parametersStr = header.substring(headerData.length + ';'.length);

                        let index: number = 0;
                        
                        while(index < parametersStr.length) {
                            // Estrapolo il nome del parametro
                            let name: string = '';

                            while(parametersStr[index] !== '=') {
                                name += parametersStr[index];
                                index++;
                            }

                            // Estrapolo il valore del parametro
                            let value: string = '';
                            let insideQuotation: boolean = false;

                            while(true) {
                                // Salto "="
                                index++;

                                // Utilizzo un boolean per sapere se considerare o meno il carattere di fine ";"
                                if(parametersStr[index] === '"') {
                                    insideQuotation = !insideQuotation;
                                    continue;
                                }

                                // Se il carattere è ";" e non sono tra virgolette, oppure sono alla fine dei parametri
                                if(parametersStr[index] === ';' && !insideQuotation || index >= parametersStr.length - 1)
                                    // Esco
                                    break;

                                // Aggiungo il carattere corrente
                                value += parametersStr[index];
                            }

                            // Salto la ";"
                            index++;

                            // Inserisco il parametro
                            parameters[name.trim().toLowerCase()] = value;
                        }

                        // Inserisco l'header
                        headers[name] = { value, parameters }
                    }

                    
                    // Trovo la fine del contenuto, cioè l'a capo che precede il boundary successivo o quello di chiusura
                    let endIndex = value.indexOf(endBoundary, endHeader + doubleReturnLine.length);

                    // Se è -1, allora è la fine del contenuto
                    if(endIndex === -1)
                        endIndex = value.length;

                    // Estrapolo il contenuto
                    const bufferContent = value.slice(endHeader + doubleReturnLine.length, endIndex); // Ottengo dalla fine dell'header, saltando il divisore, fino all'a capo prima del boundary

                    // Ottengo il contenuto
                    let content: any;
                    
                    // Se non è un file
                    if(headers['content-disposition'].parameters.filename == undefined) 
                        // Il contenuto è di tipo URI
                        content = decodeURIComponent(bufferContent.toString())
                    else
                        // Il contenuto sono i metadati trovati e il contenuto
                        content = {
                            fileName: headers['content-disposition'].parameters.filename,
                            contentType: headers['content-type'].value,
                            data: bufferContent
                        }

                    // Estrapolo il nome della variabile corrente
                    let name = headers['content-disposition'].parameters.name as string;

                    // Se c'è già un'altro valore con lo stesso nome oppure il nome finisce per "[]"
                    if(fields[name] != undefined || name.endsWith('[]')) {
                        // Mi assicuro che il nome non termini con "[]"
                        name = (name.endsWith('[]') ? name.substring(0, name.length - 2) : name);

                        // Se non è un'array
                        if(!Array.isArray(fields[name]))
                            // Se è già presente un valore inizializzo un'array con il suddetto valore
                            fields[name] = (fields[name] == undefined) ? [] : [ fields[name] ];

                        // Aggiungo il nuovo valore
                        fields[name].push(content);
                    } else
                        fields[name] = content;

                }
                
                // Restituisco tutti i campi e file trovati
                return fields;
            }
        },
        'application/x-www-form-urlencoded': {
            fromBuffer: (value) => {
                // Inizializzo body
                let body: { [key: string]: any } = {};

                // Decodifico una stringa, dove "+" rappresenta uno spazio
                const decode = (str: string) => decodeURIComponent(str?.replace(/\+/g, ' '));
    
                // Per ogni parametro, divisa da &, ottengo nome e valore
                value.toString().split('&').forEach(
                    (param: string) => {
                        // Divido il parametro con "=" e ottengo il valore
                        let splittedParam = param.split('=', 2);
                        let value = decode(splittedParam[1]);
    
                        // Ottengo il nome
                        let name = decode(splittedParam[0]);
                                                    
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
        }
    };

    

    /**
     * Costruttore della classe DedaloServer
     * @param options La configurazione delle api
     */
    constructor(options: Options<T>) {
        // Salvo il nome
        this.name = options.name;

        // Formatto correttamente l'url
        options.url = (options.url == undefined) ? '/' : options.url;
        options.url = options.url.startsWith('/') ? options.url.slice(1) : options.url; // Rimuovo lo slash iniziale
        options.url = options.url.endsWith('/') ? options.url : options.url + '/'; // Aggiungo lo slash finale
        options.url = (options.url === '/') ? '' : options.url;
        
        // Opzioni generiche
        this.url = options.url;

        // Opzioni protocollo
        if(options.responseType != undefined)
            this.setResponseType(options.responseType);

        // Configurazione HTTP
        this.cors = (typeof options.cors === 'boolean' || typeof options.cors === 'undefined') ? { enabled: (options.cors == undefined) ? false : options.cors } : options.cors;
        this.maxPostLength = (options.maxPostLength == undefined) ? this.maxPostLength : options.maxPostLength;

        // Mappa degli endpoint
        this.urlMap = {};
        this.controllerFns = {};

        // Opzioni di autorizzazione
        this.middlewareFns = {};
        this.defaultMiddlewares = (options.middleware?.defaultMiddlewares == undefined) ? null : (Array.isArray(options.middleware.defaultMiddlewares) ? and(...options.middleware.defaultMiddlewares) : options.middleware.defaultMiddlewares)

        // Opzioni server
        this.http = (typeof options.http === 'boolean' || typeof options.http === 'undefined') ? { enabled: (options.http == undefined) ? false : options.http } : options.http;
        this.https = (options.https === false || options.https == undefined) ? { enabled: false } : options.https;
        this.websocket = (typeof options.websocket === 'boolean') ?
                         ((options.websocket === true) ? { enabled: true, onHttp: this.http.enabled, onHttps: this.https.enabled } : { enabled: false }) :
                         ((options.websocket == undefined) ? { enabled: false } : options.websocket);
        
        // Cluster
        this.clusterWorkers = [];
        this.clusterMessages = [];
        this.clusterOpt = (options.cluster === undefined || options.cluster === false) ? { enabled: false } : ((options.cluster === true) ? { enabled: true, length: 'max' } : options.cluster);
        
        // Websocket
        this.websocketClients = [];

        // Storage
        this.session = options.session;

        // Altre Opzioni
        if(options.directories != undefined) {
            this.directories = [];

            for(const directory of options.directories) {
                // Converto directory in un oggetto standard
                const dir = {
                    path: (typeof directory === 'string') ? directory : directory.path,
                    url: (typeof directory === 'string' || directory.url == undefined) ? '/' : directory.url
                };

                // Normalizzo l'url
                dir.url = dir.url.startsWith('/') ? dir.url.slice(1) : dir.url; // Rimuovo lo slash all'inizio
                dir.url = dir.url.endsWith('/') ? dir.url : dir.url + '/'; // Inserisco lo slash alla fine
                dir.url = (dir.url === '/') ? '' : dir.url;

                // Verifico che esista e di avere i permessi
                if(!fs.existsSync(dir.path))
                    throw new Error('The directory doesn\'t exist: ' + dir.path);

                try {
                    fs.accessSync(dir.path, fs.constants.R_OK)
                } catch (error) {
                    throw new Error('Missing read permission for directory: ' + dir.path);
                }

                try {
                    fs.accessSync(dir.path, fs.constants.W_OK)
                } catch (error) {
                    console.warn('Missing write permission for directory: ' + dir.path);
                }

                // Aggiungo la cartella all'array nella classe
                this.directories.push(dir);
            }
        }

        this.log = (options.log === undefined) ? false : options.log;
        

        // Se l'https è abilitato, controllo che i certificati esistano
        if(this.https.enabled) {
            // Controllo che il file della chiave esista
            if(!fs.existsSync(this.https.keyPath))
                throw new Error('The key file for the https do not exists');

            // Di poter avere l'accesso in lettura
            try {
                fs.accessSync(this.https.keyPath, fs.constants.R_OK);
            } catch (error) {
                throw new Error('The key file for the https cannot be read');
            }

            
            // Controllo che file della certificazione esista
            if(!fs.existsSync(this.https.certPath))
                throw new Error('The cert file for the https do not exists');

            // Di poter avere l'accesso in lettura
            try {
                fs.accessSync(this.https.certPath, fs.constants.R_OK);
            } catch (error) {
                throw new Error('The cert file for the https cannot be read');
            }
        }
        
        // Carico le funzioni di autorizzazione
        if(options.middleware != undefined) {
            // Ottengo tutte le funzioni all'interno della classe di autorizzazione
            const fnNames: Array<string> = Object.getOwnPropertyNames(options.middleware.controller.prototype).filter(
                                                (name) => {
                                                    return name !== 'constructor' &&
                                                            typeof (<any> options.middleware!.controller.prototype)[name] === "function" && 
                                                            !(<any> options.middleware!.controller.prototype)[name].isStatic;
                                                }
                                            );

            // Per ogni funzione trovata
            for(const fnName of fnNames) {
                // Ottengo la funzione e gli argomenti che richiede
                const fn: Function = (<any> options.middleware.controller.prototype)[fnName];
                const args: Argument[] = this.getArgsFromFunction(options.middleware.controller, fn, fnName);

                // Inserisco la funzione all'interno dell'oggetto
                this.middlewareFns[fnName] = {
                    function: fn,
                    arguments: args,
                    needAtLeastOneArgument: args.some((arg) => !arg.hasDefaultValue)
                };
            }

            // Se sono specificati middleware di default, li valido
            if(this.defaultMiddlewares != undefined) {
                // Estraggo tutti i nomi delle funzioni d'autorizzazione esistenti
                const allMiddlewares = Object.keys(this.middlewareFns);
                const endpointMiddlewares: Array<string> = (typeof this.defaultMiddlewares === 'string' ? [ this.defaultMiddlewares ] : this.defaultMiddlewares.functions);
    
                // Per ogni funzione d'autorizzazione indicata per l'endpoint corrente
                for(const middlewareName of endpointMiddlewares)
                    // Controllo che sia presente tra le funzioni di autorizzazione
                    if(!allMiddlewares.includes(middlewareName))
                        throw new Error('Middleware function ' + middlewareName + ' not found');
            }
        }
        
        // Imposto l'array dei controller nell'istanza
        options.controllers.forEach(
            (controller) => {
                // Ottengo l'url
                let url: string | undefined = Reflect.getMetadata(controllerSymbol, controller);

                // Controllo che sia presente
                if(url == undefined)
                    throw new Error('The controller ' + controller.name + ' doesn\'t have a url!');

                // Formatto correttamente l'url
                url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash iniziale, se presente
                url = url.endsWith('/') ? url : url + '/'; // Aggiungo lo slash finale, se mancante
                url = (url === '/') ? '' : url;

                // Ottengo i nomi delle proprietà statiche del controller
                const fnNames: Array<string> = Object.getOwnPropertyNames(controller.prototype).filter(
                    (fnName) => {
                        return !['constructor'].includes(fnName) && typeof (<any> controller.prototype)[fnName] === 'function';
                    }
                );

                // Aggiungo le funzioni nella mappa dei controller
                this.controllerFns[controller.name] = fnNames.map(
                    (fnName) => {
                        return {
                            name: fnName,
                            instance: (controller.prototype as any)[fnName]
                        };
                    }
                );

                for(const fnName of fnNames) {
                    // Ottengo la funzione e gli argomenti che richiede
                    const fn: Function = (<any> controller.prototype)[fnName];
                    const args: Argument[] | undefined = this.getArgsFromFunction(controller, fn, fnName);

                    // Dichiaro le informazioni riguardo la funzione
                    const fnData: Omit<EndpointData<T>, 'url'> = {
                        controllerName: controller.name,
                        function: fn,
                        arguments: args,
                        needAtLeastOneArgument: args.some((arg) => !arg.hasDefaultValue),
                        metadata: {
                            endpoint: Reflect.getMetadata(endpointSymbol, controller.prototype, fnName),
                            middlewares: Reflect.getMetadata(authSymbol, controller.prototype, fnName),
                            metadata: Reflect.getMetadata(metadataSymbol, controller.prototype, fnName),
                            miscellaneaous: Reflect.getMetadata(miscellaneousSymbol, controller.prototype, fnName)
                        }
                    }

                    // Controllo se i nomi delle funzioni d'autorizzazione sono presenti
                    if(fnData.metadata.middlewares != undefined) {
                        // Estraggo tutti i nomi delle funzioni d'autorizzazione esistenti
                        const allMiddlewares = Object.keys(this.middlewareFns);
                        const endpointMiddlewares: Array<string> = (typeof fnData.metadata.middlewares === 'string' ? [ fnData.metadata.middlewares ] : fnData.metadata.middlewares.functions);

                        // Per ogni funzione d'autorizzazione indicata per l'endpoint corrente
                        for(const middlewareName of endpointMiddlewares)
                            // Controllo che sia presente tra le funzioni di autorizzazione
                            if(!allMiddlewares.includes(middlewareName))
                                throw new Error('Middleware function ' + middlewareName + ' not found');
                    }
    
                    // Se ha degli endpoint definito
                    if(fnData.metadata.endpoint != undefined) {
                        for(const endpoint of fnData.metadata.endpoint) {
                            // Controllo che esista l'oggetto per il metodo http corrente
                            if(this.urlMap[endpoint.method] == undefined)
                                this.urlMap[endpoint.method] = [];

                            // Estrapolo e normalizzo l'url della funzione
                            endpoint.url = endpoint.url.startsWith('/') ? endpoint.url.slice(1) : endpoint.url; // Rimuovo lo slash iniziale, se presente
                            endpoint.url = endpoint.url.endsWith('/') ? endpoint.url : endpoint.url + '/'; // Aggiungo lo slash finale, se mancante
                            endpoint.url = (endpoint.url === '/') ? '' : endpoint.url;

                            // Inserisco la funzione nell'urlMap
                            this.urlMap[endpoint.method].push({
                                url: this.url + url + endpoint.url,
                                ...fnData
                            });
                        }
                    }
                }
            }
        );

        // Se il cluster è abilitato
        if(this.clusterOpt != undefined && this.clusterOpt.enabled) {
            // Se è il processo primario
            if(cluster.isPrimary) {
                // Dichiaro la funzione per aggiungere un processo figlio
                const spawnWorker = (): Worker => {
                    // Creo il processo figlio
                    const worker = cluster.fork();
                    
                    // Loggo la creazione del nuovo processo figlio
                    if(this.log)
                        console.log('[' + worker.process.pid + '] Worker avviato!');

                    // Inserisco il worker nell'array
                    this.clusterWorkers.push(worker);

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
                            this.clusterWorkers.splice(this.clusterWorkers.findIndex((_worker) => _worker.id === worker.id), 1);

                            // Loggo la distruzione del processo
                            if(this.log)
                                console.log('[' + worker.process.pid + '] Worker terminato con codice ' + code + '');
                        
                            // Creo un nuovo worker
                            spawnWorker();
                        }
                    );

                    return worker;
                }

                // Creo i processi figli
                const len: number = (this.clusterOpt.length === 'max') ? cpus().length : this.clusterOpt.length;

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
    }


    /**
     * Avvia tutti i server richiesti nella configurazione
     */
    public start() {
        // Inizializzo i server necessari
        // HTTP
        let httpServer: http.Server | undefined = undefined;

        // Se l'http è abilitato
        if(this.http.enabled) {
            // Ottengo la porta dove abilitare il server http
            const port: number = (this.http.port == undefined) ? 80 : this.http.port;

            // Stampo un messaggio informativo
            if(this.log && cluster?.isPrimary)
                console.log('Server HTTP started on the port ' + port);

            // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
            if(!this.clusterOpt.enabled || (this.clusterOpt.enabled && cluster.isWorker)) {
                // Creo il server http
                httpServer = http.createServer(
                    (request, response) => {
                        this.handleHTTP(request, response);
                    }
                );

                // Avvio il server http
                httpServer.listen(port);
            }
        }


        // HTTPS
        let httpsServer: https.Server | undefined = undefined;

        if(this.https.enabled) {
            // Ottengo la porta dove avviare il server
            const port: number = (this.https.port == undefined) ? 443 : this.https.port;

            // Stampo un messaggio informativo
            if(this.log && cluster.isPrimary)
                console.log('Server HTTPS started on the port ' + port);

            // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
            if(!this.clusterOpt?.enabled || (this.clusterOpt?.enabled && cluster.isWorker)) {
                // Creo il server https
                httpsServer = https.createServer(
                    {
                        key: fs.readFileSync(this.https.keyPath),
                        cert: fs.readFileSync(this.https.certPath)
                    },
                    async (request, response) => {
                        this.handleHTTP(request, response);
                    }
                );

                // Avvio il server
                httpsServer.listen(port);
            }
        }


        // WebSocket
        if(this.websocket.enabled || (this.websocket.reverseClients != undefined && this.websocket.reverseClients.length > 0)) {
            // Dichiaro la funzione per inizializzare una nuova connessione websocket
            const initWebsocket = async (ws: WebSocket, silent: boolean = false) => {
                // Genero le informazioni relative al websocket
                const wsData: WebsocketData<T> = {
                    id: '',
                    ws: ws,
                    session: ((this.session == undefined) ? {} : new this.session()) as any
                }
    
                // Genero un ID univoco per il websocket
                while(true) {
                    wsData.id = DedaloServer.generateId();
    
                    if(wsData.id !== 'broadcast') {
                        const isAvailable = await new Promise<boolean>(
                            (resolve) => {
                                // Genero un id univoco per il messaggio
                                let messageId: string | undefined = undefined;

                                while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                    messageId = DedaloServer.generateId();
                                
                                // Se il cluster è abilitato e sono un processo figlio
                                if(this.clusterOpt.enabled) {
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
                                } else {
                                    if(!this.websocketClients.some(_wsData => _wsData.id === wsData.id))
                                        resolve(true);
                                }
                            }
                        );

                        if(isAvailable)
                            break;
                    }
                };
                
                // Aggiungo le informazioni relative al websocket nell'array
                this.websocketClients.push(wsData);
    
                // Loggo la connessione del websocket
                if(this.log && !silent)
                    console.log('[' + process.pid + '] New websocket client with id: ' + wsData.id);
    
                // Aggiungo l'evento per la ricezione dei messaggi
                ws.on('message',
                    (data) => {
                        this.handleWS(wsData, data);
                    }
                );
    
                // Aggiungo l'evento per rimuovere le informazioni relative al websocket alla chiusura
                ws.on('close',
                    () => {
                        this.websocketClients.splice(this.websocketClients.findIndex(_wsData => wsData.id === _wsData.id), 1);
                    }
                );
            }
    
            if(this.websocket.enabled) {
                // Se il websocket è abilitato sull'http
                if(typeof this.websocket.onHttp === 'number' || this.websocket.onHttp === true) {
                    // Dichiaro la porta
                    let port: number | undefined = undefined;

                    // Se è abilitato ma senza porta
                    if(this.websocket.onHttp === true) {
                        // Controllo che il server http sia presente
                        if(this.http.enabled === false)
                            console.error('Impossible to start the websocket server on the http: HTTP server is disabled');
                        else
                            port = (this.http.port == undefined) ? 80 : this.http.port;
                    } else {
                        // Ottengo tutte le porte utilizzate
                        const ports: Array<number | null> = [
                            (this.http.enabled === true) ? ((this.http.port == undefined) ? 80 : this.http.port) : null,
                            (this.https.enabled === true) ? ((this.https.port == undefined) ? 80 : this.https.port) : null,
                            //(this.websocket.enabled === true && typeof this.websocket.onHttp === 'number') ? this.websocket.onHttp : null
                        ];
                        
                        // Controllo se la porta è già occupata
                        if(ports.includes(this.websocket.onHttp))
                            console.error('Impossible to start the websocket server on the http: Port unavailable');
                        else
                            port = this.websocket.onHttp;
                    }

                    // Se una porta è specificata
                    if(port !== undefined) {
                        // Stampo un messaggio informativo
                        if(this.log && cluster?.isPrimary) 
                            console.log('Websocket started on the http server');
                        
                        // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
                        if((!this.clusterOpt.enabled || (this.clusterOpt.enabled && cluster.isWorker))) {
                            const server = new WebSocketServer((this.websocket.onHttp === true) ? { server: httpServer } : { port });
                            server.on('connection', initWebsocket);
                        }
                    }
                }

                // Se il websocket è abilitato sull'https
                if(this.websocket.onHttps === true) {
                    if(this.https.enabled === false) {
                        console.error('Impossible to start the websocket server on the https: HTTPS server is disabled');
                    } else {
                        // Stampo un messaggio informativo
                        if(this.log && cluster.isPrimary) 
                            console.log('Websocket started on the https server');

                        // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
                        if((!this.clusterOpt.enabled || (this.clusterOpt.enabled && cluster.isWorker))) {
                            const server = new WebSocketServer({ server: httpsServer });
                            server.on('connection', initWebsocket);
                        }
                    }
                }
            }
            
            // Se sono presenti dei websocket inversi
            if(this.websocket.reverseClients != undefined) {
                // Dichiaro la funzione per inizializzare un websocket al contrario
                const initReverseWebsocket = (options: ClientOptions) => {
                    try {
                        // Formatto l'indirizzo
                        const address = (typeof options !== 'string' && options.useSecureConnection ? 'wss' : 'ws') + '://' + 
                                        (typeof options === 'string' ? options : options.address);

                        // Inizializzo una connessione websocket
                        const websocket = new WebSocket(address);
                    
                        // Inizializzo il websocket come se fosse un client
                        initWebsocket(websocket, options.silent);

                        // Aggiungo l'evento per l'apertura e quindi l'invio dell'handshake
                        websocket.on('open',
                            () => {
                                // if(!this.websocket.enabled)
                                //    return;

                                // Costruisco il messaggio
                                const message: WebsocketHandshakeMessage = {
                                    apiPrefix: this.url,
                                    friendlyName: options.friendlyName
                                }

                                // Serializzo il messaggio
                                const bufferMessage = Buffer.from(JSON.stringify(message));

                                // Mando l'handshake
                                websocket.send(bufferMessage);
                            }
                        );

                        // Inserisco l'handler per l'errore, in modo da non crashare
                        websocket.on('error', () => {});

                        // Controllo se è specificato un timeout di riconnessione
                        if(options.timeoutReconnect != undefined)
                            // Al momento della chiusura
                            websocket.on('close',
                                () => {
                                    // Attendo la scadenza del timeout
                                    setTimeout(
                                        () => {
                                            // Tento la riconnessione
                                            initReverseWebsocket(options);
                                        },
                                    options.timeoutReconnect);
                                }
                            );
                    } catch (exception) {
                        
                    }
                }

                // Per ogni client
                for(const options of this.websocket.reverseClients) 
                    // Inizializzo una connessione websocket
                    initReverseWebsocket(options);
            }
        }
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
                if(request.headers.upgrade == 'websocket' && this.websocket.enabled) {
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
            
            // Controllo che il metodo e l'url sia presente
            if(request.method == undefined || request.url == undefined)
                throw MethodOrUrlUndefinedException;

            // Se il CORS è abilitato
            if(this.cors.enabled) {
                // Se sono specificati dei domini permessi nelle opzioni, controllo che l'origin sia tra questi
                if(this.cors.domains == undefined || (request.headers.origin != undefined && this.cors.domains.includes(request.headers.origin))) {
                    // Indico che la richiesta è disponibile all'origine corrente e che la risposta potrebbe variare
                    response.setHeader('Access-Control-Allow-Origin', (request.headers.origin == undefined) ? '*' : request.headers.origin);
                    response.setHeader('Vary', 'Origin');
                } else {
                    // L'origine non è permessa: non inserisco l'header, ma indico che la risposta potrebbe variare
                    response.setHeader('Vary', 'Origin');
                }

                // Se si tratta di una richiesta OPTIONS, è una richiesta pre-flight
                if(request.method === 'OPTIONS') {
                    // Ottengo tutti i metodi per l'url richiesto e inserisco il relativo header
                    const allowedMethods = [ 'OPTIONS' ];

                    for(const method in this.urlMap)
                        if(this.findEndpoint(request.url, method as any) != undefined)
                            allowedMethods.push(method);
                        
                    response.setHeader('Access-Control-Allow-Methods', allowedMethods.join(', '));

                    // Se ci sono degli headers che vengono richiesti
                    if(request.headers['access-control-request-headers'] != undefined) {
                        // Se sono specificati degli headers permessi nelle opzioni
                        if(this.cors.headers != undefined) {
                            const headers: Array<string> =  request.headers['access-control-request-headers'].split(',');
                            let permittedHeaders: Array<string> = [];

                            for(let i=0; i<headers.length; i++) {
                                if(this.cors.headers.includes(headers[i].trim().toLowerCase()))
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
                if(this.log)
                    console.log('[' + process.pid + '] OPTIONS request to "' + request.url + '"');

                // Inserisco l'header con il codice 204 No Content e termino la richiesta
                response.writeHead(204);
                response.end();

                // Esco dalla funzione in quanto la richiesta è stata completata
                return;
            }

            // Se il metodo è uno gestito dagli endpoint
            if(request.method === 'GET' || request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH' || request.method === 'DELETE') {
                const endpoint = this.findEndpoint(request.url, request.method);

                // Loggo la richiesta
                if(this.log && (endpoint == undefined || endpoint.metadata.miscellaneaous?.silent !== true))
                    console.log('[' + process.pid + '] HTTP request ' + request.method + ' to "' + request.url + '"');

                // Controllo se sono specificate della cartelle e se è una richiesta GET
                if(request.method === 'GET' && this.directories != undefined) {
                    for(const directory of this.directories) {
                        let url = request.url.split('?')[0];

                        // Decodifico i caratteri speciali presenti nell'url
                        try {
                            url = decodeURIComponent(url);
                        } catch (exception) {
                            throw new DedaloServerException('Invalid url', 400);
                        }

                        url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio

                        // Controllo se l'url richiesto inizia con l'url della cartella
                        if((url + '/').startsWith(directory.url)) {
                            // Rimuovo l'inizio del url richiesto
                            url = url.substring(directory.url.length);

                            // Ottengo il percorso del file
                            const rootPath = path.resolve(directory.path);
                            let filePath = path.resolve(path.join(rootPath, url));

                            // Controllo che il percorso non esca dalla cartella
                            if(filePath !== rootPath && !filePath.startsWith(rootPath.endsWith(path.sep) ? rootPath : rootPath + path.sep))
                                continue;

                            // Se è una cartella, cerco il file index.html al suo interno
                            if(fs.existsSync(filePath) && fs.statSync(filePath).isDirectory())
                                filePath = path.join(filePath, 'index.html');

                            if(fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
                                // Estrapolo l'estensione del file e il mime type
                                const ext = path.extname(filePath).toLowerCase();
                                const mimeType = this.mimeTypes[ext] || 'application/octet-stream';

                                // Leggo il file
                                const data = fs.readFileSync(filePath);

                                // Termino la richiesta con il mime type e il file
                                response.writeHead(200, undefined, { 'Content-Type': mimeType });
                                response.end(data);
                                return;
                            }
                        }
                    }
                }


                
                // Ottengo il body della richiesta
                const bufferBody: Buffer = await new Promise<Buffer>(
                    (resolve, reject) => {
                        // Dichiaro l'array per il body e il conteggio dei byte
                        let body: any[] = [];
                        let length: number = 0;

                        // Quando ricevo dei dati, li aggiungo al body
                        request.on('data',
                            (data: Uint8Array) => {
                                // Se il limite è già stato superato, scarto i dati
                                if(length > this.maxPostLength)
                                    return;

                                // Aggiorno la lunghezza dei dati in arrivo
                                length += data.length;

                                // Troppi dati per una POST
                                if(length > this.maxPostLength) {
                                    // Libero i dati ricevuti e rispondo con l'errore
                                    body = [];
                                    reject(BodyTooLargeException);

                                    // Se il client continua a mandare dati, termino forzatamente la connessione
                                    const timeout = setTimeout(() => request.socket.destroy(), 5000);
                                    request.on('close', () => clearTimeout(timeout));
                                    request.on('end', () => clearTimeout(timeout));
                                    return;
                                }

                                // Aggiungo il chunk all'array di dati
                                body.push(data);
                            }
                        );

                        // Al termine della richiesta
                        request.on('end',
                            () => {
                                // Concateno tutti i dati arrivati in un body
                                resolve(Buffer.concat(body));
                            }
                        );
                    }
                );

                // Deserializzo il body
                const body = await this.deserialize(bufferBody, request.headers['content-type']);

                // Ottengo i dati dalla query string nell'url
                const splittedUrl: string[] = request.url.split('?');
                let query: { [key: string]: any } = {};

                // Se ci sono dei dati nella query
                if(splittedUrl && splittedUrl.length > 1)
                    query = await this.deserialize(Buffer.from(splittedUrl[1]), 'application/x-www-form-urlencoded');

                // Richiamo l'endpoint 
                const result = await this.call(request.method, splittedUrl[0], query, body, request.headers);
                
                // Mando la risposta al client
                response.statusCode = result.status;
                response.setHeader('Content-Type', result.contentType);
                response.end(result.content);

                // Esco dalla funzione in quanto la richiesta è stata completata
                return;
            }

            // Il server non è in grado di rispondere alla richiesta, lancio un'eccezione
            throw CannotHandleRequestException;
        } catch (exception: any) {
            if(exception instanceof Error) 
                exception = new DedaloServerException(exception.message, 500);
            else if(typeof exception === 'string')
                exception = new DedaloServerException(exception, 500);
            else if(!(exception instanceof DedaloServerException))
                exception = GenericException;

            if(exception instanceof DedaloServerException) {
                // Stampo l'errore nella richiesta HTTP
                const result = await this.serialize(this.formatError(exception));

                response.writeHead(exception.getResponseCode(), undefined, { 'content-type': this.responseType });
                response.end(result);
            }
        }
    }

    /**
     * Gestire una richiesta websocket
     * @param wsData I dati correlati al websocket che esegue la richiesta
     * @param data I dati della richiesta
     */
    protected async handleWS(wsData: WebsocketData<T>, data: Buffer | ArrayBuffer | Buffer[]): Promise<void> {
        let messageHeader: WebsocketRequestMessage | WebsocketPingMessage | undefined = undefined;

        try {
            // Ottengo il buffer in arrivo
            const buffer = ((Array.isArray(data)) ? Buffer.concat(data) : ((data instanceof ArrayBuffer) ? Buffer.from(data) : data))
            
            // Ottengo la posizione dell'header
            const endMessageHeader = buffer.indexOf(this.websocketBoundary);
            
            // Ottengo l'header
            const bufferMessageHeader = buffer.slice(0, endMessageHeader);

            // Deserializzo l'header
            messageHeader = await this.deserialize(bufferMessageHeader, this.websocketContentType);
            
            // Controllo per l'intellisense
            if(messageHeader == undefined)
                throw GenericException;
            
            // Ottengo il contenuto
            const bufferBody = buffer.slice(endMessageHeader + this.websocketBoundary.length);
            
            switch(messageHeader.type) {
                case 'asHttp': {
                    // Cerco l'endpoint
                    const endpoint = this.findEndpoint(messageHeader.url, messageHeader.method);

                    // Loggo la richiesta
                    if(this.log && (endpoint == undefined || endpoint.metadata.miscellaneaous?.silent !== true))
                        console.log('[' + process.pid + '] Websocket request ' + messageHeader.method + ' to "' + messageHeader.url + '"');

                    if(messageHeader.method != 'GET' && messageHeader.method !== 'POST' && messageHeader.method !== 'PUT' && messageHeader.method !== 'PATCH' && messageHeader.method !== 'DELETE')
                        throw new DedaloServerException('Invalid method', 400);

                    // Ottengo i dati dalla query string nell'url
                    const splittedUrl: string[] = messageHeader.url.split('?');
                    let query: { [key: string]: any } = {};

                    // Se ci sono dei dati nella query
                    if(splittedUrl && splittedUrl.length > 1)
                        query = await this.deserialize(Buffer.from(splittedUrl[1]), 'application/x-www-form-urlencoded');

                    // Ottengo il tipo di contenuto, ignorando maiuscole e minuscole nel nome dell'header
                    const headers = messageHeader.headers ?? {};
                    const contentTypeName = Object.keys(headers).find((name) => name.toLowerCase() === 'content-type');

                    // Deserializzo il body
                    const body = await this.deserialize(bufferBody, (contentTypeName == undefined) ? undefined : headers[contentTypeName]);

                    // Richiamo la funzione
                    const result = await this.call(messageHeader.method, splittedUrl[0], query, body, headers, wsData.session);

                    // Inizializzo il messaggio
                    const headerBuffer = await this.serialize({ id: messageHeader.id, contentType: result.contentType, status: result.status }, this.websocketContentType);

                    // Mando i buffer concatenati al websocket
                    wsData.ws.send(Buffer.concat([ headerBuffer, this.websocketBoundary, result.content ]));

                    break;
                }

                case 'ping': {
                    // Mando i buffer concatenati al websocket
                    wsData.ws.send(Buffer.concat([ (await this.serialize({ id: messageHeader.id, status: 200 }, this.websocketContentType)), this.websocketBoundary ]));
                    break;
                }
            }
        } catch (exception: any) {
            if(exception instanceof Error) 
                exception = new DedaloServerException(exception.message, 500);
            else if(typeof exception === 'string')
                exception = new DedaloServerException(exception, 500);
            else if(!(exception instanceof DedaloServerException))
                exception = GenericException;

            if(exception instanceof DedaloServerException) {
                // Stampo l'errore sul websocket
                const content = await this.serialize(this.formatError(exception), this.responseType);

                // Se non sono nemmeno riuscito a leggere l'header, lascio perdere la risposta
                if(messageHeader == undefined)
                    return;

                // Inizializzo il messaggio
                const headerBuffer = await this.serialize({ id: messageHeader.id, contentType: this.responseType, status: exception.getResponseCode() }, this.websocketContentType);

                // Mando i buffer concatenati al websocket
                wsData.ws.send(Buffer.concat([ headerBuffer, this.websocketBoundary, content ]));
            }
        }
    }


    /**
     * Formatta l'eccezione
     * @param exception L'eccezione da formattare
     */
    protected formatError(exception: DedaloServerException): any {
        return {
            message: exception.getMessage(),
            field: exception.getField()
        }
    }



    /**
     * Gestisce una chiamata API con la relativa autenticazione
     * @param method Il metodo della chiamata API
     * @param url L'url della chiamata API
     * @param body Il body passato alla chiamata API
     * @param headers Gli headers nella richiesta
     * @param session L'oggetto da passare in this.session
     * @returns Un oggetto formattato con le funzioni formatResult e formatError
     */
    protected async call(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
                         url: string,
                         query: { [key: string]: string | string[] } = {},
                         body: Buffer,
                         headers: { [key: string]: string | string[] | undefined } = {},
                         session?: T): Promise<{ status: number, contentType: string, content: Buffer }> {
        
        try {
            // Cerco l'endpoint secondo la richiesta
            const fnData = this.findEndpoint(url, method);

            // Controllo se l'endpoint esiste
            if(fnData == undefined)
                throw UrlNotFoundException;

            // Elimino i parametri dall'url e lo normalizzo
            url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
            url = url.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
            url = (url === '/') ? '' : url;

            // Estrapolo i parametri dall'url
            const params: { [key: string]: string } = {};

            const urlParts = url.split("/");
            const routeParts = fnData.url.split("/");
        
            for (let i = 0; i < routeParts.length; i++) {
                const routePart = routeParts[i];

                if (routePart.startsWith(":")) {
                    const parameterName = routePart.substr(1);
                    const parameterValue = urlParts[i];
                    params[parameterName] = parameterValue;
                } else if (routePart !== urlParts[i]) {
                    // Non dovremmo arrivare qui
                }
            }
        
            // Inizializzo il "this" da utilizzare con la funzione
            const tmpThis: any = {
                headers,
                params,
                query,
                body,

                method,
                url,

                session: (session == undefined) ? ((this.session == undefined) ? {} : new this.session()) : session,
                metadata: fnData.metadata.metadata,

                api: this,
                contentType: this.responseType
            }

            // Per ogni funzione presente nel controller
            for(const fn of this.controllerFns[fnData.controllerName])
                // Inserisco una "funzione proxy" per richiamare la funzione presente con lo stesso this
                tmpThis[fn.name] = (...args: any) => {
                    return fn.instance.apply(tmpThis, args);
                }
            
            
            try {
                // Controllo se la funzione attuale contiene funzioni di autorizzazione
                if(fnData.metadata.middlewares !== null || this.defaultMiddlewares !== null) {
                    // Estrapolo le funzioni da richiamare
                    const middlewares = fnData.metadata.middlewares !== undefined ? fnData.metadata.middlewares : this.defaultMiddlewares;
                    
                    // Dichiaro il flag per l'autenticazione
                    let authenticated: boolean = (middlewares === null) ? true : false;

                    // Se sono presenti delle funzioni middleware
                    if(middlewares !== null) {
                        const callMiddleware = async (name: string): Promise<boolean> => {
                            const fn = this.middlewareFns[name];
                            const args = this.getArgsFromBody(fn, params, query, body);
                            const result: boolean = await fn.function.apply(tmpThis, args);

                            return result;
                        }

                        if(typeof middlewares === 'string')
                            authenticated = await callMiddleware(middlewares);
                        else
                            authenticated = await middlewares.evaluate(callMiddleware);
                    }
                    
                    // Controllo se l'autenticazione è fallita
                    if(!authenticated)
                        throw UnauthorizatedException;
                }

                // Estrapolo gli argomenti e richiamo la funzione
                const result = await fnData.function.apply(tmpThis, this.getArgsFromBody(fnData, params, query, body));

                // Formatto e serializzo il contenuto
                const content = await this.serialize(result, tmpThis.contentType);

                // Lo restituisco
                return {
                    status: 200,
                    contentType: tmpThis.contentType,
                    content
                };
            } catch (exception: any) {
                // Se è un'eccezione delle API
                if(exception instanceof DedaloServerException) {
                    // Stampo l'errore nella richiesta HTTP
                    const content = await this.serialize(this.formatError(exception), this.responseType);

                    return {
                        status: exception.getResponseCode(),
                        contentType: this.responseType,
                        content
                    };
                } else
                    throw exception;
            }
        } catch (exception: any) {
            if(exception instanceof Error) 
                exception = new DedaloServerException(exception.message, 500);
            else if(typeof exception === 'string')
                exception = new DedaloServerException(exception, 500);
            else if(!(exception instanceof DedaloServerException))
                exception = GenericException;

            if(exception instanceof DedaloServerException) {
                // Stampo l'errore nella richiesta HTTP
                const content = await this.serialize(this.formatError(exception), this.responseType);

                return {
                    status: exception.getResponseCode(),
                    contentType: this.responseType,
                    content
                };
            }

            
            // Fa stare tranquillo il compilatore
            return {
                status: 418,
                contentType: 'Im a Teapot',
                content: Buffer.from('April fools')
            }
        }
    }



    /**
     * Deserializza un buffer di dati, a seconda del content type
     * @param value Il Buffer da deserializzare
     * @param contentType Il tipo di contenuto nel buffer
     * @returns L'oggetto, trasposto dal buffer, deserializzato
     */
    protected async deserialize(value: Buffer, contentType: string = this.responseType): Promise<any> {
        // Se è un array, è per forza di Buffer: lo converto in Buffer
        if(Array.isArray(value))
            value = Buffer.concat(value);

        // Se non sono presenti byte nel Buffer, restituisco un oggetto vuoto
        if(value instanceof Buffer && value.length === 0)
            return {};

        // Ottengo il tipo senza parametri, come "charset"
        const mimeType = contentType.split(';', 1)[0].trim().toLowerCase();

        for(const formatterName in this.formatters) {
            const formatter = this.formatters[formatterName];

            if((formatter.check != undefined && formatter.check(contentType)) || formatterName === contentType || formatterName === mimeType) {
                try {
                    // Restituisco il valore restituito
                    return await formatter.fromBuffer(value, contentType);
                } catch (exception: any) {
                    // Se è già un'eccezione gestita, la rilancio
                    if(exception instanceof DedaloServerException)
                        throw exception;

                    // Altrimenti i dati ricevuti non sono validi
                    throw new DedaloServerException((exception instanceof Error) ? exception.message : 'Impossible to parse body', 400);
                }
            }
        }

        throw CannotDeserializeException;
    }

    /**
     * Formatta la risposta, in accordo al valore in this.responseType
     * @param value Il valore da formattare
     * @returns Un oggetto con la risposta formattata e il suo content-type
     */
    protected async serialize(value: any, contentType: string = this.responseType): Promise<Buffer> {
        for(const formatterName in this.formatters) {
            const formatter = this.formatters[formatterName];

            if((formatter.check != undefined && formatter.check(contentType)) || formatterName === contentType) {
                if(formatter.toBuffer == undefined)
                    break;
                
                // Restituisco il valore restituito
                return await formatter.toBuffer(value, contentType);
            }
        }

        // Di default tento di convertire il value in Buffer
        try {
            return (value instanceof Buffer) ? value : Buffer.from(value);
        } catch (exception) {
            throw CannotSerializeException;
        }
    }



    /**
     * Estrapola gli argomenti da una funzione
     * @param controller Il controller a cui appartiene la funzione
     * @param fn La funzione dal quale estrarre i parametri
     * @param fnName Il nome della funzione, che in ES5 non è presente in fn.name
     * @returns Un'array di parametri, con il nome, valore di default e tipo
     */
    protected getArgsFromFunction(controller: typeof Controller<T>, fn: Function, fnName: string): Argument[] {
        const fnString = fn.toString();
        const fnSignature: string = fnString.split('(', 2)[1].split(')', 2)[0]; // Ottengo il contenuto tra le due parentesi tonde
        const parametersMetadata = Reflect.getMetadata(parametersSymbol, controller.prototype, fnName);

        return fnSignature.length === 0 ? [] : fnSignature.split(',').map(
            (args, index) => {
                let [name, value] = args.split('=').map(v => v.trim());

                if(value === undefined) {
                    for(let line of fnString.split(/\r?\n/)) {
                        // Dichiaro l'inizio e il fine riga
                        const start = `if (${name} === void 0) { ${name} = `;
                        const end = '; }';

                        // Elimino gli spazi all'inizio e alla fine
                        line = line.trim();

                        // Se la riga corrisponde
                        if(line.startsWith(start) && line.endsWith(end)) {
                            // Elimino dalla riga inizio e fine
                            value = line.substring(start.length);
                            value = value.substring(0, value.length - end.length);

                            // Esco dal ciclo for
                            break;
                        }
                    }
                }

                return {
                    name: (parametersMetadata != undefined && parametersMetadata[index] != undefined && parametersMetadata[index].name != undefined) ? 
                            parametersMetadata[index].name :
                            name,
                    from: (parametersMetadata != undefined && parametersMetadata[index] != undefined && parametersMetadata[index].from != undefined) ?
                            parametersMetadata[index].from :
                            'any',
                    value: eval(value),
                    hasDefaultValue: value != undefined
                }
            }
        );
    }

    /**
     * Estrapola un'array di parametri per una funzione, da un body
     * @param fnData I dati riguardanti la funzione
     * @param query L'oggetto "query", ottenuto dall'url, da cui estrapolare i dati
     * @param body Il body da cui estrapolare i dati
     * @returns Restituisce un'array di dati presi dal body, nell'ordine richiesto dalla funzione
     */
    protected getArgsFromBody(fnData: FunctionData<T> | EndpointData<T>, params: { [key: string]: any }, query: { [key: string]: any }, body: { [key: string]: any }): Array<any> {
        // Ottengo gli argomenti, tratti dal body e dalla query
        const args: Array<any> = [];
    
        // Se ci sono dei parametri e la funzione necessita di argomenti, li parso
        if(fnData.arguments.length > 0 && body !== undefined)
            fnData.arguments.forEach(
                (arg: Argument) => {
                    // Se è presente tra i parametri della richiesta, lo inserisco
                    if((arg.from === 'query' || arg.from === 'any') && arg.name in query) {
                        args.push(query[arg.name]);
                    } else if((arg.from === 'body' || arg.from === 'any') && arg.name in body) {
                        args.push(body[arg.name]);
                    } else if((arg.from === 'params' || arg.from === 'any') && arg.name in params) {
                        args.push(params[arg.name]);
                    } else {
                        // Altrimenti controllo se ha un valore di dafault
                        if(arg.hasDefaultValue)
                            args.push(arg.defaultValue);
                        else {
                            // Se è un argomento locale o le funzione ignora i parametri mancanti, inserisco "undefined" se non è presente un valore di default
                            if(arg.from === 'local' || ('metadata' in fnData && fnData.metadata.miscellaneaous?.ignoreMissingParameters))
                                args.push(undefined);
                            else
                                // Non c'è un parametro richiesto, lancio un'eccezione
                                throw MissingParameterException;
                        }
                    }
                }
            );
        else {
            // Se non ci sono parametri e la funzione ignora i parametri mancanti
            if(('metadata' in fnData && fnData.metadata.miscellaneaous?.ignoreMissingParameters))
                // Restituisco un'array di undefined
                return fnData.arguments.map(() => undefined);
            else
                // Altrimenti controllo se c'è almeno un'argomento obbligatorio
                if(fnData.needAtLeastOneArgument)
                    // Mancano degli argomenti, lancio un'eccezione
                    throw MissingParameterException;
        }
            
        return args;
    }



    /**
     * Trova un endpoint
     * @param url L'url dell'endpoint
     * @param method Il metodo nel quale cercarlo. Se non specificato, cerca in tutti i metodi possibili
     * @returns L'istanza dell'endpoint o undefined
     */
    protected findEndpoint(url: string, method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE') {
        // Estrapolo i metodi dove cercare l'endpoint
        const methods = (method == undefined) ? Object.keys(this.urlMap) : [ method ];

        // Normalizzo l'url
        url = url.split('?')[0];
        url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
        url = url.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
        url = (url === '/') ? '' : url;

        // Divido l'url in più parti
        const urlParts = url.split("/");
        
        for(const method of methods)
            if(this.urlMap[method] != undefined)
                for(const endpoint of this.urlMap[method]) {
                    const patternParts = endpoint.url.split("/");
                    let found: boolean = true;

                    // Se hanno una lunghezza diversa, gli url non possono combaciare
                    if(urlParts.length !== patternParts.length)
                        // Salto l'endpoint corrente
                        continue;
                    
                    // Per ogni parte del pattern
                    for(let i=0; i<patternParts.length; i++) {
                        const patternPart = patternParts[i];
                
                        // Se la parte inizia con i due punti
                        if(patternPart.startsWith(":"))
                            // Ignoro i parametri, che potrebbero cambiare valore
                            continue;
                        
                        // Se la parte non corrisponde con l'url
                        if(patternPart !== urlParts[i]) {
                            // Esco dal ciclo
                            found = false;
                            break;
                        }
                    }

                    // Se l'url coincide          
                    if(found)
                        // Restituisco l'endpoint
                        return endpoint;
                }
    }

    /**
     * Ottiene un'array di websocket con i relativi dati collegati
     */
    public async getWebsocket(): Promise<Array<{ id: string, session?: T }>> {
        // Se il cluster è abilitato
        if(this.clusterOpt.enabled === true) {
            // Inizializzo il messaggio
            const message: ClusterMessage = {
                type: 'message',
                event: 'GET_ALL_WEBSOCKET'
            }

            // Se sono il processo primario
            if(cluster.isPrimary)
                // Fingo che il messaggio sia arrivato da un processo figlio e ne restituisco i dati
                return <any> (await this.handleClusterMessage(message))!.data;
            else
                return new Promise<Array<{ id: string, session: T }>>(
                    (resolve) => {
                        // Genero un id univoco per il messaggio
                        let messageId: string | undefined = undefined;

                        while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                            messageId = DedaloServer.generateId();
                        
                        // Aggiungo il messaggio all'array
                        this.clusterMessages.push({
                            ...message,
                            id: messageId,
                            resolve: resolve
                        });

                        // Mando il messaggio al processo principale
                        process.send!({ ...message, id: messageId });
                    }
                );
        }

        return this.getLocalWebsockets();
    }

    protected async getLocalWebsockets(): Promise<Array<{ id: string, session?: T }>> {
        return this.websocketClients.map(
            (wsData) => {
                return {
                    id: wsData.id,
                    session: wsData.session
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
        if(this.clusterOpt?.enabled === true) {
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
            this.emitToLocalWebsockets(id, event, data);
    }

    protected async emitToLocalWebsockets(id: string | string[] | 'broadcast', event: string, data: any, contentType: string = this.responseType) {
        // Converto l'id singolo in broadcast
        if(!Array.isArray(id) && id !== 'broadcast')
            id = [ id ];
        
        // Inizializzo l'header
        const headerBuffer = await this.serialize({ eventName: event, contentType }, this.websocketContentType);

        // Converto i dati in buffer
        const buffer: Buffer = Buffer.concat([ headerBuffer, this.websocketBoundary, (await this.serialize(data)) ]);
        
        // Invio i dati ai websocket
        for(const wsData of this.websocketClients)
            if(id === 'broadcast' || id.includes(wsData.id))
                wsData.ws.send(buffer);
    }



    /**
     * Gestisce i messaggi in arrivo dal cluster e ne restituisce una risposta, se prevista dal protocollo.
     * @param message La stringa del messaggio appena arrivata
     * @param worker Se il messaggio proviene da un processo figlio, la sua istanza per restituire una risposta
     * @returns La risposta del messaggio o void se non è prevista
     */
    protected async handleClusterMessage(message: ClusterMessage | ClusterResponse<T>, worker?: Worker): Promise<ClusterResponse<T> | undefined> {
        // Se si tratta di un messaggio, rispondo opportunamente al tipo
        if(message.type === 'message')
            if(cluster.isPrimary) {
                switch(message.event) {
                    case 'IS_ID_AVAILABLE': {
                        const promises: Array<Promise<boolean>> = [];
                        const id: string = message.data!.id;
    
                        // Per ogni processo figlio
                        this.clusterWorkers.forEach(
                            (worker) => {
                                // Inserisco in ids la promise in attesa degli id
                                promises.push(
                                    new Promise<boolean>(
                                        (resolve) => {
                                            // Genero un id univoco per il messaggio
                                            let messageId: string | undefined = undefined;
    
                                            while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                                messageId = DedaloServer.generateId();
                                            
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
                        const promises: Array<Promise<{ id: string, session: T }>> = [];
                    
                        // Per ogni processo figlio
                        this.clusterWorkers.forEach(
                            (worker) => {
                                // Inserisco in ids la promise in attesa degli id
                                promises.push(
                                    new Promise<{ id: string, session: T }>(
                                        (resolve) => {
                                            // Genero un id univoco per il messaggio
                                            let messageId: string | undefined = undefined;
    
                                            while(messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                                messageId = DedaloServer.generateId();
                                            
                                            // Inizializzo il messaggio
                                            const message: ClusterMessage = {
                                                type: 'message',
                                                event: 'GET_ALL_WEBSOCKET',
                                                id: messageId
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
                        this.clusterWorkers.forEach(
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
                        const isAvailable: boolean = !this.websocketClients.some(wsData => wsData.id === id);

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
                            data: await this.getLocalWebsockets()
                        }

                        // Invio la risposta al processo principale
                        process.send!(response);
                        break;
                    }

                    case 'EMIT':
                        this.emitToLocalWebsockets(message.data.ids, message.data.event, message.data.data);
                        break;
                }
            }
        else if(message.type === 'response') {
            // Se si tratta di una risposta, controllo se c'è un messaggio al quale rispondere
            for(let i=0; i<this.clusterMessages.length; i++) {
                const request = this.clusterMessages[i];

                // Se l'id coincide
                if(request.id === message.id) {
                    // Termino la promise
                    request.resolve(message.data);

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



    /**
     * Permette di impostare il mime type della risposta da restituire
     * @param responseType Il nome del mime type, ad esempio: application/json
     * @param strictCheck Indica se verificare la presenza del formattatore
     */
    public setResponseType(responseType: string, strictCheck: boolean = true) {
        // Dichiaro il flag: se strictCheck è false, il flag è già a true
        let found: boolean = !strictCheck;
        
        // Se è necessario uno strictCheck
        if(strictCheck)
            for(const formatterName in this.formatters) {
                const formatter = this.formatters[formatterName];

                if(formatter.toBuffer != undefined && (formatter.check != undefined && formatter.check(responseType)) || formatterName === responseType) {
                    found = true;
                    break;
                }
            }

        // Se non l'ho trovato, sollevo un'errore
        if(!found)
            throw new Error('Formatter for "' + responseType + '" mime type not found');

        // Imposto il tipo di risposta
        this.responseType = responseType;
    }

    /**
     * Permette di aggiungere un parser di un mime type
     * @param contentType Il mime type del quale si occupa il formattatore
     * @param parser Il parser con le sue relative funzioni
     * @param strictCheck Indica se verificare di non sovrascrivere formattatori già esistenti
     */
    public addParser(contentType: string, parser: Formatter, strictCheck: boolean = true) {
        // Se necessario, controllo se il formattatore è già presente
        if(strictCheck && this.formatters[contentType] != undefined)
            throw new Error('The formatter "' + contentType + '" is already present');

        // Imposto il formattatore
        this.formatters[contentType] = parser;
    }
    
}