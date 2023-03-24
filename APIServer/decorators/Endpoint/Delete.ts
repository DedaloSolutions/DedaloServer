import 'reflect-metadata';
import endpointSymbol from './Symbol';

export default (url: string = '/') => {
    return Reflect.metadata(endpointSymbol, {
      method: 'DELETE',
      url: url
    });
}