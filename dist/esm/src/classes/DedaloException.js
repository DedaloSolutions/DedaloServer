"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Classe per rappresentare gli errori durante una richiesta
class DedaloException {
    constructor(message, responseCode = 500) {
        if (typeof message === 'string')
            this.message = message;
        else {
            this.message = message.message;
            this.field = message.field;
        }
        this.responseCode = responseCode;
    }
    getResponseCode() {
        return this.responseCode;
    }
    getMessage() {
        return this.message;
    }
    getField() {
        return this.field;
    }
}
exports.default = DedaloException;
