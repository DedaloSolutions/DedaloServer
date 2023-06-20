// TODO: Da tipizzare meglio
export type WebsocketResponse = { id: never, result: never, error: never, event: string, data: any} |
                                { id: string, result: any, error: never, event: never, data: never } | 
                                { id: string, result: never, error: any, event: never, data: never }


                                /*
                                    content: {message: 'Errore', responseCode: 500}
                                    id: 'HwGCEHgo9bXDPiLligRX'
                                    status: 500
                                */