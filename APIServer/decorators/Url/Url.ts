import controllerSymbol from './Symbol';

export default (url: string = '/') => {
    return Reflect.metadata(controllerSymbol, url);
}