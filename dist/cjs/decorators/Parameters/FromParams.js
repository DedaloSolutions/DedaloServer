"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const Symbol_1 = __importDefault(require("./Symbol"));
exports.default = (name) => {
    return function (target, propertyKey, parameterIndex) {
        // Ottengo i metadati già presenti
        const metadataAlreadyPresent = Reflect.getMetadata(Symbol_1.default, target, propertyKey);
        const metadata = (metadataAlreadyPresent == undefined) ? {} : metadataAlreadyPresent;
        // Mi assicuro che l'oggetto per il parametro corrente sia inizializzato
        metadata[parameterIndex] = (metadata[parameterIndex] == undefined) ? {} : metadata[parameterIndex];
        // Inserisco i metadati del parametro
        metadata[parameterIndex].name = name;
        metadata[parameterIndex].from = 'params';
        // Salvo i nuovi metadati     
        Reflect.defineMetadata(Symbol_1.default, metadata, target, propertyKey);
    };
};
