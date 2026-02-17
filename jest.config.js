/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/tests'],
    testMatch: ['**/*.test.ts'],
    moduleNameMapper: {
        '^@domain/(.*)$': '<rootDir>/src/domain/$1',
        '^@algorithm/(.*)$': '<rootDir>/src/algorithm/$1',
        '^@repository/(.*)$': '<rootDir>/src/repository/$1',
        '^@service/(.*)$': '<rootDir>/src/service/$1',
        '^@handler/(.*)$': '<rootDir>/src/handler/$1',
        '^@middleware/(.*)$': '<rootDir>/src/middleware/$1',
        '^@config/(.*)$': '<rootDir>/src/config/$1',
        '^@concurrency/(.*)$': '<rootDir>/src/concurrency/$1',
    },
    collectCoverageFrom: [
        'src/**/*.ts',
        '!src/index.ts',
        '!src/database/migrate.ts',
    ],
};
