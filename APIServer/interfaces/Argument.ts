// Interfaccia per rappresentare un parametro estrapolato da una funzione
export default interface Argument {
    name: string,
    defaultValue?: string,
    hasDefaultValue: boolean,
    type: 'string' | 'number' | 'boolean' | 'null' | 'array' | string,
    from: 'any' | 'query' | 'body' | 'params'
}