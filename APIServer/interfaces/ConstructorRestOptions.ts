import Controller from "../classes/Controller"

export default interface ConstructorRestOptions<T> {
    url: string,
    controllers: Array<typeof Controller<T>>,
    response?: 'json' | 'bson',
    auth?: {
        authController: typeof Controller<T>,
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
    },
    cluster?: ({ enabled: true, length: number | 'max' } | { enabled: false }) | boolean,
    common?: new() => T,
    log?: boolean
}