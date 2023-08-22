import Controller from "../classes/Controller";
import Argument from "./Argument";
export default interface FunctionData<T, K> {
    controller: typeof Controller<T, K>;
    function: Function;
    arguments: Array<Argument>;
    needAtLeastOneArgument: boolean;
}
