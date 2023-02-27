import 'reflect-metadata';
import controllerSymbol from './Symbol';

export default (url: string = '/') => {
    return Reflect.metadata(controllerSymbol, url);
}