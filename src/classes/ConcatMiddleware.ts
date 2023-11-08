export default class ConcatMiddleware {
    protected fnOrConcat1: string | ConcatMiddleware;
    protected logicalOperator: 'AND' | 'OR';
    protected fnOrConcat2: string | ConcatMiddleware;

    constructor(fnOrConcat1: string | ConcatMiddleware, logicalOperator: 'AND' | 'OR', fnOrConcat2: string | ConcatMiddleware) {
        this.fnOrConcat1 = fnOrConcat1;
        this.logicalOperator = logicalOperator;
        this.fnOrConcat2 = fnOrConcat2;
    }

    async evaluate(callMiddleware: (name: string) => Promise<boolean>): Promise<boolean> {
        const result1 = (typeof this.fnOrConcat1 === 'string') ? (await callMiddleware(this.fnOrConcat1)) : (await this.fnOrConcat1.evaluate(callMiddleware));
        const result2 = (typeof this.fnOrConcat2 === 'string') ? (await callMiddleware(this.fnOrConcat2)) : (await this.fnOrConcat2.evaluate(callMiddleware));

        if (this.logicalOperator === 'AND')
            return result1 && result2;

        return result1 || result2;
    }

    get functions(): string[] {
        const functions: string[] = [];

        if (typeof this.fnOrConcat1 === 'string')
            functions.push(this.fnOrConcat1);
        else 
            functions.push(...this.fnOrConcat1.functions);

        if (typeof this.fnOrConcat2 === 'string') 
            functions.push(this.fnOrConcat2);
        else 
            functions.push(...this.fnOrConcat2.functions);


        const uniqueFunctions: string[] = [];

        for (const func of functions)
            if(!uniqueFunctions.includes(func))
                uniqueFunctions.push(func);

        return uniqueFunctions;
    }
}