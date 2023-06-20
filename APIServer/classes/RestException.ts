// Classe per rappresentare gli errori durante una richiesta
export default class RestException {
    protected message: string;
    protected responseCode: number;
    protected field?: string;

    constructor(message: string | { message: string, field: string }, responseCode: number = 500) {
        if(typeof message === 'string')
            this.message = message;
        else {
            this.message = message.message;
            this.field = message.field;
        }

        this.responseCode = responseCode;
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


    toJSON() {
        return {
            message: this.getMessage(),
            field: this.getField(),
            responseCode: this.getResponseCode()
        }
    }
}