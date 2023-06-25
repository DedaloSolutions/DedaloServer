type ClusterMessage = { type: 'message' } & (
                              { event: 'IS_ID_AVAILABLE', id: string, data: { id: string }} |
                              { event: 'GET_ALL_WEBSOCKET', id?: string, data?: never } |
                              { event: 'EMIT', id?: string, data: { ids: string | string[], event: string, data: any } });

export default ClusterMessage;
