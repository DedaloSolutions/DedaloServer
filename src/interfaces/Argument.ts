// Interfaccia per rappresentare un parametro estrapolato da una funzione
export default interface Argument {
    name: string,
    defaultValue?: string,
    hasDefaultValue: boolean,
    from: 'any' | 'query' | 'body' | 'params' | 'local'
}