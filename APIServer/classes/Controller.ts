import { Connection } from 'mysql2';
import { Shared } from '../interfaces/Shared';
import RestApi from './RestApi';

// Classe per distinguere i Controller
export default class Controller {
    // Qui ci vanno tutti i dati in commonData, per indicare a typescript cosa contiene this
    static getCookie?: () => { [key: string]: string };
    static setCookie?: (name: string, value: string, httpOnly?: boolean, secure?: boolean, expires?: Date, domain?: string, sameSite?: 'Strict' | 'Lax' | 'None') => void;
    static websocketId?: string;

    static body: { [key: string]: string };
    static connection?: Connection;
    static api: RestApi;
    static shared: Shared;
}