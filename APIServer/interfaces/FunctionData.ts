import Controller from "../classes/Controller";
import Argument from "./Argument";

// Interfaccia per rappresentare le informazioni riguardanti una funzione
export default interface FunctionData<T, G extends { [key: string]: Symbol }> {
    controller: typeof Controller<T, G>,
    function: Function,
    arguments: Array<Argument>,
    needAtLeastOneArgument: boolean
}