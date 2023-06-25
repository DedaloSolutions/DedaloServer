"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const Symbol_1 = __importDefault(require("./Symbol"));
exports.default = (fns, mustHaveConfirmFromAll = true) => {
    return Reflect.metadata(Symbol_1.default, {
        functions: fns,
        mustHaveConfirmFromAll: mustHaveConfirmFromAll
    });
};
