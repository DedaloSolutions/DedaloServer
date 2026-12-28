// La coverage non va abilitata: modifica il codice delle funzioni, dal quale vengono letti i nomi dei parametri
module.exports = {
    transform: { '^.+\\.ts$': 'ts-jest' },
    testEnvironment: 'node',
    modulePathIgnorePatterns: [ '<rootDir>/dist/' ],
    testRegex: '/ci/tests/.*\\.test\\.ts$'
};
