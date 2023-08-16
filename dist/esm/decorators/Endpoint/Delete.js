"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const Symbol_1 = __importDefault(require("./Symbol"));
exports.default = (url = '/') => {
    return (target, propertyKey) => {
        // Ottengo gli url già specificati
        let urls = Reflect.getMetadata(Symbol_1.default, target, propertyKey);
        if (urls == undefined)
            urls = [];
        // Aggiungo il nuovo url
        urls.push({ method: 'DELETE', url });
        // Salvo i nuovi metadati
        Reflect.defineMetadata(Symbol_1.default, urls, target, propertyKey);
    };
};
