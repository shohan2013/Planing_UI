export const environment = {
  production: false,
  API_URL: 'https://localhost:7111/api/',
  /**
   * Machine-busy check on planning step cards: true = check the chosen machines for
   * clashing jobs (status, busy dialog, saving blocked while busy); false = no check.
   */
  MACHINE_BUSY_CHECK: true,
};
