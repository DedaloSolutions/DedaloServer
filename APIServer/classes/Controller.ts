import RestApi from './RestApi';

// Classe per distinguere i Controller
export default class Controller<T> {
    query!: { [key: string]: string };
    body!: { [key: string]: string };
    api!: RestApi<T>;
    common?: T;
}