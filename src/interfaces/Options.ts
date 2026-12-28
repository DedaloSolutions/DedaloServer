import ClientOptions from '../interfaces/ClientOptions';
import CorsOptions from '../interfaces/CorsOptions';
import DirectoryOptions from '../interfaces/DirectoryOptions';
import ErrorContext from '../interfaces/ErrorContext';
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
               { enabled: false }) & { reverseClients?: Array<ClientOptions>, pingInterval?: number }) | boolean,
    cors?: (({ enabled: true } & CorsOptions) |
          { enabled: false }) | boolean
    cluster?: ({ enabled: true, length: number | 'max' } | { enabled: false }) | boolean,
    directories?: Array<string | DirectoryOptions>,
    session?: new() => T,
    log?: boolean,
    trustProxy?: boolean,
    onError?: (exception: unknown, context: ErrorContext) => any | Promise<any>
}