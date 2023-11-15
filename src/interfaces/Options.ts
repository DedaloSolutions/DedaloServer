import ClientOptions from '../interfaces/ClientOptions';
import Controller from "../classes/Controller"
import ConcatMiddleware from '../classes/ConcatMiddleware';

export default interface Options<T> {
    url?: string,
    name: string,
    controllers: Array<typeof Controller<T>>,
    responseType?: string,
    maxPostLength?: number, 
    middleware?: {
        controller: typeof Controller<T>,
        defaultMiddlewares?: string | string[] | ConcatMiddleware,
        confirmFromAll?: boolean
    },
    http?: ({ enabled: false } | { enabled: true, port?: number }) | boolean,
    https?: ({ enabled: true, port?: number, keyPath: string, certPath: string } |
           { enabled: false }) | false,
    websocket?: (({ enabled: true, onHttp?: boolean | number, onHttps?: boolean } |
               { enabled: false }) & { reverseClients?: Array<ClientOptions> }) | boolean,
    cors?: ({ enabled: true, domains?: Array<string>, headers?: Array<string> } |
          { enabled: false }) | boolean
    cluster?: ({ enabled: true, length: number | 'max' } | { enabled: false }) | boolean,
    directories?: Array<string | { path: string, url?: string }>,
    session?: new() => T,
    log?: boolean
}