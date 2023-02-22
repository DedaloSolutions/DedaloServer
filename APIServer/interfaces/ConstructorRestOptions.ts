import Controller from "../classes/Controller"

export default interface ConstructorRestOptions {
    url: string,
    controllers: Array<{ controller: typeof Controller, url: string }>
    response?: 'json' | 'bson' | 'raw',
    auth?: {
        authController: typeof Controller,
        defaultFnNames?: string[],
        mustHaveConfirmFromAll?: boolean
    },
    http?: ({ enabled: false } | { enabled: true, port?: number }) | boolean,
    https?: ({ enabled: true, port?: number, keyPath: string, certPath: string } |
           { enabled: false }) | false,
    websocket?: ({ enabled: true, onHttp?: boolean, onHttps?: boolean } |
               { enabled: false }) | boolean,
    cors?: ({ enabled: true, domains?: Array<string>, headers?: Array<string> } |
          { enabled: false }) | boolean,
    database?: {
        host: string,
        user: string,
        password: string,
        database?: string,
        connectionLimit?: number,
        ssh?: {
            host: string,
            port?: number,
            username: string,
            password?: string,
            privateKeyPath?: string
        }
    }
}