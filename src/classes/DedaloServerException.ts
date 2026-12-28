// Classe per rappresentare gli errori durante una richiesta
export default class DedaloServerException {
    protected message: string;
    protected responseCode: number;
    protected field?: string;
    protected data?: { [key: string]: any };

    constructor(message: string | { message: string, field: string }, responseCode: number = 500, data?: { [key: string]: any }) {
        if(typeof message === 'string')
            this.message = message;
        else {
            this.message = message.message;
            this.field = message.field;
        }

        this.responseCode = responseCode;
        this.data = data;
    }


    getResponseCode(): number {
        return this.responseCode;
    }

    getMessage(): string {
        return this.message;
    }

    getField(): string | undefined {
        return this.field;
    }

    getData(): { [key: string]: any } | undefined {
        return this.data;
    }
}