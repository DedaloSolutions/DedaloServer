type ClusterResponse<T> = {
    type: 'response';
    id: string;
} & ({
    data: boolean;
} | {
    data: Array<{
        id: string;
        common?: T;
    }>;
});
export default ClusterResponse;
