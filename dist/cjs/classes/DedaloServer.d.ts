/// <reference types="node" />
/// <reference types="node" />
/// <reference types="node" />
import * as http from 'node:http';
import { Worker } from 'node:cluster';
import 'reflect-metadata';
import Controller from './Controller';
import DedaloException from './DedaloException';
import Argument from '../interfaces/Argument';
import ClientOptions from '../interfaces/ClientOptions';
import ClusterMessage from '../interfaces/ClusterMessage';
import ClusterResponse from '../interfaces/ClusterResponse';
import Options from '../interfaces/Options';
import EndpointData from '../interfaces/EndpointData';
import FunctionData from '../interfaces/FunctionData';
import WebsocketData from '../interfaces/WebsocketData';
import Formatter from '../interfaces/Formatter';
export default class DedaloServer<T> {
    protected url: string;
    protected responseType: string;
    protected cors: {
        enabled: false;
    } | {
        enabled: true;
        domains?: Array<string>;
        headers?: Array<string>;
    };
    protected maxPostLength: number;
    protected urlMap: {
        [method: string]: Array<EndpointData<T>>;
    };
    protected authFns: {
        [key: string]: FunctionData<T>;
    };
    protected authOpt: {
        defaultFnNames: string[];
        mustHaveConfirmFromAll: boolean;
    };
    protected http: {
        enabled: false;
    } | {
        enabled: true;
        port?: number;
    };
    protected https: {
        enabled: false;
    } | {
        enabled: true;
        port?: number;
        keyPath: string;
        certPath: string;
    };
    protected websocket: {
        enabled: false;
    } | {
        enabled: true;
        onHttp?: boolean | number;
        onHttps?: boolean;
        reverseClients?: {
            friendlyName: string;
            clients: Array<string | ClientOptions>;
        };
    };
    protected clusterWorkers: Array<Worker>;
    protected clusterMessages: Array<ClusterMessage & {
        resolve: (data: any) => void;
    }>;
    protected clusterOpt: {
        enabled: false;
    } | {
        enabled: true;
        length: number | 'max';
    };
    protected websocketClients: Array<WebsocketData<T>>;
    protected readonly websocketContentType: string;
    protected readonly websocketBoundary: Buffer;
    protected callbacks: Array<{
        type: 'before' | 'after';
        callback: () => void;
    }>;
    protected directories?: Array<{
        path: string;
        url: string;
    }>;
    protected common?: new () => T;
    protected log: boolean;
    protected formatters: {
        [mimeType: string]: Formatter;
    };
    /**
     * Costruttore della classe RestApi
     * @param baseUrl L'url di base delle API
     * @param allowCors Le opzioni per il CORS
     * @param authOpt Le opzioni di default per l'autenticazione
     * @param arrController I controller da inserire nelle RestApi
     */
    constructor(options: Options<T>);
    /**
     * Avvia tutti i server richiesti nella configurazione
     */
    start(): void;
    /**
     * Gestisce una richiesta HTTP
     * @param request La richiesta HTTP da gestire
     * @param response La risposta HTTP da restituire
     */
    protected handleHTTP(request: http.IncomingMessage, response: http.ServerResponse): Promise<void>;
    /**
     * Gestire una richiesta websocket
     * @param wsData I dati correlati al websocket che esegue la richiesta
     * @param data I dati della richiesta
     */
    protected handleWS(wsData: WebsocketData<T>, data: Buffer | ArrayBuffer | Buffer[]): Promise<void>;
    /**
     * Formatta l'eccezione
     * @param exception L'eccezione da formattare
     */
    protected formatError(exception: DedaloException): {
        message: string;
        field: string | undefined;
    };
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
    protected call(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, body?: {
        [key: string]: any;
    }, headers?: {
        [key: string]: string | string[] | undefined;
    }, common?: T): Promise<{
        status: number;
        contentType: string;
        content: Buffer;
    }>;
    /**
     * Deserializza un buffer di dati, a seconda del content type
     * @param value Il Buffer da deserializzare
     * @param contentType Il tipo di contenuto nel buffer
     * @returns L'oggetto, trasposto dal buffer, deserializzato
     */
    protected deserialize(value: Buffer, contentType?: string): Promise<any>;
    /**
     * Formatta la risposta, in accordo al valore in this.responseType
     * @param value Il valore da formattare
     * @returns Un oggetto con la risposta formattata e il suo content-type
     */
    protected serialize(value: any, contentType?: string): Promise<Buffer>;
    /**
     * Estrapola gli argomenti da una funzione
     * @param controller Il controller a cui appartiene la funzione
     * @param fn La funzione dal quale estrarre i parametri
     * @returns Un'array di parametri, con il nome, valore di default e tipo
     */
    protected getArgsFromFunction(controller: typeof Controller<T>, fn: Function): Argument[];
    /**
     * Estrapola un'array di parametri per una funzione, da un body
     * @param fnData I dati riguardanti la funzione
     * @param query L'oggetto "query", ottenuto dall'url, da cui estrapolare i dati
     * @param body Il body da cui estrapolare i dati
     * @returns Restituisce un'array di dati presi dal body, nell'ordine richiesto dalla funzione
     */
    protected getArgsFromBody(fnData: FunctionData<T>, params: {
        [key: string]: any;
    }, query: {
        [key: string]: any;
    }, body: {
        [key: string]: any;
    }): Array<any>;
    /**
     * Trova un endpoint
     * @param url L'url dell'endpoint
     * @param method Il metodo nel quale cercarlo. Se non specificato, cerca in tutti i metodi possibili
     * @returns L'istanza dell'endpoint o undefined
     */
    protected findEndpoint(url: string, method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'): EndpointData<T> | undefined;
    /**
     * Ottiene un'array di websocket con i relativi dati collegati
     */
    getWebsocket(): Promise<Array<{
        id: string;
        common?: T;
    }>>;
    protected getLocalWebsockets(): Promise<Array<{
        id: string;
        common?: T;
    }>>;
    /**
     * Emette un evento per uno o più websocket
     * @param id L'id o gli ids a cui emettere l'evento. Se è specificato "breadcast", viene mandato a tutti i websocket
     * @param event Il nome dell'evento da emettere
     * @param data I dati relativi all'evento
     */
    emit(id: string | string[] | 'broadcast', event: string, data: any): Promise<void>;
    protected emitToLocalWebsockets(id: string | string[] | 'broadcast', event: string, data: any, contentType?: string): Promise<void>;
    /**
     * Gestisce i messaggi in arrivo dal cluster e ne restituisce una risposta, se prevista dal protocollo.
     * @param message La stringa del messaggio appena arrivata
     * @param worker Se il messaggio proviene da un processo figlio, la sua istanza per restituire una risposta
     * @returns La risposta del messaggio o void se non è prevista
     */
    protected handleClusterMessage(message: ClusterMessage | ClusterResponse<T>, worker?: Worker): Promise<ClusterResponse<T> | undefined>;
    /**
     * Genera un id identificativo per i websocket o i messaggi cluster
     * @returns Una stringa generata casualmente
     */
    protected static generateId(): string;
    /**
     * Permette di impostare il mime type della risposta da restituire
     * @param responseType Il nome del mime type, ad esempio: application/json
     * @param strictCheck Indica se verificare la presenza del formattatore
     */
    setResponseType(responseType: string, strictCheck?: boolean): void;
    /**
     * Permette di aggiungere un parser di un mime type
     * @param contentType Il mime type del quale si occupa il formattatore
     * @param parser Il parser con le sue relative funzioni
     * @param strictCheck Indica se verificare di non sovrascrivere formattatori già esistenti
     */
    addParser(contentType: string, parser: Formatter, strictCheck?: boolean): void;
}
