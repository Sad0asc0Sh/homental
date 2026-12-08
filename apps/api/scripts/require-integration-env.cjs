const required = [
  'PHASE11A_TEST_DATABASE_URL',
  'PHASE11B_TEST_REDIS_URL',
  'PHASE11C_B2B_TEST_DATABASE_URL',
  'PHASE11C_SELLER_TEST_DATABASE_URL',
  'PHASE11C_CASES_TEST_DATABASE_URL',
  'PHASE12C_PROPERTIES_TEST_DATABASE_URL',
  'PHASE13A_TEST_DATABASE_URL',
  'PILOT_TEST_DATABASE_URL',
  'PILOT_OPERATIONS_TEST_DATABASE_URL',
];

const missing = required.filter((key) => !process.env[key]?.trim());
if (missing.length) {
  console.error(`Use disposable test services and set ${missing.join(', ')} before running the integration suites.`);
  process.exitCode = 1;
}
