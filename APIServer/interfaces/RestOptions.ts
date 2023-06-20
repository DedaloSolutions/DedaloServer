import Controller from "../classes/Controller"
import RestException from "../classes/RestException"

export default interface RestOptions<T> {
    url: string,
    controllers: Array<typeof Controller<T>>,
    protocol?: {
        responseType?: string,
        formatResult?: (value: any) => any,
        formatError?: (error: RestException) => any
    }
    maxPostLength?: number, 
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
          { enabled: false }) | boolean
    cluster?: ({ enabled: true, length: number | 'max' } | { enabled: false }) | boolean,
    common?: new() => T,
    log?: boolean
}