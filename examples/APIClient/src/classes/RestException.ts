import { WebsocketError } from "../interfaces/WebsocketError";

export class RestException {
    protected message: string;
    protected responseCode: number;
    protected field?: string;
  
    constructor(error: WebsocketError) {
      this.message = error.message;      
      this.responseCode = error.responseCode;
      this.field = error.field;
    }
  
    public getResponseCode(): number {
      return this.responseCode;
    }
  
    public getMessage(): string {
      return this.message;
    }
  
    public getField(): string | undefined {
      return this.field;
    }
  }
  