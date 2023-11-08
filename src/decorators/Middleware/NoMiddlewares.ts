import 'reflect-metadata';
import middlewareSymbol from './Symbol';

export default () => {
    return Reflect.metadata(middlewareSymbol, { functions: [] });
}