import ConcatMiddleware from "../classes/ConcatMiddleware";

export default function and(...middlewares: Array<string | ConcatMiddleware>): string | ConcatMiddleware {
    while (middlewares.length > 1) {
        const concated: ConcatMiddleware = new ConcatMiddleware(middlewares[0], 'AND', middlewares[1]);
        middlewares.unshift(concated);

        middlewares.splice(1, 2);
    }

    return <string | ConcatMiddleware> middlewares[0];
}