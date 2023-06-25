/// <reference types="node" />
export default interface File {
    fileName: string;
    contentType?: string;
    data: Buffer;
}
