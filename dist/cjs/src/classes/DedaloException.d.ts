export default class DedaloException {
    protected message: string;
    protected responseCode: number;
    protected field?: string;
    constructor(message: string | {
        message: string;
        field: string;
    }, responseCode?: number);
    getResponseCode(): number;
    getMessage(): string;
    getField(): string | undefined;
}
