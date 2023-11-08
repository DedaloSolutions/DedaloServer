import ConcatMiddleware from "../classes/ConcatMiddleware";

export default function or(...middlewares: Array<string | ConcatMiddleware>): string | ConcatMiddleware {
    while (middlewares.length > 1) {
        const concated: ConcatMiddleware = new ConcatMiddleware(middlewares[0], 'OR', middlewares[1]);
        middlewares.unshift(concated);

        middlewares.splice(1, 2);
    }

    return <string | ConcatMiddleware> middlewares[0];
}