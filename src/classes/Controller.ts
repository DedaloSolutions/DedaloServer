import DedaloApi from './DedaloServer';

// Classe per distinguere i Controller
export default class Controller<T> {
    method!: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    headers!: { [key: string]: string | string[] };
    url!: string;

    params!: { [key: string]: string };
    query!: { [key: string]: any };
    body!: { [key: string]: string };
    
    api!: DedaloApi<T>;
    session!: T;
    metadata?: any;

    // Dati della connessione
    ip!: string;
    ips?: string[];
    hostname!: string;
    subdomains!: string[];
    protocol!: 'http' | 'https';

    // Dati della risposta
    contentType?: string;
    status!: number;
    responseHeaders!: { [name: string]: string | number | string[] };

    /**
     * Reindirizza il client ad un altro url
     * @param url L'url di destinazione
     * @param status Lo status della risposta
     */
    redirect(url: string, status: number = 302): void {
        this.status = status;

        // Codifico i caratteri non ammessi in un header
        this.responseHeaders['Location'] = url.replace(/[^\x21-\x7e]+/g, encodeURI);
    }
}