import { Connection } from 'mysql2';
import RestApi from './RestApi';

// Classe per distinguere i Controller
export default class Controller<T> {
    // Qui ci vanno tutti i dati in commonData, per indicare a typescript cosa contiene this
    getCookie?: () => { [key: string]: string };
    setCookie?: (name: string, value: string, httpOnly?: boolean, secure?: boolean, expires?: Date, domain?: string, sameSite?: 'Strict' | 'Lax' | 'None') => void;
    websocketId?: string;

    body!: { [key: string]: string };
    connection?: Connection;
    api!: RestApi<T>;
    common?: T;
}