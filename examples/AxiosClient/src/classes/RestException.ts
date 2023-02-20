
export class RestException extends Error {
    responseCode: number;
    field?: string;
  
    constructor(error: { responseCode: number, message: string, field?: string }) {
      super(error.message);
  
      this.responseCode = error.responseCode;
      this.field = error.field;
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
  }
  