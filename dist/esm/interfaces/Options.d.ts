import ClientOptions from '../interfaces/ClientOptions';
import Controller from "../classes/Controller";
export default interface Options<T, K> {
    url?: string;
    controllers: Array<typeof Controller<T, K>>;
    responseType?: string;
    maxPostLength?: number;
    middleware?: {
        controller: typeof Controller<T, K>;
        defaultMiddlewares?: string[];
        confirmFromAll?: boolean;
    };
    http?: ({
        enabled: false;
    } | {
        enabled: true;
        port?: number;
    }) | boolean;
    https?: ({
        enabled: true;
        port?: number;
        keyPath: string;
        certPath: string;
    } | {
        enabled: false;
    }) | false;
    websocket?: ({
        enabled: true;
        onHttp?: boolean | number;
        onHttps?: boolean;
        reverseClients?: {
            friendlyName: string;
            clients: Array<string | ClientOptions>;
        };
    } | {
        enabled: false;
    }) | boolean;
    cors?: ({
        enabled: true;
        domains?: Array<string>;
        headers?: Array<string>;
    } | {
        enabled: false;
    }) | boolean;
    cluster?: ({
        enabled: true;
        length: number | 'max';
    } | {
        enabled: false;
    }) | boolean;
    directories?: Array<string | {
        path: string;
        url?: string;
    }>;
    session?: new () => T;
    temporarySession?: new () => K;
    log?: boolean;
}
