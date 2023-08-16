import 'reflect-metadata';
import endpointSymbol from './Symbol';

export default (url: string = '/') => {
    return (target: Object, propertyKey: string | symbol) => {
      // Ottengo gli url già specificati
      let urls: Array<{ method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string }> | undefined = Reflect.getMetadata(endpointSymbol, target, propertyKey)

      if(urls == undefined)
        urls = [];

      // Aggiungo il nuovo url
      urls.push({ method: 'DELETE', url });
      
      // Salvo i nuovi metadati
      Reflect.defineMetadata(endpointSymbol, urls, target, propertyKey);
    }
}