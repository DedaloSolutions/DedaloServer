import Controller from "../classes/Controller";
import Argument from "./Argument";

// Interfaccia per rappresentare le informazioni riguardanti una funzione
export default interface FunctionData<T, K> {
    controller: typeof Controller<T, K>,
    function: Function,
    arguments: Array<Argument>,
    needAtLeastOneArgument: boolean
}