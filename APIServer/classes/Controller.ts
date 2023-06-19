import RestApi from './RestApi';

interface BaseType {
    type: string;
    body: object;
  }
  
  interface HttpType extends BaseType {
    type: 'http';
    getCookie: () => void;
  }
  
  interface WebsocketType extends BaseType {
    type: 'websocket';
    id: string;
  }
  
  type MyType = HttpType | WebsocketType;

// Classe per distinguere i Controller
export default class Controller<T> implements HttpType, WebsocketType {
    type!: any;
    getCookie!: () => void;
    id!: string;

    query!: { [key: string]: string };
    body!: { [key: string]: string };
    api!: RestApi<T>;
    common?: T;
}