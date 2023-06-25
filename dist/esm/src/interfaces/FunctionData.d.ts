import Controller from "../classes/Controller";
import Argument from "./Argument";
export default interface FunctionData<T> {
    controller: typeof Controller<T>;
    function: Function;
    arguments: Array<Argument>;
    needAtLeastOneArgument: boolean;
}
