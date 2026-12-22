/** Engine, bot, campaign-data, table-logic and online-table Jest config — screens are tested manually for now. */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/engine', '<rootDir>/src/ai', '<rootDir>/src/campaign', '<rootDir>/src/achievements', '<rootDir>/src/records', '<rootDir>/src/store', '<rootDir>/src/table', '<rootDir>/src/online'],
  moduleNameMapper: {
    '^@react-native-async-storage/async-storage$': '@react-native-async-storage/async-storage/jest/async-storage-mock',
    // Character portraits are require()d PNGs; tests only need a placeholder.
    '\\.(png|jpe?g)$': '<rootDir>/src/testing/imageStub.js',
  },
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: { jsx: 'react-native', esModuleInterop: true, strict: true, target: 'ES2020', moduleResolution: 'node', resolveJsonModule: true } }],
  },
};
