"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http = __importStar(require("node:http"));
const https = __importStar(require("node:https"));
const fs = __importStar(require("node:fs"));
const crypto = __importStar(require("node:crypto"));
const path = __importStar(require("path"));
const mime = __importStar(require("mime"));
const node_cluster_1 = __importDefault(require("node:cluster"));
const node_os_1 = require("node:os");
require("reflect-metadata");
const ws_1 = require("ws");
const DedaloException_1 = __importDefault(require("./DedaloException"));
const Symbol_1 = __importDefault(require("../decorators/Url/Symbol"));
const Symbol_2 = __importDefault(require("../decorators/Endpoint/Symbol"));
const Symbol_3 = __importDefault(require("../decorators/Auth/Symbol"));
const Symbol_4 = __importDefault(require("../decorators/Parameters/Symbol"));
const Symbol_5 = __importDefault(require("../decorators/Parameters/Symbol"));
// Eccezioni
const MethodOrUrlUndefinedException = new DedaloException_1.default('Method or url not defined', 500);
const UrlNotFoundException = new DedaloException_1.default('Not found', 404);
const UnauthorizatedException = new DedaloException_1.default('Authentication not valid', 401);
const CannotHandleRequestException = new DedaloException_1.default('The server could\'t understand the request', 400);
const GenericException = new DedaloException_1.default('Internal Server Error', 500);
const CannotDeserializeException = new DedaloException_1.default('Impossible to parse body', 500);
const CannotSerializeException = new DedaloException_1.default('Impossible to serialize response', 500);
const MissingParameterException = new DedaloException_1.default('Parameter missing', 400);
class DedaloServer {
    /**
     * Costruttore della classe RestApi
     * @param baseUrl L'url di base delle API
     * @param allowCors Le opzioni per il CORS
     * @param authOpt Le opzioni di default per l'autenticazione
     * @param arrController I controller da inserire nelle RestApi
     */
    constructor(options) {
        var _a, _b;
        this.responseType = 'application/json'; // Il tipo di risposta da restituire 
        this.maxPostLength = 1e6; // Massima lunghezza di una POST (default: 1)
        // Opzioni di autorizzazione
        this.authFns = {}; // Funzioni di autorizzazione
        this.websocketContentType = 'application/json';
        this.websocketBoundary = Buffer.from('\r\n');
        // Formattatori
        this.formatters = {
            'application/json': {
                fromBuffer: (value) => {
                    const sas = value.toString();
                    return JSON.parse(sas);
                },
                toBuffer: (value) => {
                    return Buffer.from(JSON.stringify(value));
                }
            },
            'multipart/form-data': {
                check: (contentType) => {
                    return contentType.startsWith('multipart/form-data');
                },
                fromBuffer: (value, contentType) => {
                    const str = value.toString();
                    // Dichiaro i due oggetti che restituirò alla fine della funzione
                    const fields = {};
                    // Ottengo il "boundary", cioè il valore secondo cui dividere il body
                    const match = contentType.match(/(?:boundary=)([\w-]+)/);
                    const boundaryStr = (match && match.length > 1) ? match[1] : undefined;
                    // Se non c'è, non so come parsare il contenuto
                    if (boundaryStr == undefined)
                        throw new DedaloException_1.default('Cannot get boundary of form-data', 400);
                    // Ottengo boundary e ritorno a capo come buffers
                    const returnLine = Buffer.from('\r\n');
                    const doubleReturnLine = Buffer.concat([returnLine, returnLine]);
                    const boundary = Buffer.concat([Buffer.from('--' + boundaryStr), returnLine]);
                    // Dichiaro un indice di inizio per la ricerca all'interno del buffer
                    let startIndex = -1;
                    while (startIndex < value.length) {
                        // Cerco l'istanza successiva della stringa boundary
                        startIndex = value.indexOf(boundary, startIndex + 1);
                        // 
                        if (startIndex === -1)
                            break;
                        // Trovo l'istanza successiva della stringa boundary
                        let endIndex = value.indexOf(boundary, startIndex + 1);
                        // Se è -1, allora è la fine del contenuto
                        if (endIndex === -1)
                            endIndex = value.length;
                        // Estrapolo l'intestazione
                        const endHeader = value.indexOf(doubleReturnLine, startIndex); // Trovo l'indice di divisione per l'intestazione
                        const bufferHeader = value.slice(startIndex + boundary.length, endHeader); // Ottengo dall'inizio parte (startIndex), saltando divisore e a capo (+2), fino alla fine dell'header
                        const headersArr = bufferHeader.toString().split('\r\n');
                        // Dichiaro l'oggetto che andrà a contenere le informazioni dell'header
                        const headers = {};
                        // Divido per ogni parte
                        for (const header of headersArr) {
                            // Ottengo il nome e il valore dell'header
                            const headerData = header.split(';', 1)[0];
                            const splittedHeaderData = headerData.split(':');
                            const name = splittedHeaderData[0].trim().toLowerCase();
                            const value = splittedHeaderData[1].trim().toLowerCase();
                            // Estrapolo la stringa di parametri
                            const parameters = {};
                            const parametersStr = header.substring(headerData.length + ';'.length);
                            let index = 0;
                            while (index < parametersStr.length) {
                                // Estrapolo il nome del parametro
                                let name = '';
                                while (parametersStr[index] !== '=') {
                                    name += parametersStr[index];
                                    index++;
                                }
                                // Estrapolo il valore del parametro
                                let value = '';
                                let insideQuotation = false;
                                while (true) {
                                    // Salto "="
                                    index++;
                                    // Utilizzo un boolean per sapere se considerare o meno il carattere di fine ";"
                                    if (parametersStr[index] === '"') {
                                        insideQuotation = !insideQuotation;
                                        continue;
                                    }
                                    // Se il carattere è ";" e non sono tra virgolette, oppure sono alla fine dei parametri
                                    if (parametersStr[index] === ';' && !insideQuotation || index >= parametersStr.length - 1)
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
                            headers[name] = { value, parameters };
                        }
                        // Estrapolo il contenuto
                        const bufferContent = value.slice(endHeader + doubleReturnLine.length, endIndex); // Ottengo dalla fine dell'header, saltando il divisore, fino alla fine della parte saltando "-\r\n" (-3)
                        // Ottengo il contenuto
                        let content;
                        // Se non è un file
                        if (headers['content-disposition'].parameters.filename == undefined)
                            // Il contenuto è di tipo URI
                            content = decodeURIComponent(bufferContent.toString());
                        else
                            // Il contenuto sono i metadati trovati e il contenuto
                            content = {
                                fileName: headers['content-disposition'].parameters.filename,
                                contentType: headers['content-type'].value,
                                data: bufferContent
                            };
                        // Estrapolo il nome della variabile corrente
                        let name = headers['content-disposition'].parameters.name;
                        // Se c'è già un'altro valore con lo stesso nome oppure il nome finisce per "[]"
                        if (fields[name] != undefined || name.endsWith('[]')) {
                            // Mi assicuro che il nome non termini con "[]"
                            name = (name.endsWith('[]') ? name.substring(0, name.length - 2) : name);
                            // Se non è un'array
                            if (!Array.isArray(fields[name]))
                                // Se è già presente un valore inizializzo un'array con il suddetto valore
                                fields[name] = (fields[name] == undefined) ? [] : [fields[name]];
                            // Aggiungo il nuovo valore
                            fields[name].push(content);
                        }
                        else
                            fields[name] = content;
                    }
                    // Restituisco tutti i campi e file trovati
                    return fields;
                }
            },
            'application/x-www-form-urlencoded': {
                fromBuffer: (value) => {
                    // Inizializzo body
                    let body = {};
                    // Per ogni parametro, divisa da &, ottengo nome e valore
                    value.toString().split('&').forEach((param) => {
                        // Divido il parametro con "=" e ottengo il valore
                        let splittedParam = param.split('=', 2);
                        let value = decodeURIComponent(splittedParam[1]);
                        // Ottengo il nome
                        let name = decodeURIComponent(splittedParam[0]);
                        // Se c'è almeno un [, analizzo il contenuto del nome
                        let squareOpenIndex = name.indexOf('[');
                        if (squareOpenIndex !== -1) {
                            // Estrapolo il nome iniziale del parametro
                            let firstName = name.slice(0, squareOpenIndex);
                            name = name.slice(firstName.length);
                            // Estrapolo tutti gli altri nomi dei parametri tra [ e ]
                            let names = [firstName];
                            do {
                                let currentName = name.slice(name.indexOf('[') + 1, name.indexOf(']'));
                                name = name.slice(currentName.length + 2);
                                names.push(currentName);
                            } while ((squareOpenIndex = name.indexOf('[')) !== -1);
                            // Dichiaro l'oggetto corrente, che cambierà ad ogni ciclo
                            let currentObj = body;
                            // Elimino dall'array ogni valore che è già presente in params
                            for (let i = 0; i < names.length; i++) {
                                // Dichiaro il nome corrente
                                let name = names[i];
                                // Controllo se è già presente in currentObj
                                if (name in currentObj) {
                                    // Aggiorno il nuovo oggetto
                                    currentObj = currentObj[name];
                                    // Rimuovo name da names
                                    names.shift();
                                }
                                else
                                    // Altrimenti esco dal ciclo
                                    break;
                            }
                            // A partire dal primo oggetto esistente in params, creo gli altri e ne inserisco il valore
                            names.forEach((name, index) => {
                                // Se è l'ultimo indice, devo inserire il valore all'interno di currentObj
                                if (index === names.length - 1) {
                                    if (Array.isArray(currentObj))
                                        currentObj.push(value);
                                    else
                                        currentObj[name] = value;
                                }
                                else {
                                    // Altrimenti devo inizializzare un oggetto o array, aggiornando currentObj
                                    currentObj[name] = (names[index + 1] === '') ? [] : {};
                                    currentObj = currentObj[name];
                                }
                            });
                        }
                        else
                            // Altrimenti inserisco direttamente la variabile
                            body[name] = value;
                    });
                    return body;
                }
            }
        };
        // Formatto correttamente l'url
        options.url = (options.url == undefined) ? '/' : options.url;
        options.url = options.url.startsWith('/') ? options.url.slice(1) : options.url; // Rimuovo lo slash iniziale
        options.url = options.url.endsWith('/') ? options.url : options.url + '/'; // Aggiungo lo slash finale
        options.url = (options.url === '/') ? '' : options.url;
        // Opzioni generiche
        this.url = options.url;
        // Opzioni protocollo
        if (options.responseType != undefined)
            this.setResponseType(options.responseType);
        // Configurazione HTTP
        this.cors = (typeof options.cors === 'boolean' || typeof options.cors === 'undefined') ? { enabled: (options.cors == undefined) ? false : options.cors } : options.cors;
        this.maxPostLength = (options.maxPostLength == undefined) ? this.maxPostLength : options.maxPostLength;
        // Mappa degli endpoint
        this.urlMap = {};
        // Opzioni di autorizzazione
        this.authFns = {};
        this.authOpt = {
            defaultFnNames: (((_a = options.auth) === null || _a === void 0 ? void 0 : _a.defaultFnNames) == undefined) ? [] : options.auth.defaultFnNames,
            mustHaveConfirmFromAll: (((_b = options.auth) === null || _b === void 0 ? void 0 : _b.mustHaveConfirmFromAll) == undefined) ? true : options.auth.mustHaveConfirmFromAll
        };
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
        // Altre Opzioni
        if (options.directories != undefined) {
            this.directories = [];
            for (const directory of options.directories) {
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
                if (!fs.existsSync(dir.path))
                    throw new Error('The directory doesn\'t exist: ' + dir.path);
                try {
                    fs.accessSync(dir.path, fs.constants.R_OK);
                }
                catch (error) {
                    throw new Error('Missing read permission for directory: ' + dir.path);
                }
                try {
                    fs.accessSync(dir.path, fs.constants.W_OK);
                }
                catch (error) {
                    console.warn('Missing write permission for directory: ' + dir.path);
                }
                // Aggiungo la cartella all'array nella classe
                this.directories.push(dir);
            }
        }
        this.callbacks = (options.callbacks == undefined) ? [] : options.callbacks;
        this.common = options.common;
        this.log = (options.log === undefined) ? false : options.log;
        // Se l'https è abilitato, controllo che i certificati esistano
        if (this.https.enabled) {
            // Controllo che il file della chiave esista
            if (!fs.existsSync(this.https.keyPath))
                throw new Error('The key file for the https do not exists');
            // Di poter avere l'accesso in lettura
            try {
                fs.accessSync(this.https.keyPath, fs.constants.R_OK);
            }
            catch (error) {
                throw new Error('The key file for the https cannot be read');
            }
            // Controllo che file della certificazione esista
            if (!fs.existsSync(this.https.certPath))
                throw new Error('The cert file for the https do not exists');
            // Di poter avere l'accesso in lettura
            try {
                fs.accessSync(this.https.certPath, fs.constants.R_OK);
            }
            catch (error) {
                throw new Error('The cert file for the https cannot be read');
            }
        }
        // Carico le funzioni di autorizzazione
        if (options.auth != undefined) {
            // Ottengo tutte le funzioni all'interno della classe di autorizzazione
            const fnNames = Object.getOwnPropertyNames(options.auth.authController.prototype).filter((name) => {
                return name !== 'constructor' &&
                    typeof options.auth.authController.prototype[name] === "function" &&
                    !options.auth.authController.prototype[name].isStatic;
            });
            // Per ogni funzione trovata
            for (const fnName of fnNames) {
                // Ottengo la funzione e gli argomenti che richiede
                const fn = options.auth.authController.prototype[fnName];
                const args = this.getArgsFromFunction(options.auth.authController, fn);
                // Inserisco la funzione all'interno dell'oggetto
                this.authFns[fnName] = {
                    controller: options.auth.authController,
                    function: fn,
                    arguments: args,
                    needAtLeastOneArgument: args.some((arg) => !arg.hasDefaultValue)
                };
            }
        }
        // Imposto l'array dei controller nell'istanza
        options.controllers.forEach((controller) => {
            // Ottengo l'url
            let url = Reflect.getMetadata(Symbol_1.default, controller);
            // Controllo che sia presente
            if (url == undefined)
                throw new Error('The controller ' + controller.name + ' doesn\'t have a url!');
            // Formatto correttamente l'url
            url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash iniziale, se presente
            url = url.endsWith('/') ? url : url + '/'; // Aggiungo lo slash finale, se mancante
            url = (url === '/') ? '' : url;
            // Ottengo i nomi delle proprietà statiche del controller
            let fnNames = Object.getOwnPropertyNames(controller.prototype);
            for (const fnName of fnNames) {
                // Estraggo solo le funzioni non statiche
                if (fnName === 'constructor' || typeof controller.prototype[fnName] !== 'function')
                    continue;
                // Ottengo la funzione e gli argomenti che richiede
                const fn = controller.prototype[fnName];
                const args = this.getArgsFromFunction(controller, fn);
                // Dichiaro le informazioni riguardo la funzione
                const fnData = {
                    controller: controller,
                    function: fn,
                    arguments: args,
                    needAtLeastOneArgument: args.some((arg) => !arg.hasDefaultValue),
                    metadata: {
                        endpoint: Reflect.getMetadata(Symbol_2.default, controller.prototype, fnName),
                        check: Reflect.getMetadata(Symbol_3.default, controller.prototype, fnName),
                        metadata: Reflect.getMetadata(Symbol_5.default, controller.prototype, fnName)
                    }
                };
                // Controllo se i nomi delle funzioni d'autorizzazione sono presenti
                if (fnData.metadata.check != undefined && fnData.metadata.check.functions.length > 0) {
                    // Estraggo tutti i nomi delle funzioni d'autorizzazione esistenti
                    let authFnNames = Object.keys(this.authFns);
                    // Per ogni funzione d'autorizzazione indicata per l'endpoint corrente
                    for (const fnName of fnData.metadata.check.functions)
                        // Controllo che sia presente tra le funzioni di autorizzazione
                        if (!authFnNames.includes(fnName))
                            throw new Error('Auth function ' + fnName + ' not found');
                }
                // Se ha degli endpoint definito
                if (fnData.metadata.endpoint != undefined) {
                    for (const endpoint of fnData.metadata.endpoint) {
                        // Controllo che esista l'oggetto per il metodo http corrente
                        if (this.urlMap[endpoint.method] == undefined)
                            this.urlMap[endpoint.method] = [];
                        // Estrapolo e normalizzo l'url della funzione
                        endpoint.url = endpoint.url.startsWith('/') ? endpoint.url.slice(1) : endpoint.url; // Rimuovo lo slash iniziale, se presente
                        endpoint.url = endpoint.url.endsWith('/') ? endpoint.url : endpoint.url + '/'; // Aggiungo lo slash finale, se mancante
                        endpoint.url = (endpoint.url === '/') ? '' : endpoint.url;
                        // Inserisco la funzione nell'urlMap
                        this.urlMap[endpoint.method].push(Object.assign({ url: this.url + url + endpoint.url }, fnData));
                    }
                    // Elimino i metadata degli endpoint
                    delete fnData.metadata.endpoint;
                }
            }
        });
        // Se il cluster è abilitato
        if (this.clusterOpt != undefined && this.clusterOpt.enabled) {
            // Se è il processo primario
            if (node_cluster_1.default.isPrimary) {
                // Dichiaro la funzione per aggiungere un processo figlio
                const spawnWorker = () => {
                    // Creo il processo figlio
                    const worker = node_cluster_1.default.fork();
                    // Loggo la creazione del nuovo processo figlio
                    if (this.log)
                        console.log('[' + worker.process.pid + '] Worker avviato!');
                    // Inserisco il worker nell'array
                    this.clusterWorkers.push(worker);
                    // Associo l'handler per gestire i messaggi
                    worker.on('message', (message) => {
                        this.handleClusterMessage(message, worker);
                    });
                    // Associo l'handler per l'uscita del processo
                    worker.on('exit', (code) => {
                        // Rimuovo il worker corrente
                        this.clusterWorkers.splice(this.clusterWorkers.findIndex((_worker) => _worker.id === worker.id), 1);
                        // Loggo la distruzione del processo
                        if (this.log)
                            console.log('[' + worker.process.pid + '] Worker terminato con codice ' + code + '');
                        // Creo un nuovo worker
                        spawnWorker();
                    });
                    return worker;
                };
                // Creo i processi figli
                const len = (this.clusterOpt.length === 'max') ? (0, node_os_1.cpus)().length : this.clusterOpt.length;
                for (let i = 0; i < len; i++)
                    spawnWorker();
            }
            else {
                process.on('message', (message) => __awaiter(this, void 0, void 0, function* () {
                    this.handleClusterMessage(message);
                }));
            }
        }
    }
    /**
     * Avvia tutti i server richiesti nella configurazione
     */
    start() {
        var _a, _b;
        // Inizializzo i server necessari
        // HTTP
        let httpServer = undefined;
        // Se l'http è abilitato
        if (this.http.enabled) {
            // Ottengo la porta dove abilitare il server http
            const port = (this.http.port == undefined) ? 80 : this.http.port;
            // Stampo un messaggio informativo
            if (this.log && (node_cluster_1.default === null || node_cluster_1.default === void 0 ? void 0 : node_cluster_1.default.isPrimary))
                console.log('Server HTTP started on the port ' + port);
            // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
            if (!this.clusterOpt.enabled || (this.clusterOpt.enabled && node_cluster_1.default.isWorker)) {
                // Creo il server http
                httpServer = http.createServer((request, response) => {
                    this.handleHTTP(request, response);
                });
                // Avvio il server http
                httpServer.listen(port);
            }
        }
        // HTTPS
        let httpsServer = undefined;
        if (this.https.enabled) {
            // Ottengo la porta dove avviare il server
            const port = (this.https.port == undefined) ? 443 : this.https.port;
            // Stampo un messaggio informativo
            if (this.log && node_cluster_1.default.isPrimary)
                console.log('Server HTTPS started on the port ' + port);
            // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
            if (!((_a = this.clusterOpt) === null || _a === void 0 ? void 0 : _a.enabled) || (((_b = this.clusterOpt) === null || _b === void 0 ? void 0 : _b.enabled) && node_cluster_1.default.isWorker)) {
                // Creo il server https
                httpsServer = https.createServer({
                    key: fs.readFileSync(this.https.keyPath),
                    cert: fs.readFileSync(this.https.certPath)
                }, (request, response) => __awaiter(this, void 0, void 0, function* () {
                    this.handleHTTP(request, response);
                }));
                // Avvio il server
                httpsServer.listen(port);
            }
        }
        // WebSocket
        if (this.websocket.enabled) {
            // Dichiaro la funzione per inizializzare una nuova connessione websocket
            const initWebsocket = (ws) => __awaiter(this, void 0, void 0, function* () {
                // Genero le informazioni relative al websocket
                const wsData = {
                    id: '',
                    ws: ws,
                    common: ((this.common == undefined) ? {} : new this.common())
                };
                // Genero un ID univoco per il websocket
                while (true) {
                    wsData.id = DedaloServer.generateId();
                    if (wsData.id !== 'broadcast') {
                        const isAvailable = yield new Promise((resolve) => {
                            // Genero un id univoco per il messaggio
                            let messageId = undefined;
                            while (messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                messageId = DedaloServer.generateId();
                            // Se il cluster è abilitato e sono un processo figlio
                            if (this.clusterOpt.enabled) {
                                // Inizializzo il messaggio
                                const message = {
                                    type: 'message',
                                    id: messageId,
                                    event: 'IS_ID_AVAILABLE',
                                    data: { id: wsData.id }
                                };
                                // Aggiungo il messaggio all'array
                                this.clusterMessages.push(Object.assign(Object.assign({}, message), { resolve: resolve }));
                                // Mando il messaggio al processo principale
                                process.send(message);
                            }
                            else {
                                if (!this.websocketClients.some(_wsData => _wsData.id === wsData.id))
                                    resolve(true);
                            }
                        });
                        if (isAvailable)
                            break;
                    }
                }
                ;
                // Aggiungo le informazioni relative al websocket nell'array
                this.websocketClients.push(wsData);
                // Loggo la connessione del websocket
                if (this.log)
                    console.log('[' + process.pid + '] New websocket client with id: ' + wsData.id);
                // Aggiungo l'evento per la ricezione dei messaggi
                ws.on('message', (data) => {
                    this.handleWS(wsData, data);
                });
                // Aggiungo l'evento per rimuovere le informazioni relative al websocket alla chiusura
                ws.on('close', () => {
                    this.websocketClients.splice(this.websocketClients.findIndex(_wsData => wsData.id === _wsData.id), 1);
                });
            });
            // Se il websocket è abilitato sull'http
            if (typeof this.websocket.onHttp === 'number' || this.websocket.onHttp === true) {
                // Dichiaro la porta
                let port = undefined;
                // Se è abilitato ma senza porta
                if (this.websocket.onHttp === true) {
                    // Controllo che il server http sia presente
                    if (this.http.enabled === false || httpServer == undefined)
                        console.error('Impossible to start the websocket server on the http: HTTP server is disabled');
                    else
                        port = (this.http.port == undefined) ? 80 : this.http.port;
                }
                else {
                    // Ottengo tutte le porte utilizzate
                    const ports = [
                        (this.http.enabled === true) ? ((this.http.port == undefined) ? 80 : this.http.port) : null,
                        (this.https.enabled === true) ? ((this.https.port == undefined) ? 80 : this.https.port) : null,
                        //(this.websocket.enabled === true && typeof this.websocket.onHttp === 'number') ? this.websocket.onHttp : null
                    ];
                    // Controllo se la porta è già occupata
                    if (ports.includes(this.websocket.onHttp))
                        console.error('Impossible to start the websocket server on the http: Port unavailable');
                    else
                        port = this.websocket.onHttp;
                }
                // Se una porta è specificata
                if (port !== undefined) {
                    // Stampo un messaggio informativo
                    if (this.log && (node_cluster_1.default === null || node_cluster_1.default === void 0 ? void 0 : node_cluster_1.default.isPrimary))
                        console.log('Websocket started on the http server');
                    // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
                    if ((!this.clusterOpt.enabled || (this.clusterOpt.enabled && node_cluster_1.default.isWorker))) {
                        const server = new ws_1.WebSocketServer((this.websocket.onHttp === true) ? { server: httpServer } : { port });
                        server.on('connection', initWebsocket);
                    }
                }
            }
            // Se il websocket è abilitato sull'https
            if (this.websocket.onHttps === true) {
                if (httpsServer != undefined) {
                    console.error('Impossible to start the websocket server on the https: HTTPS server is disabled');
                }
                else {
                    // Stampo un messaggio informativo
                    if (this.log && node_cluster_1.default.isPrimary)
                        console.log('Websocket started on the https server');
                    // Se il cluster è disabilitato oppure se è abilitato e sono in un processo figlio
                    if ((!this.clusterOpt.enabled || (this.clusterOpt.enabled && node_cluster_1.default.isWorker))) {
                        const server = new ws_1.WebSocketServer({ server: httpsServer });
                        server.on('connection', initWebsocket);
                    }
                }
            }
            // Se sono presenti dei websocket inversi
            if (this.websocket.reverseClients != undefined) {
                // Dichiaro la funzione per inizializzare un websocket al contrario
                const initReverseWebsocket = (address, timeoutReconnect) => {
                    try {
                        // Inizializzo una connessione websocket
                        const websocket = new ws_1.WebSocket(address);
                        // Inizializzo il websocket come se fosse un client
                        initWebsocket(websocket);
                        // Aggiungo l'evento per l'apertura e quindi l'invio dell'handshake
                        websocket.on('open', () => {
                            if (!this.websocket.enabled)
                                return;
                            // Costruisco il messaggio
                            const message = {
                                apiPrefix: this.url,
                                friendlyName: this.websocket.reverseClients.friendlyName
                            };
                            // Serializzo il messaggio
                            const bufferMessage = Buffer.from(JSON.stringify(message));
                            // Mando l'handshake
                            websocket.send(bufferMessage);
                        });
                        // Inserisco l'handler per l'errore, in modo da non crashare
                        websocket.on('error', () => { });
                        // Controllo se è specificato un timeout di riconnessione
                        if (timeoutReconnect != undefined)
                            // Al momento della chiusura
                            websocket.on('close', () => {
                                // Attendo la scadenza del timeout
                                setTimeout(() => {
                                    // Tento la riconnessione
                                    initReverseWebsocket(address, timeoutReconnect);
                                }, timeoutReconnect);
                            });
                    }
                    catch (exception) {
                    }
                };
                // Per ogni client
                for (const options of this.websocket.reverseClients.clients) {
                    // Costruisco l'indirizzo al quale connettermi
                    const address = (typeof options !== 'string' && options.useSecureConnection ? 'wss' : 'ws') + '://' +
                        (typeof options === 'string' ? options : options.address);
                    // Inizializzo una connessione websocket
                    initReverseWebsocket(address, (typeof options !== 'string' && options.timeoutReconnect) ? options.timeoutReconnect : undefined);
                }
            }
        }
    }
    /**
     * Gestisce una richiesta HTTP
     * @param request La richiesta HTTP da gestire
     * @param response La risposta HTTP da restituire
     */
    handleHTTP(request, response) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                // Controllo se è una richiesta di upgrade
                if (request.headers.upgrade != undefined) {
                    // Se si tratta di upgrade websocket, so come comportarmi
                    if (request.headers.upgrade == 'websocket' && this.websocket.enabled) {
                        // Controllo ci sia la chiave generata casualmente
                        if (request.headers['sec-websocket-key'] == undefined) {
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
                if (request.method == undefined || request.url == undefined)
                    throw MethodOrUrlUndefinedException;
                // Ottengo il body della richiesta
                let rawBody = yield new Promise((resolve) => {
                    // Dichiaro l'array per il body e il conteggio dei byte
                    let body = [];
                    let length = 0;
                    // Quando ricevo dei dati, li aggiungo al body
                    request.on('data', (data) => {
                        // Aggiungo il chunk all'array di dati
                        body.push(data);
                        // Aggiorno la lunghezza dei dati in arrivo
                        length += data.length;
                        // Troppi dati per una POST, termino la connessione
                        if (length > this.maxPostLength) {
                            // Termino forzatamente la richiesta
                            request.socket.destroy();
                        }
                    });
                    // Al termine della richiesta
                    request.on('end', () => {
                        // Concateno tutti i dati arrivati in un body
                        resolve(Buffer.concat(body));
                    });
                });
                // Ottengo il testo del body della richiesta e lo deserializzo
                const body = yield this.deserialize(rawBody, request.headers['content-type']);
                // Se il CORS è abilitato
                if (this.cors.enabled) {
                    // Se sono specificati dei domini permessi nelle opzioni, controllo che l'origin sia tra questi
                    if (this.cors.domains == undefined || (request.headers.origin != undefined && this.cors.domains.includes(request.headers.origin))) {
                        // Indico che la richiesta è disponibile all'origine corrente e che la risposta potrebbe variare
                        response.setHeader('Access-Control-Allow-Origin', (request.headers.origin == undefined) ? '*' : request.headers.origin);
                        response.setHeader('Vary', 'Origin');
                    }
                    else {
                        // Indico che la richiesta è disponibile a tutte le origini
                        response.setHeader('Access-Control-Allow-Origin', '*');
                    }
                    // Se si tratta di una richiesta OPTIONS, è una richiesta pre-flight
                    if (request.method === 'OPTIONS') {
                        // Ottengo tutti i metodi per l'url richiesto e inserisco il relativo header
                        const allowedMethods = ['OPTIONS'];
                        for (const method in this.urlMap)
                            if (this.findEndpoint(request.url, method) != undefined) {
                                allowedMethods.push(method);
                                break;
                            }
                        response.setHeader('Access-Control-Allow-Method', allowedMethods.join(', '));
                        // Se ci sono degli headers che vengono richiesti
                        if (request.headers['access-control-request-headers'] != undefined) {
                            // Se sono specificati degli headers permessi nelle opzioni
                            if (this.cors.headers != undefined) {
                                const headers = request.headers['access-control-request-headers'].split(',');
                                let permittedHeaders = [];
                                for (let i = 0; i < headers.length; i++) {
                                    if (this.cors.headers.includes(headers[i].trim().toLowerCase()))
                                        permittedHeaders.push(headers[i]);
                                }
                                // Restituisco solo quelli che sono richiesti e permessi
                                response.setHeader('Access-Control-Allow-Headers', permittedHeaders.join(', '));
                            }
                            else {
                                // Altrimenti restituisco in massa gli header richiesti
                                response.setHeader('Access-Control-Allow-Headers', request.headers['access-control-request-headers']);
                            }
                        }
                    }
                }
                if (request.method === 'OPTIONS') {
                    // Loggo la richiesta
                    if (this.log)
                        console.log('[' + process.pid + '] OPTIONS request to "' + request.url + '"');
                    // Inserisco l'header con il codice 204 No Content e termino la richiesta
                    response.writeHead(204);
                    response.end();
                    // Esco dalla funzione in quanto la richiesta è stata completata
                    return;
                }
                // Se il metodo è uno gestito dagli endpoint
                if (request.method === 'GET' || request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH' || request.method === 'DELETE') {
                    // Loggo la richiesta
                    if (this.log)
                        console.log('[' + process.pid + '] HTTP request ' + request.method + ' to "' + request.url + '"');
                    // Controllo se sono specificate della cartelle e se è una richiesta GET
                    if (request.method === 'GET' && this.directories != undefined) {
                        for (const directory of this.directories) {
                            let url = request.url.split('?')[0];
                            url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
                            url = url.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
                            url = (url === '/') ? '' : url;
                            // Controllo se l'url richiesto inizia con l'url della cartella
                            if (url.startsWith(directory.url)) {
                                // Rimuovo l'inizio del url richiesto
                                url = url.substring(directory.url.length);
                                // Ottengo il percorso del file
                                let filePath = path.join(directory.path, url);
                                while (true) {
                                    if (fs.existsSync(filePath)) {
                                        const stats = fs.statSync(filePath);
                                        if (!stats.isFile()) {
                                            filePath = path.join(filePath, 'index.html');
                                            continue;
                                        }
                                        const data = fs.readFileSync(filePath);
                                        response.writeHead(200, undefined, { 'Content-Type': mime.getType(filePath) || 'application/octet-stream' });
                                        response.end(data);
                                        return;
                                    }
                                    else
                                        break;
                                }
                            }
                        }
                    }
                    // Richiamo l'endpoint 
                    const result = yield this.call(request.method, request.url, body, request.headers);
                    // Mando la risposta al client
                    response.writeHead(result.status, undefined, { 'Content-Type': result.contentType });
                    response.end(result.content);
                    // Esco dalla funzione in quanto la richiesta è stata completata
                    return;
                }
                // Il server non è in grado di rispondere alla richiesta, lancio un'eccezione
                throw CannotHandleRequestException;
            }
            catch (exception) {
                if (exception instanceof Error)
                    exception = new DedaloException_1.default(exception.message, 500);
                else if (typeof exception === 'string')
                    exception = new DedaloException_1.default(exception, 500);
                else if (!(exception instanceof DedaloException_1.default))
                    exception = GenericException;
                if (exception instanceof DedaloException_1.default) {
                    // Stampo l'errore nella richiesta HTTP
                    const result = yield this.serialize(this.formatError(exception));
                    response.writeHead(exception.getResponseCode(), undefined, { 'content-type': this.responseType });
                    response.end(result);
                }
            }
        });
    }
    /**
     * Gestire una richiesta websocket
     * @param wsData I dati correlati al websocket che esegue la richiesta
     * @param data I dati della richiesta
     */
    handleWS(wsData, data) {
        return __awaiter(this, void 0, void 0, function* () {
            let messageHeader = undefined;
            try {
                // Ottengo il buffer in arrivo
                const buffer = ((Array.isArray(data)) ? Buffer.concat(data) : ((data instanceof ArrayBuffer) ? Buffer.from(data) : data));
                // Ottengo la posizione dell'header
                const endMessageHeader = buffer.indexOf(this.websocketBoundary);
                // Ottengo l'header
                const bufferMessageHeader = buffer.slice(0, endMessageHeader);
                // Deserializzo l'header
                messageHeader = yield this.deserialize(bufferMessageHeader, this.websocketContentType);
                // Controllo per l'intellisense
                if (messageHeader == undefined)
                    throw GenericException;
                // Ottengo il contenuto
                const bufferBody = buffer.slice(endMessageHeader + this.websocketBoundary.length);
                // Deserializzo il contenuto
                const body = yield this.deserialize(bufferBody);
                // Normalizzo l'url
                let url = messageHeader.url.split('?')[0];
                url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
                url = url.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
                url = (url === '/') ? '' : url;
                // Loggo la richiesta
                if (this.log)
                    console.log('[' + process.pid + '] Websocket request ' + messageHeader.method + ' to "' + messageHeader.url + '"');
                if (messageHeader.method != 'GET' && messageHeader.method !== 'POST' && messageHeader.method !== 'PUT' && messageHeader.method !== 'PATCH' && messageHeader.method !== 'DELETE')
                    throw new DedaloException_1.default('Invalid method', 400);
                // Richiamo la funzione
                const result = yield this.call(messageHeader.method, url, body, {}, wsData.common);
                // Inizializzo il messaggio
                const headerBuffer = yield this.serialize({ id: messageHeader.id, contentType: result.contentType, status: result.status }, this.websocketContentType);
                // Mando i buffer concatenati al websocket
                wsData.ws.send(Buffer.concat([headerBuffer, this.websocketBoundary, result.content]));
            }
            catch (exception) {
                if (exception instanceof Error)
                    exception = new DedaloException_1.default(exception.message, 500);
                else if (typeof exception === 'string')
                    exception = new DedaloException_1.default(exception, 500);
                else if (!(exception instanceof DedaloException_1.default))
                    exception = GenericException;
                if (exception instanceof DedaloException_1.default) {
                    // Stampo l'errore sul websocket
                    const content = yield this.serialize(this.formatError(exception), this.responseType);
                    // Se non sono nemmeno riuscito a leggere l'header, lascio perdere la risposta
                    if (messageHeader == undefined)
                        return;
                    // Inizializzo il messaggio
                    const headerBuffer = yield this.serialize({ id: messageHeader.id, contentType: this.responseType, status: exception.getResponseCode() }, this.websocketContentType);
                    // Mando i buffer concatenati al websocket
                    wsData.ws.send(Buffer.concat([headerBuffer, this.websocketBoundary, content]));
                }
            }
        });
    }
    /**
     * Formatta l'eccezione
     * @param exception L'eccezione da formattare
     */
    formatError(exception) {
        return {
            message: exception.getMessage(),
            field: exception.getField()
        };
    }
    /**
     * Gestisce una chiamata API con la relativa autenticazione
     * @param method Il metodo della chiamata API
     * @param url L'url della chiamata API
     * @param body Il body passato alla chiamata API
     * @param common L'oggetto da passare in this.common
     * @param id L'id del websocket
     * @param getCookie La funzione da utilizzare per ottenere l'oggetto dei cookie. Disponibile solo per le richieste HTTP.
     * @param setCookie La funzione da utilizzare per impostare un cookie. Disponibile solo per le richieste HTTP.
     * @returns Un oggetto formattato con le funzioni formatResult e formatError
     */
    call(method, url, body = {}, headers = {}, common) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                // Cerco l'endpoint secondo la richiesta
                const fnData = this.findEndpoint(url, method);
                // Controllo se l'endpoint esiste
                if (fnData == undefined)
                    throw UrlNotFoundException;
                // Divido l'url
                const splittedUrl = url.split('?');
                // Estrapolo i paramentri nella query string
                let query = {};
                // Se ci sono dei dati nella query
                if (splittedUrl && splittedUrl.length > 1)
                    query = yield this.deserialize(Buffer.from(splittedUrl[1]), 'application/x-www-form-urlencoded');
                // Elimino i parametri dall'url e lo normalizzo
                url = splittedUrl[0];
                url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
                url = url.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
                url = (url === '/') ? '' : url;
                // Estrapolo i parametri dall'url
                const params = {};
                const urlParts = url.split("/");
                const routeParts = fnData.url.split("/");
                for (let i = 0; i < routeParts.length; i++) {
                    const routePart = routeParts[i];
                    if (routePart.startsWith(":")) {
                        const parameterName = routePart.substr(1);
                        const parameterValue = urlParts[i];
                        params[parameterName] = parameterValue;
                    }
                    else if (routePart !== urlParts[i]) {
                        // Non dovremmo arrivare qui
                    }
                }
                // Inizializzo il "this" da utilizzare con la funzione
                const tmpThis = {
                    api: this,
                    headers,
                    params,
                    query,
                    body,
                    contentType: this.responseType,
                    common: (common == undefined) ? ((this.common == undefined) ? {} : new this.common()) : common,
                    metadata: fnData.metadata.metadata
                };
                // Per ogni funzione presente nel controller
                Object.getOwnPropertyNames(fnData.controller.prototype).filter((name) => {
                    return name !== 'constructor' &&
                        typeof fnData.controller.prototype[name] === "function" &&
                        !fnData.controller.prototype[name].isStatic;
                }).forEach((fnName) => {
                    // Inserisco una "funzione proxy" per richiamare la funzione presente con lo stesso this
                    tmpThis[fnName] = (...args) => {
                        return fnData.controller.prototype[fnName].apply(tmpThis, args);
                    };
                });
                // Richiamo tutti i callback "before"
                for (const data of this.callbacks)
                    if (data.type === 'before')
                        yield data.callback.apply(tmpThis);
                try {
                    // Controllo se la funzione attuale contiene funzioni di autorizzazione
                    if (fnData.metadata.check != undefined || this.authOpt.defaultFnNames.length > 0) {
                        // Estrapolo le funzioni da richiamare e "mustHaveConfirmFromAll"
                        let fnNames = fnData.metadata.check != undefined ? fnData.metadata.check.functions : this.authOpt.defaultFnNames;
                        let mustHaveConfirmFromAll = fnData.metadata.check != undefined ? fnData.metadata.check.mustHaveConfirmFromAll : this.authOpt.mustHaveConfirmFromAll;
                        // Dichiaro il flag per l'autenticazione
                        let authenticated = fnNames.length > 0 ? false : true;
                        // Per ogni funzione di autorizzazione
                        for (let i = 0; i < fnNames.length; i++) {
                            const fn = this.authFns[fnNames[i]];
                            const args = this.getArgsFromBody(fn, params, query, body);
                            const result = yield fn.function.apply(tmpThis, args);
                            // Se basta una funzione che sia valida, e la funzione corrente è valida
                            if (!mustHaveConfirmFromAll && result) {
                                // Autenticato
                                authenticated = true;
                                break;
                            }
                            // Se servono tutte le funzioni valide
                            if (mustHaveConfirmFromAll) {
                                // Se la funzione corrente non è valida
                                if (!result) {
                                    // Non autenticato
                                    authenticated = false;
                                    break;
                                }
                                // Se la funzione corrente è l'ultima
                                if (fnNames.length - 1 === i) {
                                    // Autenticato
                                    authenticated = true;
                                    break;
                                }
                            }
                        }
                        // Controllo se l'autenticazione è fallita
                        if (!authenticated)
                            throw UnauthorizatedException;
                    }
                    // Estrapolo gli argomenti e richiamo la funzione
                    const result = yield fnData.function.apply(tmpThis, this.getArgsFromBody(fnData, params, query, body));
                    // Richiamo tutti i callback "after"
                    for (const data of this.callbacks)
                        if (data.type === 'after')
                            yield data.callback.apply(tmpThis);
                    // Formatto e serializzo il contenuto
                    const content = yield this.serialize(result, tmpThis.contentType);
                    // Lo restituisco
                    return {
                        status: 200,
                        contentType: tmpThis.contentType,
                        content
                    };
                }
                catch (exception) {
                    // Se è un'eccezione delle API
                    if (exception instanceof DedaloException_1.default) {
                        // Stampo l'errore nella richiesta HTTP
                        const content = yield this.serialize(this.formatError(exception), this.responseType);
                        return {
                            status: exception.getResponseCode(),
                            contentType: this.responseType,
                            content
                        };
                    }
                    else
                        throw exception;
                }
            }
            catch (exception) {
                if (exception instanceof Error)
                    exception = new DedaloException_1.default(exception.message, 500);
                else if (typeof exception === 'string')
                    exception = new DedaloException_1.default(exception, 500);
                else if (!(exception instanceof DedaloException_1.default))
                    exception = GenericException;
                if (exception instanceof DedaloException_1.default) {
                    // Stampo l'errore nella richiesta HTTP
                    const content = yield this.serialize(this.formatError(exception), this.responseType);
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
                };
            }
        });
    }
    /**
     * Deserializza un buffer di dati, a seconda del content type
     * @param value Il Buffer da deserializzare
     * @param contentType Il tipo di contenuto nel buffer
     * @returns L'oggetto, trasposto dal buffer, deserializzato
     */
    deserialize(value, contentType = this.responseType) {
        return __awaiter(this, void 0, void 0, function* () {
            // Se è un array, è per forza di Buffer: lo converto in Buffer
            if (Array.isArray(value))
                value = Buffer.concat(value);
            // Se non sono presenti byte nel Buffer, restituisco un oggetto vuoto
            if (value instanceof Buffer && value.length === 0)
                return {};
            for (const formatterName in this.formatters) {
                const formatter = this.formatters[formatterName];
                if ((formatter.check != undefined && formatter.check(contentType)) || formatterName === contentType)
                    // Restituisco il valore restituito
                    return yield formatter.fromBuffer(value, contentType);
            }
            throw CannotDeserializeException;
        });
    }
    /**
     * Formatta la risposta, in accordo al valore in this.responseType
     * @param value Il valore da formattare
     * @returns Un oggetto con la risposta formattata e il suo content-type
     */
    serialize(value, contentType = this.responseType) {
        return __awaiter(this, void 0, void 0, function* () {
            for (const formatterName in this.formatters) {
                const formatter = this.formatters[formatterName];
                if ((formatter.check != undefined && formatter.check(contentType)) || formatterName === contentType) {
                    if (formatter.toBuffer == undefined)
                        break;
                    // Restituisco il valore restituito
                    return yield formatter.toBuffer(value, contentType);
                }
            }
            // Di default tento di convertire il value in Buffer
            try {
                return (value instanceof Buffer) ? value : Buffer.from(value);
            }
            catch (exception) {
                throw CannotSerializeException;
            }
        });
    }
    /**
     * Estrapola gli argomenti da una funzione
     * @param controller Il controller a cui appartiene la funzione
     * @param fn La funzione dal quale estrarre i parametri
     * @returns Un'array di parametri, con il nome, valore di default e tipo
     */
    getArgsFromFunction(controller, fn) {
        const fnString = fn.toString();
        const fnSignature = fnString.split('(', 2)[1].split(')', 2)[0]; // Ottengo il contenuto tra le due parentesi tonde
        const parametersMetadata = Reflect.getMetadata(Symbol_4.default, controller.prototype, fn.name);
        return fnSignature.length === 0 ? [] : fnSignature.split(',').map((args, index) => {
            let [name, value] = args.split('=').map(v => v.trim());
            if (value === undefined) {
                for (let line of fnString.split(/\r?\n/)) {
                    // Dichiaro l'inizio e il fine riga
                    const start = `if (${name} === void 0) { ${name} = `;
                    const end = '; }';
                    // Elimino gli spazi all'inizio e alla fine
                    line = line.trim();
                    // Se la riga corrisponde
                    if (line.startsWith(start) && line.endsWith(end)) {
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
            };
        });
    }
    /**
     * Estrapola un'array di parametri per una funzione, da un body
     * @param fnData I dati riguardanti la funzione
     * @param query L'oggetto "query", ottenuto dall'url, da cui estrapolare i dati
     * @param body Il body da cui estrapolare i dati
     * @returns Restituisce un'array di dati presi dal body, nell'ordine richiesto dalla funzione
     */
    getArgsFromBody(fnData, params, query, body) {
        // Ottengo gli argomenti, tratti dal body e dalla query
        const args = [];
        // Se ci sono dei parametri e la funzione necessita di argomenti, li parso
        if (fnData.arguments.length > 0 && body !== undefined)
            fnData.arguments.forEach((arg) => {
                // Se è presente tra i parametri della richiesta, lo inserisco
                if ((arg.from === 'query' || arg.from === 'any') && arg.name in query) {
                    args.push(query[arg.name]);
                }
                else if ((arg.from === 'body' || arg.from === 'any') && arg.name in body) {
                    args.push(body[arg.name]);
                }
                else if ((arg.from === 'params' || arg.from === 'any') && arg.name in params) {
                    args.push(params[arg.name]);
                }
                else {
                    // Altrimenti controllo se ha un valore di dafault
                    if (arg.hasDefaultValue)
                        args.push(arg.defaultValue);
                    else {
                        // Non c'è un parametro richiesto, lancio un'eccezione
                        throw MissingParameterException;
                    }
                }
            });
        else 
        // Se non ci sono parametri, controllo se c'è almeno un'argomento obbligatorio
        if (fnData.needAtLeastOneArgument)
            // Mancano degli argomenti, lancio un'eccezione
            throw MissingParameterException;
        return args;
    }
    /**
     * Trova un endpoint
     * @param url L'url dell'endpoint
     * @param method Il metodo nel quale cercarlo. Se non specificato, cerca in tutti i metodi possibili
     * @returns L'istanza dell'endpoint o undefined
     */
    findEndpoint(url, method) {
        // Estrapolo i metodi dove cercare l'endpoint
        const methods = (method == undefined) ? Object.keys(this.urlMap) : [method];
        // Normalizzo l'url
        url = url.split('?')[0];
        url = url.startsWith('/') ? url.slice(1) : url; // Rimuovo lo slash all'inizio
        url = url.endsWith('/') ? url : url + '/'; // Inserisco lo slash alla fine
        url = (url === '/') ? '' : url;
        // Divido l'url in più parti
        const urlParts = url.split("/");
        for (const method of methods)
            for (const endpoint of this.urlMap[method]) {
                const patternParts = endpoint.url.split("/");
                let found = true;
                // Se hanno una lunghezza diversa, gli url non possono combaciare
                if (urlParts.length !== patternParts.length)
                    // Salto l'endpoint corrente
                    continue;
                // Per ogni parte del pattern
                for (let i = 0; i < patternParts.length; i++) {
                    const patternPart = patternParts[i];
                    // Se la parte inizia con i due punti
                    if (patternPart.startsWith(":"))
                        // Ignoro i parametri, che potrebbero cambiare valore
                        continue;
                    // Se la parte non corrisponde con l'url
                    if (patternPart !== urlParts[i]) {
                        // Esco dal ciclo
                        found = false;
                        break;
                    }
                }
                // Se l'url coincide          
                if (found)
                    // Restituisco l'endpoint
                    return endpoint;
            }
    }
    /**
     * Ottiene un'array di websocket con i relativi dati collegati
     */
    getWebsocket() {
        return __awaiter(this, void 0, void 0, function* () {
            // Se il cluster è abilitato
            if (this.clusterOpt.enabled === true) {
                // Inizializzo il messaggio
                const message = {
                    type: 'message',
                    event: 'GET_ALL_WEBSOCKET'
                };
                // Se sono il processo primario
                if (node_cluster_1.default.isPrimary)
                    // Fingo che il messaggio sia arrivato da un processo figlio e ne restituisco i dati
                    return (yield this.handleClusterMessage(message)).data;
                else
                    return new Promise((resolve) => {
                        // Genero un id univoco per il messaggio
                        let messageId = undefined;
                        while (messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                            messageId = DedaloServer.generateId();
                        // Aggiungo il messaggio all'array
                        this.clusterMessages.push(Object.assign(Object.assign({}, message), { resolve: resolve }));
                        // Mando il messaggio al processo principale
                        process.send(message);
                    });
            }
            return this.getLocalWebsockets();
        });
    }
    getLocalWebsockets() {
        return __awaiter(this, void 0, void 0, function* () {
            return this.websocketClients.map((wsData) => {
                return {
                    id: wsData.id,
                    common: wsData.common
                };
            });
        });
    }
    /**
     * Emette un evento per uno o più websocket
     * @param id L'id o gli ids a cui emettere l'evento. Se è specificato "breadcast", viene mandato a tutti i websocket
     * @param event Il nome dell'evento da emettere
     * @param data I dati relativi all'evento
     */
    emit(id, event, data) {
        var _a;
        return __awaiter(this, void 0, void 0, function* () {
            if (((_a = this.clusterOpt) === null || _a === void 0 ? void 0 : _a.enabled) === true) {
                const message = {
                    type: 'message',
                    event: 'EMIT',
                    data: {
                        ids: id,
                        event: event,
                        data: data
                    }
                };
                if (node_cluster_1.default.isPrimary)
                    this.handleClusterMessage(message);
                else
                    process.send(message);
            }
            else
                this.emitToLocalWebsockets(id, event, data);
        });
    }
    emitToLocalWebsockets(id, event, data, contentType = this.responseType) {
        return __awaiter(this, void 0, void 0, function* () {
            // Converto l'id singolo in broadcast
            if (!Array.isArray(id) && id !== 'broadcast')
                id = [id];
            // Inizializzo l'header
            const headerBuffer = yield this.serialize({ eventName: event, contentType }, this.websocketContentType);
            // Converto i dati in buffer
            const buffer = Buffer.concat([headerBuffer, this.websocketBoundary, (yield this.serialize(data))]);
            // Invio i dati ai websocket
            for (const wsData of this.websocketClients)
                if (id === 'broadcast' || id.includes(wsData.id))
                    wsData.ws.send(buffer);
        });
    }
    /**
     * Gestisce i messaggi in arrivo dal cluster e ne restituisce una risposta, se prevista dal protocollo.
     * @param message La stringa del messaggio appena arrivata
     * @param worker Se il messaggio proviene da un processo figlio, la sua istanza per restituire una risposta
     * @returns La risposta del messaggio o void se non è prevista
     */
    handleClusterMessage(message, worker) {
        return __awaiter(this, void 0, void 0, function* () {
            // Se si tratta di un messaggio, rispondo opportunamente al tipo
            if (message.type === 'message')
                if (node_cluster_1.default.isPrimary) {
                    switch (message.event) {
                        case 'IS_ID_AVAILABLE': {
                            const promises = [];
                            const id = message.data.id;
                            // Per ogni processo figlio
                            this.clusterWorkers.forEach((worker) => {
                                // Inserisco in ids la promise in attesa degli id
                                promises.push(new Promise((resolve) => {
                                    // Genero un id univoco per il messaggio
                                    let messageId = undefined;
                                    while (messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                        messageId = DedaloServer.generateId();
                                    // Inizializzo il messaggio
                                    const message = {
                                        type: 'message',
                                        id: messageId,
                                        event: 'IS_ID_AVAILABLE',
                                        data: { id: id }
                                    };
                                    // Aggiungo il messaggio all'array
                                    this.clusterMessages.push(Object.assign(Object.assign({}, message), { resolve: resolve }));
                                    // Mando il messaggio al worker
                                    worker.send(message);
                                }));
                            });
                            // Controllo che tutti abbiano dato l'ok
                            const isAvailable = (yield Promise.all(promises)).every(available => available);
                            // Costruisco la risposta
                            const response = {
                                type: 'response',
                                id: message.id,
                                data: isAvailable
                            };
                            // Mando la risposta al worker
                            if (worker != undefined)
                                worker.send(response);
                            // Restituisco la risposta
                            return response;
                        }
                        case 'GET_ALL_WEBSOCKET':
                            const promises = [];
                            // Per ogni processo figlio
                            this.clusterWorkers.forEach((worker) => {
                                // Inserisco in ids la promise in attesa degli id
                                promises.push(new Promise((resolve) => {
                                    // Genero un id univoco per il messaggio
                                    let messageId = undefined;
                                    while (messageId == undefined || this.clusterMessages.some(msg => msg.id === messageId))
                                        messageId = DedaloServer.generateId();
                                    // Inizializzo il messaggio
                                    const message = {
                                        type: 'message',
                                        event: 'GET_ALL_WEBSOCKET',
                                        id: messageId
                                    };
                                    // Aggiungo il messaggio all'array
                                    this.clusterMessages.push(Object.assign(Object.assign({}, message), { resolve: resolve }));
                                    // Mando il messaggio al worker
                                    worker.send(message);
                                }));
                            });
                            // Costruisco la risposta
                            const response = {
                                type: 'response',
                                id: message.id,
                                data: (yield Promise.all(promises)).flat()
                            };
                            // Mando la risposta al worker
                            if (worker != undefined)
                                worker.send(response);
                            // Restituisco la risposta
                            return response;
                        case 'EMIT':
                            // Controllo che non venga usato il nome * per non confondere l'accesso a tutti gli eventi dal client
                            if ((Array.isArray(message.data.ids) && message.data.ids.includes('*')) || message.data.ids === '*')
                                throw new Error('You can\'t use the * (wildcard) as a name of event');
                            // Per ogni processo figlio
                            this.clusterWorkers.forEach((worker) => {
                                // Mando il messaggio al worker
                                worker.send({
                                    type: 'message',
                                    event: 'EMIT',
                                    data: message.data
                                });
                            });
                            break;
                    }
                }
                else {
                    switch (message.event) {
                        case 'IS_ID_AVAILABLE':
                            // Ottengo l'id del nuovo websocket
                            const id = message.data.id;
                            // Controllo se l'id è disponibile sul worker corrente
                            const isAvailable = !this.websocketClients.some(wsData => wsData.id === id);
                            // Creo la risposta
                            const response = {
                                type: 'response',
                                id: message.id,
                                data: isAvailable
                            };
                            // Invio la risposta al processo principale
                            process.send(response);
                            break;
                        case 'GET_ALL_WEBSOCKET': {
                            // Creo la risposta
                            const response = {
                                type: 'response',
                                id: message.id,
                                data: yield this.getLocalWebsockets()
                            };
                            // Invio la risposta al processo principale
                            process.send(response);
                            break;
                        }
                        case 'EMIT':
                            this.emitToLocalWebsockets(message.data.ids, message.data.event, message.data.data);
                            break;
                    }
                }
            else if (message.type === 'response') {
                // Se si tratta di una risposta, controllo se c'è un messaggio al quale rispondere
                for (let i = 0; i < this.clusterMessages.length; i++) {
                    const message = this.clusterMessages[i];
                    // Se l'id coincide
                    if (message.id === message.id) {
                        // Termino la promise
                        message.resolve(message.data);
                        // Rimuovo il messaggio dall'array
                        this.clusterMessages.splice(i, 1);
                        // Esco dal ciclo
                        break;
                    }
                }
            }
        });
    }
    /**
     * Genera un id identificativo per i websocket o i messaggi cluster
     * @returns Una stringa generata casualmente
     */
    static generateId() {
        const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let id = '';
        for (let i = 0; i < 20; i++)
            id += characters.charAt(Math.floor(Math.random() * characters.length));
        return id;
    }
    /**
     * Permette di impostare il mime type della risposta da restituire
     * @param responseType Il nome del mime type, ad esempio: application/json
     * @param strictCheck Indica se verificare la presenza del formattatore
     */
    setResponseType(responseType, strictCheck = true) {
        // Dichiaro il flag: se strictCheck è false, il flag è già a true
        let found = !strictCheck;
        // Se è necessario uno strictCheck
        if (strictCheck)
            for (const formatterName in this.formatters) {
                const formatter = this.formatters[formatterName];
                if (formatter.toBuffer != undefined && (formatter.check != undefined && formatter.check(responseType)) || formatterName === responseType) {
                    found = true;
                    break;
                }
            }
        // Se non l'ho trovato, sollevo un'errore
        if (!found)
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
    addParser(contentType, parser, strictCheck = true) {
        // Se necessario, controllo se il formattatore è già presente
        if (strictCheck && this.formatters[contentType] != undefined)
            throw new Error('The formatter "' + contentType + '" is already present');
        // Imposto il formattatore
        this.formatters[contentType] = parser;
    }
}
exports.default = DedaloServer;
