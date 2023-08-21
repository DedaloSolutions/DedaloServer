import 'reflect-metadata';
import parametersSymbol from './Symbol';

export default (name?: string) => {
  return function (target: Object, propertyKey: string | symbol, parameterIndex: number) {
    // Ottengo i metadati già presenti
    const metadataAlreadyPresent = Reflect.getMetadata(parametersSymbol, target, propertyKey);
    const metadata = (metadataAlreadyPresent == undefined) ? {} : metadataAlreadyPresent;

    // Mi assicuro che l'oggetto per il parametro corrente sia inizializzato
    metadata[parameterIndex] = (metadata[parameterIndex] == undefined) ? {} : metadata[parameterIndex];

    // Inserisco i metadati del parametro
    metadata[parameterIndex].name = name;
    metadata[parameterIndex].from = 'params';

    // Salvo i nuovi metadati     
    Reflect.defineMetadata(parametersSymbol, metadata, target, propertyKey);
  };
}