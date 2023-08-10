import ClientOptions from '../interfaces/ClientOptions';
import Controller from "../classes/Controller";
export default interface Options<T> {
    url?: string;
    controllers: Array<typeof Controller<T>>;
    responseType?: string;
    maxPostLength?: number;
    auth?: {
        authController: typeof Controller<T>;
        defaultFnNames?: string[];
        mustHaveConfirmFromAll?: boolean;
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
    callbacks?: Array<{
        type: 'before' | 'after';
        callback: () => void;
        [key: string]: any;
    }>;
    common?: new () => T;
    log?: boolean;
}
