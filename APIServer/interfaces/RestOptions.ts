import Controller from "../classes/Controller"

// Interfaccia per le opzioni da inserire nel costruttore
export default interface RestOptions<T> {
    url: string,
    controllers: Array<typeof Controller<T>>,
    response: 'json' | 'bson',
    auth?: {
        authController: typeof Controller<T>,
        defaultFnNames?: string[],
        mustHaveConfirmFromAll?: boolean
    },
    http: { enabled: false } | { enabled: true, port?: number },
    https: { enabled: true, port?: number, keyPath: string, certPath: string } |
           { enabled: false },
    websocket: { enabled: true, onHttp?: boolean, onHttps?: boolean } |
               { enabled: false },
    cors: { enabled: true, domains?: Array<string>, headers?: Array<string> } |
          { enabled: false },
    database?: {
        host: string,
        user: string,
        password: string,
        database?: string,
        connectionLimit: number,
        ssh?: {
            host: string,
            port?: number,
            username: string,
            password?: string,
            privateKeyPath?: string
        }
    },
    cluster?: { enabled: true, length: number | 'max' } |
              { enabled: false },
    common?: new () => T,
    log: boolean
}