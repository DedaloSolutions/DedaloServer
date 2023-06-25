import 'reflect-metadata';
import checkSymbol from './Symbol';

export default () => {
    return Reflect.metadata(checkSymbol, { functions: [] });
}